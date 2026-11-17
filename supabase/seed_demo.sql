-- Run as the database owner on STREAM v2. RLS is bypassed by that role.
-- The stable IDs below identify this fixture and are shared with remove_demo.sql.
begin;
select pg_advisory_xact_lock(hashtextextended('stream-demo-v2', 0));

do $seed$
declare
  v_therapist_email text := 'demo.therapist@example.com';
  v_password text := 'CHANGE_ME_BEFORE_RUNNING';
  v_now timestamptz := now();
  v_today date := current_date;
  v_therapist_id uuid;
  v_therapist_user_id uuid;
  v_patient record;
  v_plan record;
  v_item record;
  v_email text;
  v_patient_id uuid;
  v_user_id uuid;
  v_plan_id uuid;
  v_session_id uuid;
  v_claim_code text;
  v_claim_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_exercises constant uuid[] := array[
    '143d5922-5ab2-4492-a889-157ba3feabac', -- Elbow Extension
    '28fa63c5-6040-48c2-b140-3627aaf4d648', -- Standing Balance
    '86f4a712-3427-4f8f-a2cf-844f79b08beb', -- Shoulder Flexion
    '8e494f76-c589-4bd4-9589-e529c54b5b37', -- Knee Extension
    '9e8b1f2b-5f16-4bfb-b312-6283cb7b834a', -- Neck Rotation
    'a620e1c6-e030-4e56-b480-4f282df1dff1', -- Balance Training
    'ad26ad46-c263-4d8f-a8ce-71cec1a4bb05'  -- Ankle Dorsiflexion
  ]::uuid[];
  v_exercise_id uuid;
  v_start timestamptz;
  v_finish timestamptz;
  v_accuracy integer;
  v_rom integer;
  v_reps integer;
  v_duration integer;
  v_status text;
  v_feedback text;
