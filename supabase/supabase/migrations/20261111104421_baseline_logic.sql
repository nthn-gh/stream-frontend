-- STREAM v2 baseline, part 2 of 4: helper functions and triggers
-- Every function pins search_path = '' and uses fully qualified names.
-- Execute rights are set at the end of this file and in part 3; nothing is callable by default.

-- ---------------------------------------------------------------- access helpers (used by RLS)
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = (select auth.uid()) and u.role = 'admin'
  );
$$;

-- The caller's therapist profile id, only while verified AND active. NULL otherwise.
-- Every therapist-facing policy keys off this, so deactivating or un-verifying a therapist
-- cuts off their data access on the server, not just in the browser.
create function public.current_therapist_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select tp.id
  from public.therapist_profiles tp
  where tp.user_id = (select auth.uid())
    and tp.is_active
    and tp.verification_status = 'verified';
$$;

-- True when the caller and p_other are a patient and that patient's verified, active therapist.
create function public.can_message_user(p_other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.patients p
    join public.therapist_profiles tp on tp.id = p.therapist_id
    where tp.is_active
      and tp.verification_status = 'verified'
      and (
        (p.user_id = (select auth.uid()) and tp.user_id = p_other)
        or (tp.user_id = (select auth.uid()) and p.user_id = p_other)
      )
  );
$$;

-- ---------------------------------------------------------------- patient-facing RPCs
create function public.get_my_therapist()
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select tp.user_id,
         coalesce(nullif(btrim(u.full_name), ''), tp.name) as full_name
  from public.patients p
  join public.therapist_profiles tp on tp.id = p.therapist_id
  join public.users u on u.id = tp.user_id
  where p.user_id = (select auth.uid())
  limit 1;
$$;

