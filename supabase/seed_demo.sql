-- STREAM v2 DEMO DATA: 1 therapist (existing) + 10 fictional patients, for interface previews.
--
-- WHAT IT CREATES (fresh run): 10 patients assigned to the demo therapist (3 with app logins, 7 "invited, not yet
-- signed up"), their plans, completed sessions with logs, alerts, clinician notes, messages, notifications and
-- progress checkpoints. Patient statistics are NOT written here: the database triggers compute them.
--
-- HOW TO RUN: paste this whole file into the Supabase SQL editor (runs as the database owner, ignores RLS).
--   1. Change v_password below. It is the password of the 3 demo patient logins. Never commit a real password.
--   2. Run the file. It is ONE transaction: if anything fails, nothing is written.
--   3. Running it again is safe: every row has a fixed id and is skipped if it already exists.
-- HOW TO REMOVE: run supabase/remove_demo.sql. It only touches rows tagged demo.patientNN@example.com.
--
-- NOTES
--  * Everything is inserted directly, so none of it appears in admin_audit_log.
--  * Dates are relative to now(), so the preview always looks current. Nothing is in the future.
--  * Not for a database that holds real patients. Names are fictional; emails use the reserved example.com domain.

do $seed$
declare
  v_password        text := 'CHANGE_ME_BEFORE_RUNNING';
  v_therapist_email text := 'demo.therapist@example.com';

  v_tp     uuid;    -- therapist_profiles.id
  v_tu     uuid;    -- therapist users.id
  v_tname  text;
  r        record;
  x        record;
  v_pid    uuid;
  v_uid    uuid;
  v_email  text;
  v_plan   uuid;
  v_old    uuid;
  v_ex     uuid;
  v_diff   text;
  v_name   text;
  v_k      int;
  v_i      int;
  v_n      int;
  v_nex    int;
  v_d      int;
  v_h      int;
  v_acc    numeric;
  v_rom    numeric;
  v_reps   int;
  v_dur    int;
  v_done   timestamptz;
  v_sid    uuid;
  v_start  int;
begin
  if v_password = 'CHANGE_ME_BEFORE_RUNNING' then
    raise exception 'Set v_password at the top of this script before running it.';
  end if;
  if length(v_password) < 12 then
    raise exception 'v_password must be at least 12 characters.';
  end if;

  select tp.id, tp.user_id, tp.name into v_tp, v_tu, v_tname
  from public.therapist_profiles tp
  join public.users u on u.id = tp.user_id
  where lower(u.email) = lower(v_therapist_email)
    and tp.is_active and tp.verification_status = 'verified';
  if v_tp is null then
    raise exception 'No verified, active therapist found for %', v_therapist_email;
  end if;

  for x in select unnest(array['Elbow Extension','Shoulder Flexion','Neck Rotation','Knee Extension',
                               'Standing Balance','Balance Training','Ankle Dorsiflexion']) as nm loop
    if not exists (select 1 from public.exercises where lower(name) = lower(x.nm)) then
      raise exception 'Exercise "%" is missing; load supabase/seed.sql first.', x.nm;
    end if;
  end loop;

  -- ------------------------------------------------------------------ the 10 patients
  for r in
    select * from (values
      -- n, name, age, stroke, condition, app login, status, enrolled days ago, acc start, acc end, rom start, rom end,
      -- days ago of each completed session, plan name, plan exercises, plan kind
      ( 1, 'Lourdes Mercado',   67, 'ischemic',    'Right-sided weakness, arm focus',          true,  'active',          34, 62, 91,  72, 128,
        array[20,18,17,15,13,12,10,9,7,6,4,2,1,0], 'Right Arm Recovery - Phase 2',
        array['Shoulder Flexion','Elbow Extension','Neck Rotation'], 'active'),
      ( 2, 'Ramon Villanueva',  58, 'ischemic',    'Left arm weakness',                        true,  'active',          28, 75, 88,  80,  98,
        array[19,16,14,12,10,8,6,3,1,0], 'Left Arm Strength Plan',
        array['Elbow Extension','Shoulder Flexion','Neck Rotation'], 'active'),
      ( 3, 'Teresita Bautista', 72, 'hemorrhagic', 'Balance and walking',                      true,  'needs_attention', 40, 78, 52,  90,  70,
        array[20,18,15,12,9,7], 'Balance and Gait Plan',
        array['Standing Balance','Balance Training','Ankle Dorsiflexion'], 'active'),
      ( 4, 'Eduardo Ramirez',   63, 'ischemic',    'Left hemiparesis',                         false, 'active',          25, 66, 84,  70,  96,
        array[18,16,13,10,8,5,2], 'Full Body Mobility',
        array['Shoulder Flexion','Elbow Extension','Knee Extension','Neck Rotation'], 'active'),
      ( 5, 'Marites Santiago',  54, 'ischemic',    'Shoulder stiffness',                       false, 'active',          22, 70, 86,  75, 105,
        array[17,14,11,7,3], 'Shoulder Mobility Plan',
        array['Shoulder Flexion','Neck Rotation','Elbow Extension'], 'active'),
      ( 6, 'Rodolfo Castillo',  70, 'hemorrhagic', 'Right hand weakness',                      false, 'needs_attention', 30, 52, 48,  65,  62,
        array[19,17], 'Hand and Arm Basics',
        array['Elbow Extension','Shoulder Flexion'], 'active'),
      ( 7, 'Gloria Navarro',    61, 'ischemic',    'Knee control after stroke',                false, 'active',          26, 68, 90,  60,  95,
        array[20,18,16,13,11,8,5,1], 'Leg Strength and Balance',
        array['Knee Extension','Ankle Dorsiflexion','Standing Balance'], 'active'),
      ( 8, 'Benedicto Salazar', 59, 'ischemic',    'Elbow and wrist recovery',                 false, 'active',          19, 72, 87,  85, 112,
        array[15,12,10,7,4,1], 'Elbow Recovery Plan',
        array['Elbow Extension','Shoulder Flexion','Neck Rotation'], 'active'),
      ( 9, 'Ligaya Domingo',    76, 'hemorrhagic', 'Balance, early recovery',                  false, 'inactive',        10, 60, 60,  60,  60,
        array[]::int[], 'Gentle Balance Starter',
        array['Standing Balance','Ankle Dorsiflexion'], 'draft'),
      (10, 'Felipe Gonzales',   49, 'ischemic',    'Young-onset stroke, full-arm rehab',       false, 'active',          14, 74, 93,  90, 135,
        array[10,8,5,2], 'Full Arm Rehab - Week 2',
        array['Shoulder Flexion','Elbow Extension','Knee Extension','Balance Training'], 'active')
    ) as t(n, name, age, stroke, cond, linked, status, enrolled, acc0, acc1, rom0, rom1,
           days, plan_name, plan_ex, plan_kind)
    order by n
  loop
    v_pid   := md5('stream-demo:patient:' || r.n)::uuid;
    v_email := format('demo.patient%s@example.com', lpad(r.n::text, 2, '0'));
    v_uid   := null;

    -- App login for patients that "have signed up".
    if r.linked then
      select id into v_uid from auth.users where email = v_email;
      if v_uid is null then
        v_uid := md5('stream-demo:user:' || r.n)::uuid;
        insert into auth.users (
          instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change, email_change_token_new,
          email_change_token_current, phone_change, phone_change_token, reauthentication_token
        ) values (
          '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
          extensions.crypt(v_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
          '', '', '', '', '', '', '', ''
        );
        insert into auth.identities (id, user_id, provider_id, provider, identity_data,
                                     last_sign_in_at, created_at, updated_at)
        values (gen_random_uuid(), v_uid, v_uid::text, 'email',
                jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
                now(), now(), now());
      end if;
      -- handle_new_user normally creates this row; make sure it exists and carries the name.
      insert into public.users (id, email, role) values (v_uid, v_email, 'patient')
        on conflict (id) do nothing;
      update public.users set full_name = r.name where id = v_uid and full_name is distinct from r.name;
    end if;

    insert into public.patients (id, user_id, name, email, age, stroke_type, condition, enrolled_date,
                                 status, therapist_id, claim_code, created_at)
    values (v_pid, v_uid, r.name, v_email, r.age, r.stroke, r.cond, current_date - r.enrolled,
            r.status, v_tp,
            case when r.linked then null else upper(substr(md5('stream-demo:claim:' || r.n), 1, 6)) end,
            now() - make_interval(days => r.enrolled))
    on conflict (id) do nothing;

    -- ---------------------------------------------------------------- plan
    v_start := coalesce((select max(d) from unnest(r.days) d), 7) + 1;
    v_plan  := md5('stream-demo:plan:' || r.n || ':main')::uuid;
    insert into public.exercise_plans (id, patient_id, therapist_id, name, start_date, end_date, status,
                                       created_at, updated_at)
    values (v_plan, v_pid, v_tp, r.plan_name,
            case when r.plan_kind = 'draft' then current_date + 1  else current_date - v_start end,
            case when r.plan_kind = 'draft' then current_date + 28 else current_date + 21 end,
            r.plan_kind,
            case when r.plan_kind = 'draft' then now() - interval '1 day' else now() - make_interval(days => v_start) end,
            now())
    on conflict (id) do nothing;

    v_k := 0;
    foreach v_name in array r.plan_ex loop
      v_k := v_k + 1;
      select id, difficulty into v_ex, v_diff from public.exercises where lower(name) = lower(v_name);
      insert into public.plan_exercises (id, plan_id, exercise_id, sets, reps, duration_minutes, difficulty,
                                         special_instructions, "order", rom_min_degrees, rom_max_degrees,
                                         duration_seconds)
      values (md5('stream-demo:pe:' || v_plan || ':' || v_k)::uuid, v_plan, v_ex,
              (array[3,3,2,2])[v_k], (array[10,10,12,8])[v_k], 5, v_diff,
              case lower(v_name)
                when 'shoulder flexion'   then 'Raise the arm slowly to shoulder height. Keep the shoulder relaxed and do not shrug.'
                when 'elbow extension'    then 'Straighten the elbow slowly and hold for two seconds at the end.'
                when 'neck rotation'      then 'Turn the head gently to each side. Stop if you feel dizzy.'
                when 'knee extension'     then 'Straighten the knee while seated. Hold for two seconds, then lower slowly.'
                when 'standing balance'   then 'Stand beside a sturdy surface and hold on if needed. Lift one foot slightly.'
                when 'balance training'   then 'Stay near a wall for support. Shift your weight slowly from side to side.'
                when 'ankle dorsiflexion' then 'Pull the toes toward the shin and hold for two seconds.'
              end,
              v_k,
              case lower(v_name) when 'shoulder flexion' then 20 when 'elbow extension' then 30 end,
              case lower(v_name) when 'shoulder flexion' then 120 when 'elbow extension' then 140 end,
              300)
      on conflict (id) do nothing;
    end loop;

    -- An older, finished plan for two of the patients.
    if r.n in (3, 6) then
      v_old := md5('stream-demo:plan:' || r.n || ':older')::uuid;
      insert into public.exercise_plans (id, patient_id, therapist_id, name, start_date, end_date, status,
                                         created_at, updated_at)
      values (v_old, v_pid, v_tp, case when r.n = 3 then 'Seated Warm-up Plan' else 'Introductory Arm Plan' end,
              current_date - 55, current_date - 23, 'completed', now() - interval '55 days', now() - interval '23 days')
      on conflict (id) do nothing;
      v_k := 0;
      foreach v_name in array (case when r.n = 3 then array['Ankle Dorsiflexion','Knee Extension']
                                    else array['Neck Rotation','Shoulder Flexion'] end) loop
        v_k := v_k + 1;
        select id, difficulty into v_ex, v_diff from public.exercises where lower(name) = lower(v_name);
        insert into public.plan_exercises (id, plan_id, exercise_id, sets, reps, duration_minutes, difficulty,
                                           "order", duration_seconds)
        values (md5('stream-demo:pe:' || v_old || ':' || v_k)::uuid, v_old, v_ex, 2, 8, 5, v_diff, v_k, 300)
        on conflict (id) do nothing;
      end loop;
    end if;

    -- ---------------------------------------------------------------- completed sessions and their logs
    v_n   := cardinality(r.days);
    v_nex := cardinality(r.plan_ex);
    for v_i in 1..v_n loop
      v_d := r.days[v_i];
      v_h := get_byte(decode(md5('time:' || r.n || ':' || v_i), 'hex'), 0);
      v_done := ((current_date - v_d)::timestamp + make_interval(hours => 1 + v_h % 9, mins => v_h % 60))
                at time zone 'UTC';
      if v_done > now() - interval '30 minutes' then
        v_done := now() - interval '30 minutes';
      end if;
      v_name := r.plan_ex[1 + (v_i - 1) % v_nex];
      select id into v_ex from public.exercises where lower(name) = lower(v_name);
      v_acc := round(greatest(40, least(99,
                 r.acc0 + (r.acc1 - r.acc0) * (v_i - 1)::numeric / greatest(v_n - 1, 1)
                 + (get_byte(decode(md5('acc:' || r.n || ':' || v_i), 'hex'), 0) % 9 - 4))), 1);
      v_rom := round(r.rom0 + (r.rom1 - r.rom0) * (v_i - 1)::numeric / greatest(v_n - 1, 1)
                 + (get_byte(decode(md5('rom:' || r.n || ':' || v_i), 'hex'), 0) % 13 - 6), 1);
      v_reps := greatest(5, (array[10,10,12,8])[1 + (v_i - 1) % v_nex]
                 - get_byte(decode(md5('rep:' || r.n || ':' || v_i), 'hex'), 0) % 3);
      v_dur := 45 + get_byte(decode(md5('dur:' || r.n || ':' || v_i), 'hex'), 0) % 120;
      v_sid := md5('stream-demo:session:' || r.n || ':' || v_i)::uuid;

      insert into public.sessions (id, patient_id, exercise_id, reps_completed, created_at, plan_id,
                                   started_at, completed_at, status, duration_seconds)
      values (v_sid, v_pid, v_ex, v_reps, v_done - make_interval(secs => v_dur), v_plan,
              v_done - make_interval(secs => v_dur), v_done, 'completed', v_dur)
      on conflict (id) do nothing;

      insert into public.session_logs (id, session_id, exercise_id, reps_completed, accuracy_score,
                                       range_of_motion, notes, created_at)
      values (md5('stream-demo:log:' || r.n || ':' || v_i)::uuid, v_sid, v_ex, v_reps, v_acc, v_rom,
              (array['Good form throughout.', 'Move your full arm into frame', 'Slow down at the end of the movement.',
                     'Keep your shoulder relaxed.', 'Great range of motion today.', 'Reached target reps.']
              )[1 + get_byte(decode(md5('note:' || r.n || ':' || v_i), 'hex'), 0) % 6],
              v_done)
      on conflict (id) do nothing;
    end loop;

    -- ---------------------------------------------------------------- clinician notes
    for x in
      select * from (values
        (1, 1, greatest(1, 14 - 4), 'Good active range at the elbow. Mild compensation at the shoulder; cued to keep the trunk upright. Continue the current plan.', 9),
        (1, 2, 14,                  'Accuracy is improving week over week. Add a short hold at end range next session.', 1),
        (2, 1, 10,                  'Consistent effort. Reports morning stiffness, so a short warm-up was added before each session.', 2),
        (3, 1, 4,                   'Reports dizziness on standing. Balance exercises paused for now; will call the patient and review at the next visit.', 8),
        (3, 2, 6,                   'No sessions this week. Follow-up call planned. Consider a shorter, seated session.', 1),
        (6, 1, 2,                   'Only two sessions completed. Hand grip effort is limited; discussed barriers such as transport. Follow up in clinic.', 14)
      ) as nt(n, seq, session_idx, note, days_ago)
      where nt.n = r.n
    loop
      insert into public.session_notes (id, patient_id, therapist_id, session_id, note, created_at)
      values (md5('stream-demo:note:' || r.n || ':' || x.seq)::uuid, v_pid, v_tp,
              (select id from public.sessions where id = md5('stream-demo:session:' || r.n || ':' || x.session_idx)::uuid),
              x.note, now() - make_interval(days => x.days_ago))
      on conflict (id) do nothing;
    end loop;
  end loop;

  -- ------------------------------------------------------------------ alerts (the database also raises
  -- low-performance alerts by itself when sessions with low accuracy are inserted above)
  insert into public.alerts (id, patient_id, type, priority, message, resolved, created_at, resolved_at)
  select md5('stream-demo:alert:' || a.n || ':' || a.k)::uuid, md5('stream-demo:patient:' || a.n)::uuid,
         a.type, a.priority, a.message, a.resolved, now() - make_interval(days => a.days_ago),
         case when a.resolved then now() - make_interval(days => a.days_ago - 1) end
  from (values
    (3, 'missed',  'missed_session',  'moderate', 'Patient has not completed a session in 7 days.',            false, 1),
    (6, 'missed',  'missed_session',  'high',     'Patient has not completed a session in 17 days.',           false, 2),
    (9, 'missed',  'missed_session',  'low',      'No sessions completed since enrolment.',                    false, 3),
    (5, 'camera',  'technical_issue', 'low',      'Camera could not detect the full arm in the last session.', true,  6),
    (2, 'missed',  'missed_session',  'moderate', 'Patient did not complete any sessions yesterday.',          true,  13)
  ) as a(n, k, type, priority, message, resolved, days_ago)
  on conflict (id) do nothing;

  -- ------------------------------------------------------------------ messages (patients 1 to 3, with the therapist)
  for x in
    select * from (values
      (1, 1, 8640, true,  'Good morning po, Doc. Nagawa ko na po yung elbow exercises kaninang umaga.', true),
      (1, 2, 8600, false, 'Magaling po, Ms. Lourdes! Kumusta po ang pakiramdam ng braso ninyo pagkatapos?', true),
      (1, 3, 8560, true,  'Medyo pagod po pero hindi na masakit. Mas madali na pong iunat.', true),
      (1, 4, 8500, false, 'Maganda po iyan. Ituloy lang natin ang plan ngayong linggo, tapos i-adjust natin sa Biyernes.', true),
      (1, 5, 1500, true,  'Doc, nakumpleto ko po ang lahat ng exercises kahapon. Salamat po!', true),
      (1, 6, 60,   false, 'Congratulations po! Bukas po ay dadagdagan natin nang kaunti ang shoulder flexion. Magpahinga po muna ngayong gabi.', false),
      (2, 1, 5000, true,  'Hello Doc, my left arm feels stiff in the morning. Is that normal?', true),
      (2, 2, 4950, false, 'Good morning Mr. Ramon. Some morning stiffness can happen. Please do the warm-up before your session and tell me if it gets worse.', true),
      (2, 3, 2900, true,  'Thank you. The warm-up helped. I finished all three exercises today.', true),
      (2, 4, 240,  true,  'Can we move my check-in to Friday afternoon?', false),
      (3, 1, 11000, true,  'Doc, medyo nahihilo po ako kapag tumatayo. Hindi ko po nagawa ang balance exercise.', true),
      (3, 2, 10900, false, 'Salamat po sa pagsabi, Ma''am Teresita. Magpahinga po muna at tatawagan ko kayo ngayong araw. Kung lumala po, pumunta agad sa pinakamalapit na klinika.', true),
      (3, 3, 10000, false, 'Kumusta po kayo ngayon? Handa po ba kayong ituloy ang mga ehersisyo sa Lunes?', false)
    ) as m(n, seq, mins_ago, from_patient, content, is_read)
  loop
    select user_id into v_uid from public.patients where id = md5('stream-demo:patient:' || x.n)::uuid;
    if v_uid is null then
      raise exception 'Demo patient % has no app login, cannot add messages', x.n;
    end if;
    insert into public.messages (id, sender_id, receiver_id, content, read_at, created_at)
    values (md5('stream-demo:msg:' || x.n || ':' || x.seq)::uuid,
            case when x.from_patient then v_uid else v_tu end,
            case when x.from_patient then v_tu else v_uid end,
            x.content,
            case when x.is_read then now() - make_interval(mins => x.mins_ago - 5) end,
            now() - make_interval(mins => x.mins_ago))
    on conflict (id) do nothing;
  end loop;

  -- ------------------------------------------------------------------ notifications
  for x in
    select * from (values
      (1, 1, 'plan_updated',     'New exercise plan assigned', 'Your therapist assigned 3 exercises in "Right Arm Recovery - Phase 2".', 20, true),
      (1, 2, 'session_reminder', 'Time for today''s exercises', 'You have 3 exercises waiting in your plan.',                           1,  true),
      (1, 3, 'achievement',      '3-day streak!',               'You exercised 3 days in a row. Keep it up!',                           0,  false),
      (2, 1, 'plan_updated',     'New exercise plan assigned', 'Your therapist assigned 3 exercises in "Left Arm Strength Plan".',      19, true),
      (2, 2, 'session_reminder', 'Time for today''s exercises', 'You have 3 exercises waiting in your plan.',                           2,  true),
      (2, 3, 'therapist_message','New message from your therapist', 'Open Messages to read the reply from your therapist.',             0,  false),
      (3, 1, 'session_reminder', 'We missed you',               'Your exercises are waiting. Open the app when you are ready.',          3,  false),
      (3, 2, 'therapist_message','New message from your therapist', 'Open Messages to read the reply from your therapist.',             7,  false)
    ) as nf(n, seq, type, title, body, days_ago, is_read)
  loop
    select user_id into v_uid from public.patients where id = md5('stream-demo:patient:' || x.n)::uuid;
    insert into public.notifications (id, user_id, title, body, type, read, created_at)
    values (md5('stream-demo:notif:' || x.n || ':' || x.seq)::uuid, v_uid, x.title, x.body, x.type, x.is_read,
            now() - make_interval(days => x.days_ago, hours => case when x.days_ago = 0 then 0 else 2 end,
                                  mins => case when x.days_ago = 0 then 90 else 0 end))
    on conflict (id) do nothing;
  end loop;

  -- ------------------------------------------------------------------ progress checkpoints (patients 1 to 3)
  insert into public.progress_metrics (id, patient_id, date, rom_degrees, strength_score, balance_score, adherence_percent)
  select md5('stream-demo:pm:' || p.n || ':' || p.days_ago)::uuid, md5('stream-demo:patient:' || p.n)::uuid,
         current_date - p.days_ago, p.rom, p.strength, p.balance, p.adherence
  from (values
    (1, 14, 70, 40, 50, 55), (1, 7, 88, 52, 55, 68), (1, 1, 105, 63, 60, 78),
    (2, 14, 80, 55, 58, 60), (2, 7, 90, 58, 60, 70), (2, 1,  96, 62, 62, 76),
    (3, 14, 60, 35, 30, 45), (3, 7, 62, 36, 31, 38), (3, 1,  55, 34, 28, 25)
  ) as p(n, days_ago, rom, strength, balance, adherence)
  on conflict (id) do nothing;

  raise notice 'Demo data loaded for therapist % (%).', v_tname, v_therapist_email;
end
$seed$;

-- Quick checks (read-only). Expect on a fresh run: 10 patients, 3 linked, 12 plans (9 active, 2 completed, 1 draft),
-- 62 completed sessions and 62 logs, 3 progress rows per linked patient, 13 messages, 8 notifications.
select 'patients'      as what, count(*)::text as n from public.patients       where email ~ '^demo\.patient[0-9]{2}@example\.com$'
union all select 'linked',       count(*)::text from public.patients where user_id is not null and email ~ '^demo\.patient[0-9]{2}@example\.com$'
union all select 'plans',        count(*)::text from public.exercise_plans where patient_id in (select id from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$')
union all select 'sessions',     count(*)::text from public.sessions       where patient_id in (select id from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$')
union all select 'session_logs', count(*)::text from public.session_logs  where session_id in (select id from public.sessions where patient_id in (select id from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$'))
union all select 'alerts',       count(*)::text from public.alerts         where patient_id in (select id from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$')
union all select 'session_notes',count(*)::text from public.session_notes where patient_id in (select id from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$')
union all select 'messages',     count(*)::text from public.messages       where sender_id in (select id from public.users where email ~ '^demo\.patient[0-9]{2}@example\.com$') or receiver_id in (select id from public.users where email ~ '^demo\.patient[0-9]{2}@example\.com$')
union all select 'notifications',count(*)::text from public.notifications  where user_id in (select id from public.users where email ~ '^demo\.patient[0-9]{2}@example\.com$');