begin
  if v_password is null or btrim(v_password) in ('', 'CHANGE_ME_BEFORE_RUNNING') then
    raise exception 'Choose a demo password in a private copy of the seed first';
  end if;

  select tp.id, u.id into v_therapist_id, v_therapist_user_id
  from public.therapist_profiles tp
  join public.users u on u.id = tp.user_id
  where lower(u.email) = lower(v_therapist_email) and u.role = 'therapist'
    and tp.is_active and tp.verification_status = 'verified';
  if not found then
    raise exception 'A verified, active therapist is required for %', v_therapist_email;
  end if;
  if (select count(*) from public.exercises where id = any(v_exercises)) <> cardinality(v_exercises) then
    raise exception 'The seven v2 exercise-library IDs are required; load the v2 exercise seed first';
  end if;

  for v_patient in
    select * from (values
      (1, 'Lourdes Mercado',    67, 'ischemic',    'Right-sided weakness, arm focus',  'active',
       array[20,18,16,14,12,10,8,6,5,4,3,2,1,0], array[62,65,67,69,71,73,75,78,80,82,84,87,89,91]),
      (2, 'Ramon Villanueva',    58, 'ischemic',    'Left arm weakness',               'active',
       array[20,18,16,13,11,8,6,4,2,0], array[77,82,75,84,79,87,83,88,81,85]),
      (3, 'Teresita Bautista',   72, 'hemorrhagic', 'Balance and walking',             'needs_attention',
       array[20,17,14,11,8,7], array[83,78,71,65,59,54]),
      (4, 'Eduardo Ramirez',     63, 'ischemic',    'Left hemiparesis',                'active',
       array[19,15,11,7,4,1], array[71,55,68,74,84,81]),
      (5, 'Marites Santiago',    54, 'ischemic',    'Shoulder stiffness',              'active',
       array[18,12,7,2], array[78,81,87,89]),
      (6, 'Rodolfo Castillo',    70, 'hemorrhagic', 'Right hand weakness',             'needs_attention',
       array[19,16], array[64,55]),
      (7, 'Gloria Navarro',      61, 'ischemic',    'Knee control after stroke',       'active',
       array[19,14,10,6,2], array[73,77,71,82,86]),
      (8, 'Benedicto Salazar',   59, 'ischemic',    'Elbow and wrist recovery',        'active',
       array[15,8,3], array[83,80,89]),
      (9, 'Ligaya Domingo',      76, 'hemorrhagic', 'Balance, early recovery',         'inactive',
       array[]::integer[], array[]::integer[]),
      (10, 'Felipe Gonzales',    49, 'ischemic',    'Young-onset stroke, full-arm rehab', 'active',
       array[20,17,14,11,8,6,3,0], array[73,80,85,82,91,88,93,95])
    ) as p(n, full_name, age, stroke_type, condition, status, days_ago, scores)
  loop
    v_email := 'demo.patient' || lpad(v_patient.n::text, 2, '0') || '@example.com';
    v_patient_id := md5('stream-demo-v2:patient:' || v_patient.n)::uuid;
    v_user_id := null;
    v_claim_code := null;

    if exists (
      select 1 from public.patients p
      where (lower(p.email) = v_email and p.id <> v_patient_id)
         or (p.id = v_patient_id and (lower(p.email) <> v_email
                                      or p.therapist_id is distinct from v_therapist_id))
    ) then
      raise exception 'Existing patient conflicts with the demo reservation for %', v_email;
    end if;

    if v_patient.n <= 3 then
      select a.id into v_user_id from auth.users a where lower(a.email) = v_email;
      if not found then
        insert into auth.users (
          id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change, email_change_token_new,
          email_change_token_current, phone_change, phone_change_token, reauthentication_token
        )
        select md5('stream-demo-v2:auth:' || v_patient.n)::uuid,
               '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated', v_email,
               extensions.crypt(v_password, extensions.gen_salt('bf')), v_now,
               '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, v_now, v_now,
               '', '', '', '', '', '', '', ''
        where not exists (select 1 from auth.users a where lower(a.email) = v_email)
        returning id into v_user_id;
        if v_user_id is null then
          raise exception 'Auth email % was created concurrently; rerun the seed', v_email;
        end if;

        insert into auth.identities (user_id, provider, provider_id, identity_data, created_at, updated_at)
        values (v_user_id, 'email', v_user_id::text,
                jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
                v_now, v_now);

        -- The auth insert trigger creates public.users. Set the name only on a new login.
        update public.users set full_name = v_patient.full_name where id = v_user_id and role = 'patient';
      end if;
      if not exists (
        select 1 from public.users u join auth.users a on a.id = u.id
        where u.id = v_user_id and u.role = 'patient' and lower(u.email) = v_email
          and a.email_confirmed_at is not null
      ) then
        raise exception 'Expected a confirmed patient login and public profile for %', v_email;
      end if;
      if exists (
        select 1 from public.patients p
        where (p.user_id = v_user_id and p.id <> v_patient_id)
           or (p.id = v_patient_id and p.user_id is distinct from v_user_id)
      ) then
        raise exception 'The login for % is linked to a different patient', v_email;
      end if;
    elsif not exists (select 1 from public.patients where id = v_patient_id) then
      loop
        select string_agg(substr(v_claim_alphabet, 1 + floor(random() * length(v_claim_alphabet))::int, 1), '' order by i)
        into v_claim_code from generate_series(1, 6) as g(i);
        exit when not exists (select 1 from public.patients where claim_code = v_claim_code);
      end loop;
    end if;

    insert into public.patients (id, user_id, therapist_id, name, email, age, stroke_type, condition,
                                 enrolled_date, status, claim_code, created_at, updated_at)
    values (v_patient_id, v_user_id, v_therapist_id, v_patient.full_name, v_email, v_patient.age,
            v_patient.stroke_type, v_patient.condition, v_today - 20, v_patient.status,
            v_claim_code, v_now - interval '20 days', v_now)
    on conflict (id) do nothing;

    for v_plan in
      select * from (values
        (1, 'active', 'Upper-limb control',     20, 0, array[1,3,5,2]),
        (2, 'active', 'Left arm mobility',      20, 0, array[1,3,5]),
        (3, 'active', 'Balance and walking',    14, 0, array[2,4,6,7]),
        (3, 'completed', 'Supported balance',  20, 15, array[2,4,7]),
        (4, 'active', 'Left-side mobility',     20, 0, array[1,3,4]),
        (5, 'active', 'Shoulder movement',      20, 0, array[3,1,5]),
        (6, 'completed', 'Arm control review',  20, 15, array[1,3,5]),
        (7, 'active', 'Knee and stance control',20, 0, array[4,7,6]),
        (8, 'active', 'Elbow and wrist review', 20, 0, array[1,3,5]),
        (9, 'draft', 'Introductory balance',     8, 0, array[2,4,7]),
        (10, 'active', 'Full-arm recovery',     20, 0, array[3,1,5,6])
      ) as pl(n, status, name, start_ago, end_ago, exercise_slots)
      where pl.n = v_patient.n
    loop
      v_plan_id := md5('stream-demo-v2:plan:' || v_patient.n || ':' || v_plan.status)::uuid;
      if exists (
        select 1 from public.exercise_plans p where p.id = v_plan_id
          and (p.patient_id <> v_patient_id or p.therapist_id <> v_therapist_id)
      ) then
        raise exception 'Existing plan conflicts with the demo reservation for %', v_email;
      end if;
      insert into public.exercise_plans (id, patient_id, therapist_id, name, start_date, end_date, status, created_at, updated_at)
      values (v_plan_id, v_patient_id, v_therapist_id, v_plan.name, v_today - v_plan.start_ago,
              v_today - v_plan.end_ago, v_plan.status, v_now - make_interval(days => v_plan.start_ago), v_now)
      on conflict (id) do nothing;

      insert into public.plan_exercises (id, plan_id, exercise_id, sets, reps, duration_minutes,
                                         duration_seconds, difficulty, "order", special_instructions)
      select md5('stream-demo-v2:plan-exercise:' || v_plan_id || ':' || slot.position)::uuid,
             v_plan_id, e.id, 2, 8 + 2 * (slot.position::int % 2), 2, 120, e.difficulty,
             slot.position::int - 1,
             (array['Use the setup from the last clinic visit.', 'Keep the pace comfortable.',
                    'Record how this felt for the next check-in.', 'Review form at the next visit.'])[slot.position::int]
      from unnest(v_plan.exercise_slots) with ordinality as slot(exercise_index, position)
      join public.exercises e on e.id = v_exercises[slot.exercise_index]
      on conflict (id) do nothing;
    end loop;

    -- One open low-performance alert for each below-threshold patient keeps the normal
    -- session-log trigger from creating a second open alert while this fixture is inserted.
    for v_item in
      select * from (values
        (3, 1, 7, 'low_performance', 'moderate', 'Recent balance sessions scored below the previous week.', false),
        (3, 2, 2, 'missed_session', 'high', 'No session logged in the last six days. Check in with the patient.', false),
        (6, 1, 15, 'low_performance', 'low', 'The second arm session showed more difficulty with control.', false),
        (6, 2, 9, 'missed_session', 'moderate', 'Scheduled follow-up was missed. A check-in was recorded.', true),
        (9, 1, 5, 'missed_session', 'low', 'No baseline session recorded; confirm availability.', false),
        (9, 2, 10, 'missed_session', 'low', 'Initial session postponed after the intake call.', true)
      ) as a(n, slot, days_ago, type, priority, message, resolved)
      where a.n = v_patient.n
    loop
      insert into public.alerts (id, patient_id, type, priority, message, resolved, created_at, resolved_at)
      values (md5('stream-demo-v2:alert:' || v_patient.n || ':' || v_item.slot)::uuid, v_patient_id,
              v_item.type, v_item.priority, v_item.message, v_item.resolved,
              v_now - make_interval(days => v_item.days_ago),
              case when v_item.resolved then v_now - make_interval(days => v_item.days_ago - 1) end)
      on conflict (id) do nothing;
    end loop;

    for v_j in 1..cardinality(v_patient.days_ago) loop
      v_status := case when v_patient.n = 6 or (v_patient.n = 3 and v_j <= 2)
                       then 'completed' else 'active' end;
      v_plan_id := md5('stream-demo-v2:plan:' || v_patient.n || ':' || v_status)::uuid;
      v_session_id := md5('stream-demo-v2:session:' || v_patient.n || ':' || v_j)::uuid;
      if exists (select 1 from public.sessions s where s.id = v_session_id and s.patient_id <> v_patient_id) then
        raise exception 'Existing session conflicts with the demo reservation for %', v_email;
      end if;
      select pe.exercise_id, pe.sets * pe.reps, pe.duration_seconds
      into v_exercise_id, v_reps, v_duration
      from public.plan_exercises pe where pe.plan_id = v_plan_id
      order by pe."order", pe.id
      offset ((v_j - 1) % (select count(*) from public.plan_exercises where plan_id = v_plan_id))
      limit 1;
      v_finish := v_now - make_interval(days => v_patient.days_ago[v_j]);
      v_start := v_finish - make_interval(secs => v_duration);
      v_accuracy := v_patient.scores[v_j];
      v_rom := 60 + v_patient.n * 3 + (v_j - 1) * 6;
      v_feedback := case
        when v_accuracy < 60 then 'Several reps needed a pause; review at the next check-in.'
        when v_accuracy < 75 then 'Completed at a steady pace with a few corrections.'
        when v_j % 2 = 0 then 'Good control through most repetitions.'
        else 'Movement was smooth and the set stayed consistent.' end;

      insert into public.sessions (id, patient_id, plan_id, exercise_id, status, started_at,
                                   completed_at, reps_completed, duration_seconds, created_at)
      values (v_session_id, v_patient_id, v_plan_id, v_exercise_id, 'completed', v_start,
              v_finish, v_reps, v_duration, v_start)
      on conflict (id) do nothing;

      insert into public.session_logs (id, session_id, exercise_id, reps_completed, accuracy_score,
                                       range_of_motion, notes, created_at)
      values (md5('stream-demo-v2:session-log:' || v_session_id)::uuid, v_session_id, v_exercise_id,
              v_reps, v_accuracy, v_rom, v_feedback, v_finish)
      on conflict (id) do nothing;

      if v_patient.n <= 3 and v_j in (1, (cardinality(v_patient.days_ago) + 1) / 2, cardinality(v_patient.days_ago)) then
        insert into public.progress_metrics (id, patient_id, date, rom_degrees, strength_score, balance_score,
                                             adherence_percent, created_at)
        values (md5('stream-demo-v2:metric:' || v_session_id)::uuid, v_patient_id, v_finish::date,
                v_rom, 45 + v_patient.n * 3 + v_j, 48 + v_patient.n * 4 + v_j,
                round(100.0 * v_j / greatest(1, 21 - v_patient.days_ago[v_j]))::int, v_finish)
        on conflict (id) do nothing;
      end if;
    end loop;

    for v_item in
      select * from (values
        (1, 4, 'More consistent pacing during elbow work. Review shoulder control at the next visit.'),
        (1, 12, 'Reported better confidence with the home routine. Discuss goals at the next visit.'),
        (2, 8, 'Left arm work was completed with a steady cadence. No change to the plan today.'),
        (3, 3, 'Reviewed balance practice during the check-in. Patient reported fatigue near the end.'),
        (3, 6, 'Scores declined and follow-up is due. Confirm how the home routine is going.'),
        (6, 2, 'Patient paused the routine after the second session. A follow-up call is planned.')
      ) as sn(n, session_slot, note)
      where sn.n = v_patient.n
    loop
      v_session_id := md5('stream-demo-v2:session:' || v_patient.n || ':' || v_item.session_slot)::uuid;
      insert into public.session_notes (id, patient_id, therapist_id, session_id, note, created_at)
      select md5('stream-demo-v2:note:' || s.id)::uuid, v_patient_id, v_therapist_id, s.id, v_item.note, s.completed_at
      from public.sessions s where s.id = v_session_id
      on conflict (id) do nothing;
    end loop;

    for v_item in
      select * from (values
        (1, 1, 17, true,  true,  'Hello Lourdes, your plan is ready. Let me know how the first sessions feel.'),
        (1, 2, 16, false, true,  'Salamat po, Doc. Natapos ko na ang first session.'),
        (1, 3, 7,  true,  true,  'Thanks for the update. Your pacing is getting more consistent.'),
        (1, 4, 4,  false, true,  'Mas komportable na po ako sa exercises this week.'),
        (1, 5, 1,  true,  false, 'Good to hear. We can review your progress at our next call.'),
        (2, 1, 15, true,  true,  'Hi Ramon, I added your left arm plan. Have you had a chance to open it?'),
        (2, 2, 14, false, true,  'Yes po. I can see the exercises on my phone.'),
        (2, 3, 6,  true,  false, 'Great, Ramon. Let me know if you want to review any of the movements.'),
        (2, 4, 1,  false, false, 'Thank you. I can go over them with you at our next appointment.'),
        (3, 1, 12, true,  true,  'Hello Teresita, how did the new balance plan feel?'),
        (3, 2, 8,  false, true,  'Medyo napagod po ako. Can we talk about it next time?'),
        (3, 3, 2,  true,  false, 'Of course. Please let me know a convenient time for a call.'),
        (3, 4, 1,  false, false, 'Salamat po. I am free in the afternoon.')
      ) as m(n, slot, days_ago, from_therapist, was_read, content)
      where m.n = v_patient.n
    loop
      v_finish := v_now - make_interval(days => v_item.days_ago);
      insert into public.messages (id, sender_id, receiver_id, content, read_at, created_at)
      values (md5('stream-demo-v2:message:' || v_patient.n || ':' || v_item.slot)::uuid,
              case when v_item.from_therapist then v_therapist_user_id else v_user_id end,
              case when v_item.from_therapist then v_user_id else v_therapist_user_id end,
              v_item.content, case when v_item.was_read then v_finish + interval '30 minutes' end, v_finish)
      on conflict (id) do nothing;
    end loop;

    for v_item in
      select * from (values
        (1, 1, 17, 'plan_updated', 'Exercise plan ready', 'Your upper-limb plan is available.', true),
        (1, 2, 4,  'achievement', 'Practice milestone', 'You completed ten sessions in this plan.', true),
        (1, 3, 1,  'therapist_message', 'Message from your therapist', 'Open Messages to read the latest reply.', false),
        (2, 1, 15, 'plan_updated', 'Exercise plan ready', 'Your left arm plan is available.', true),
        (2, 2, 6,  'therapist_message', 'Message from your therapist', 'You have a reply in Messages.', false),
        (3, 1, 14, 'plan_updated', 'Balance plan updated', 'Your latest plan is available on the Exercises tab.', true),
        (3, 2, 6,  'session_reminder', 'Session reminder', 'Check your plan when you are ready for your next session.', true),
        (3, 3, 2,  'therapist_message', 'Message from your therapist', 'Your therapist sent a note about a follow-up call.', false)
      ) as n(patient_no, slot, days_ago, type, title, body, was_read)
      where n.patient_no = v_patient.n
    loop
      insert into public.notifications (id, user_id, type, title, body, read, created_at)
      values (md5('stream-demo-v2:notification:' || v_patient.n || ':' || v_item.slot)::uuid,
              v_user_id, v_item.type, v_item.title, v_item.body, v_item.was_read,
              v_now - make_interval(days => v_item.days_ago))
      on conflict (id) do nothing;
    end loop;
  end loop;
