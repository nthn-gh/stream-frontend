-- STREAM v2, part 4 of 4: Administration module (database side)
--
-- Admins have direct SELECT on users and therapist_profiles (part 3). Every admin WRITE, and every
-- read of patient data, goes through the SECURITY DEFINER functions below. Each one checks
-- is_admin() itself and writes an append-only audit row.
-- Admins cannot read message content, clinical fields (condition, stroke type) or session notes.

-- ---------------------------------------------------------------- audit log
create table public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  actor_id    uuid,          -- no FK on purpose: the log must survive user deletion
  actor_email text,
  action      text not null,
  target_type text not null,
  target_id   uuid,
  details     jsonb not null default '{}'::jsonb
);
create index idx_admin_audit_log_created on public.admin_audit_log (created_at desc);
create index idx_admin_audit_log_target  on public.admin_audit_log (target_type, target_id);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
grant all on public.admin_audit_log to service_role;

create policy admin_audit_log_select on public.admin_audit_log for select to authenticated
  using ((select public.is_admin()));

create function public.audit_log_immutable()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'admin_audit_log is append-only' using errcode = '42501';
end;
$$;

create trigger audit_log_no_update_delete
  before update or delete on public.admin_audit_log
  for each row execute function public.audit_log_immutable();

-- internal: records the acting admin. Not granted to any client role.
create function public._audit(p_action text, p_target_type text, p_target_id uuid, p_details jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_audit_log (actor_id, actor_email, action, target_type, target_id, details)
  values (
    (select auth.uid()),
    (select u.email from public.users u where u.id = (select auth.uid())),
    p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------- therapist lifecycle
-- Creates the therapist profile for an invited account and promotes its role.
-- The invite itself (creating the auth user) is done by an Edge Function using the service role.
create function public.admin_provision_therapist(
  p_user_id        uuid,
  p_name           text,
  p_clinic_name    text default null,
  p_license_number text default null,
  p_verify         boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text;
  v_id   uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'name is required' using errcode = '22023';
  end if;

  select role into v_role from public.users where id = p_user_id for update;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if v_role = 'admin' then
    raise exception 'cannot convert an admin to a therapist' using errcode = '22023';
  end if;
  if exists (select 1 from public.patients where user_id = p_user_id) then
    raise exception 'user already has a patient record' using errcode = '22023';
  end if;
  if exists (select 1 from public.therapist_profiles where user_id = p_user_id) then
    raise exception 'therapist profile already exists' using errcode = '23505';
  end if;

  update public.users
  set role = 'therapist', full_name = coalesce(nullif(btrim(full_name), ''), btrim(p_name))
  where id = p_user_id;

  insert into public.therapist_profiles
    (user_id, name, clinic_name, license_number, verification_status, verified_at, verified_by)
  values (
    p_user_id, btrim(p_name), p_clinic_name, p_license_number,
    case when p_verify then 'verified' else 'pending' end,
    case when p_verify then now() end,
    case when p_verify then (select auth.uid()) end
  )
  returning id into v_id;

  perform public._audit('therapist.provision', 'therapist_profile', v_id,
    jsonb_build_object('user_id', p_user_id, 'verified_now', p_verify));
  return v_id;
end;
$$;

create function public.admin_set_therapist_verification(
  p_therapist_id uuid,
  p_status       text,
  p_note         text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old text;
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'verified', 'rejected') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  select verification_status into v_old
  from public.therapist_profiles where id = p_therapist_id for update;
  if not found then
    raise exception 'therapist not found' using errcode = 'P0002';
  end if;

  update public.therapist_profiles
  set verification_status = p_status,
      verified_at = case when p_status = 'verified' then now() end,
      verified_by = case when p_status = 'verified' then (select auth.uid()) end,
      updated_at  = now()
  where id = p_therapist_id;

  perform public._audit('therapist.verification', 'therapist_profile', p_therapist_id,
    jsonb_build_object('from', v_old, 'to', p_status, 'note', p_note));
end;
$$;

create function public.admin_set_therapist_active(
  p_therapist_id uuid,
  p_active       boolean,
  p_reason       text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old boolean;
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select is_active into v_old
  from public.therapist_profiles where id = p_therapist_id for update;
  if not found then
    raise exception 'therapist not found' using errcode = 'P0002';
  end if;

  update public.therapist_profiles
  set is_active = p_active,
      deactivated_at = case when p_active then null else now() end,
      updated_at = now()
  where id = p_therapist_id;

  perform public._audit(
    case when p_active then 'therapist.activate' else 'therapist.deactivate' end,
    'therapist_profile', p_therapist_id,
    jsonb_build_object('from', v_old, 'to', p_active, 'reason', p_reason));
end;
$$;

-- ---------------------------------------------------------------- assignment
-- Pass NULL as p_therapist_id to unassign.
create function public.admin_assign_patient(p_patient_id uuid, p_therapist_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select therapist_id into v_old from public.patients where id = p_patient_id for update;
  if not found then
    raise exception 'patient not found' using errcode = 'P0002';
  end if;

  if p_therapist_id is not null and not exists (
    select 1 from public.therapist_profiles
    where id = p_therapist_id and is_active and verification_status = 'verified'
  ) then
    raise exception 'therapist must be verified and active' using errcode = '22023';
  end if;

  update public.patients
  set therapist_id = p_therapist_id, updated_at = now()
  where id = p_patient_id;

  perform public._audit('patient.assign', 'patient', p_patient_id,
    jsonb_build_object('from', v_old, 'to', p_therapist_id));
end;
$$;

-- ---------------------------------------------------------------- read models for the admin UI
create function public.admin_list_users()
returns table (
  id                   uuid,
  email                text,
  role                 text,
  full_name            text,
  created_at           timestamptz,
  last_sign_in_at      timestamptz,
  therapist_profile_id uuid,
  verification_status  text,
  is_active            boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select u.id, u.email, u.role, u.full_name, u.created_at, a.last_sign_in_at,
           tp.id, tp.verification_status, tp.is_active
    from public.users u
    left join auth.users a on a.id = u.id
    left join public.therapist_profiles tp on tp.user_id = u.id
    order by u.created_at desc;
end;
$$;

-- Minimal patient directory for assignment. No clinical fields, no email.
create function public.admin_list_patients()
returns table (
  id             uuid,
  name           text,
  status         text,
  has_account    boolean,
  therapist_id   uuid,
  therapist_name text,
  enrolled_date  date,
  last_session   date
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, p.status, (p.user_id is not null), p.therapist_id, tp.name,
           p.enrolled_date, p.last_session
    from public.patients p
    left join public.therapist_profiles tp on tp.id = p.therapist_id
    order by p.created_at desc;
end;
$$;

-- "Stuck" = in_progress for longer than p_stuck_after (default 2 hours). There is no failed status.
create function public.admin_overview(p_stuck_after interval default interval '2 hours')
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'users_by_role', (
      select coalesce(jsonb_object_agg(x.role, x.n), '{}'::jsonb)
      from (select role, count(*) as n from public.users group by role) x
    ),
    'therapists', (
      select jsonb_build_object(
        'pending',  count(*) filter (where verification_status = 'pending'),
        'verified', count(*) filter (where verification_status = 'verified'),
        'rejected', count(*) filter (where verification_status = 'rejected'),
        'inactive', count(*) filter (where not is_active)
      ) from public.therapist_profiles
    ),
    'patients', (
      select jsonb_build_object(
        'total',      count(*),
        'unassigned', count(*) filter (where therapist_id is null),
        'unclaimed',  count(*) filter (where user_id is null)
      ) from public.patients
    ),
    'sessions', (
      select jsonb_build_object(
        'total',     count(*),
        'completed', count(*) filter (where status = 'completed'),
        'stuck',     count(*) filter (
                       where status = 'in_progress'
                         and coalesce(started_at, created_at) < now() - p_stuck_after)
      ) from public.sessions
    )
  );
end;
$$;

-- Message metadata only: never content.
create function public.admin_message_stats()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'total',      count(*),
      'unread',     count(*) filter (where read_at is null),
      'last_24h',   count(*) filter (where created_at > now() - interval '24 hours'),
      'last_sent',  max(created_at)
    ) from public.messages
  );
end;
$$;

-- ---------------------------------------------------------------- execute rights
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin()                        to authenticated;
grant execute on function public.current_therapist_id()            to authenticated;
grant execute on function public.can_message_user(uuid)            to authenticated;
grant execute on function public.get_my_therapist()                to authenticated;
grant execute on function public.claim_patient_record(text, text)  to authenticated;
grant execute on function public.admin_provision_therapist(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.admin_set_therapist_verification(uuid, text, text)         to authenticated;
grant execute on function public.admin_set_therapist_active(uuid, boolean, text)            to authenticated;
grant execute on function public.admin_assign_patient(uuid, uuid)                           to authenticated;
grant execute on function public.admin_list_users()                to authenticated;
grant execute on function public.admin_list_patients()             to authenticated;
grant execute on function public.admin_overview(interval)          to authenticated;
grant execute on function public.admin_message_stats()             to authenticated;
-- _audit, audit_log_immutable, handle_new_user, guard_users_privileged_columns,
-- recalculate_patient_stats, create_low_accuracy_alert, create_missed_session_alerts and the trg_fn_*
-- functions stay ungranted: they run only as triggers or inside other SECURITY DEFINER functions.