-- Links an unclaimed patient record to the caller. Requires the claim code AND a matching email.
create function public.claim_patient_record(p_email text, p_code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_patient_id uuid;
begin
  if (select auth.uid()) is null or p_code is null or p_code = '' then
    return null;
  end if;
  if p_email is distinct from (select auth.jwt() ->> 'email') then
    return null;
  end if;

  update public.patients
  set user_id = (select auth.uid()), updated_at = now()
  where email = p_email
    and claim_code = p_code
    and user_id is null
  returning id into v_patient_id;

  return v_patient_id;
end;
$$;

-- ---------------------------------------------------------------- users guard (defence in depth)
-- Clients can never create a non-patient user row or change a role. Admin tooling changes roles
-- through SECURITY DEFINER functions, which run as the function owner and so pass this check.
create function public.guard_users_privileged_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.role is distinct from 'patient' then
      raise exception 'role must be patient on self-insert' using errcode = '42501';
    end if;
  elsif new.role is distinct from old.role then
    raise exception 'role cannot be changed by the user' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger a_guard_users_privileged_columns
  before insert or update on public.users
  for each row execute function public.guard_users_privileged_columns();

-- ---------------------------------------------------------------- signup
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.users (id, email, role)
  values (new.id, new.email, 'patient')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- stats and alerts (internal)
create function public.recalculate_patient_stats(p_patient_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_total_sessions integer;
  v_avg_accuracy   numeric;
  v_last_session   date;
  v_streak         integer := 0;
  v_check_date     date := current_date;
  v_enrolled_date  date;
  v_has_session    boolean;
  v_adherence_rate integer;
begin
  select count(distinct s.id) into v_total_sessions
  from public.sessions s
  where s.patient_id = p_patient_id and s.status = 'completed';

  select coalesce(round(avg(sl.accuracy_score), 2), 0) into v_avg_accuracy
  from public.session_logs sl
  join public.sessions s on s.id = sl.session_id
  where s.patient_id = p_patient_id and s.status = 'completed';

  select max(s.completed_at::date) into v_last_session
  from public.sessions s
  where s.patient_id = p_patient_id and s.status = 'completed';

  loop
    select exists (
      select 1 from public.sessions s
      where s.patient_id = p_patient_id
        and s.status = 'completed'
        and s.completed_at::date = v_check_date
    ) into v_has_session;
    exit when not v_has_session;
    v_streak := v_streak + 1;
    v_check_date := v_check_date - 1;
  end loop;

  select coalesce(enrolled_date, current_date) into v_enrolled_date
  from public.patients where id = p_patient_id;

  v_adherence_rate := least(
    100,
    case
      when (current_date - v_enrolled_date) = 0 then 0
      else round((v_total_sessions::numeric / greatest((current_date - v_enrolled_date), 1)) * 100)
    end
  )::integer;

  update public.patients
  set total_sessions = v_total_sessions,
      avg_accuracy   = v_avg_accuracy,
      last_session   = v_last_session,
      current_streak = v_streak,
      adherence_rate = v_adherence_rate,
      updated_at     = now()
  where id = p_patient_id;
end;
$$;

create function public.create_low_accuracy_alert(p_patient_id uuid, p_threshold numeric default 60)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_recent_avg numeric;
  v_open_alert uuid;
begin
  select coalesce(round(avg(x.accuracy_score), 2), 0) into v_recent_avg
  from (
    select sl.accuracy_score
    from public.session_logs sl
    join public.sessions s on s.id = sl.session_id
    where s.patient_id = p_patient_id
    order by sl.created_at desc
    limit 3
  ) x;

  if v_recent_avg < p_threshold then
    select id into v_open_alert
    from public.alerts
    where patient_id = p_patient_id and type = 'low_performance' and resolved = false
    limit 1;

    if v_open_alert is null then
      insert into public.alerts (patient_id, type, priority, message, resolved, created_at)
      values (
        p_patient_id,
        'low_performance',
        case when v_recent_avg < 40 then 'high' when v_recent_avg < 50 then 'moderate' else 'low' end,
        'Patient accuracy has dropped to ' || v_recent_avg ||
          '% (last 3 exercises). Review exercise plan or schedule a check-in.',
        false,
        now()
      );
    end if;
  end if;
end;
$$;

create function public.create_missed_session_alerts()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  rec          record;
  v_open_alert uuid;
begin
  for rec in
    select distinct p.id as patient_id
    from public.patients p
    join public.exercise_plans ep
      on ep.patient_id = p.id
     and ep.status = 'active'
     and ep.start_date <= current_date - 1
     and ep.end_date >= current_date - 1
    where p.status = 'active'
      and not exists (
        select 1 from public.sessions s
        where s.patient_id = p.id
          and s.status = 'completed'
          and s.completed_at::date = current_date - 1
      )
  loop
    select id into v_open_alert
    from public.alerts
    where patient_id = rec.patient_id
      and type = 'missed_session'
      and resolved = false
      and created_at::date = current_date
    limit 1;

    if v_open_alert is null then
      insert into public.alerts (patient_id, type, priority, message, resolved, created_at)
      values (
        rec.patient_id,
        'missed_session',
        'moderate',
        'Patient did not complete any sessions on ' || to_char(current_date - 1, 'Mon DD, YYYY') || '.',
        false,
        now()
      );
    end if;
  end loop;
end;
$$;

create function public.trg_fn_after_session_log_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_patient_id uuid;
begin
  select patient_id into v_patient_id from public.sessions where id = new.session_id;
  if v_patient_id is not null then
    perform public.recalculate_patient_stats(v_patient_id);
    perform public.create_low_accuracy_alert(v_patient_id);
  end if;
  return new;
end;
$$;

create function public.trg_fn_after_session_status_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform public.recalculate_patient_stats(new.patient_id);
  end if;
  return new;
end;
$$;

create trigger trg_after_session_log_insert
  after insert on public.session_logs
  for each row execute function public.trg_fn_after_session_log_insert();

create trigger trg_after_session_status_update
  after update of status on public.sessions
  for each row execute function public.trg_fn_after_session_status_update();

-- ---------------------------------------------------------------- execute rights
-- Nothing is callable by anon or authenticated unless granted below or in part 3.
-- The stats/alert/trigger functions are internal and stay ungranted on purpose.
revoke execute on all functions in schema public from public, anon, authenticated;