end;
$seed$;

commit;

-- Scope the summary to this fixture. Existing therapist conversations and patients are excluded.
with targets as (
  select n, md5('stream-demo-v2:patient:' || n)::uuid as id
  from generate_series(1, 10) as g(n)
), demo as (
  select t.n, p.* from targets t join public.patients p on p.id = t.id
  where lower(p.email) = 'demo.patient' || lpad(t.n::text, 2, '0') || '@example.com'
), plans as (
  select ep.* from public.exercise_plans ep join demo d on d.id = ep.patient_id
), sessions as (
  select s.* from public.sessions s join demo d on d.id = s.patient_id
), counts as (
  select 'patients assigned to therapist' as item, count(*) as row_count
  from demo d join public.therapist_profiles tp on tp.id = d.therapist_id
  join public.users u on u.id = tp.user_id where lower(u.email) = 'demo.therapist@example.com'
  union all select 'patients linked', count(*) from demo where user_id is not null
  union all select 'patients unlinked', count(*) from demo where user_id is null
  union all select 'demo-owned auth users', count(*) from demo d join auth.users a
    on a.id = md5('stream-demo-v2:auth:' || d.n)::uuid and lower(a.email) = lower(d.email)
  union all select 'plans ' || status, count(*) from plans group by status
  union all select 'plan exercises', count(*) from public.plan_exercises pe join plans p on p.id = pe.plan_id
  union all select 'sessions', count(*) from sessions
  union all select 'session logs', count(*) from public.session_logs l join sessions s on s.id = l.session_id
  union all select 'alerts', count(*) from public.alerts a join demo d on d.id = a.patient_id
  union all select 'clinician notes', count(*) from public.session_notes sn join demo d on d.id = sn.patient_id
  union all select 'progress metrics', count(*) from public.progress_metrics pm join demo d on d.id = pm.patient_id
  union all select 'messages', count(*) from demo d cross join generate_series(1, 5) as g(i)
    join public.messages m on m.id = md5('stream-demo-v2:message:' || d.n || ':' || g.i)::uuid
  union all select 'notifications', count(*) from demo d cross join generate_series(1, 3) as g(i)
    join public.notifications n on n.id = md5('stream-demo-v2:notification:' || d.n || ':' || g.i)::uuid
)
select item, row_count from counts order by item;

select name, email, total_sessions, avg_accuracy, current_streak, adherence_rate, last_session
from public.patients
where id in (select md5('stream-demo-v2:patient:' || n)::uuid from generate_series(1, 3) as g(n))
order by email;
