-- STREAM v2: remove the demo data created by seed_demo.sql.
-- Only touches rows tied to demo.patientNN@example.com (NN = 01 to 10). Nothing else is deleted: not the
-- therapist, not Test Patient, not any other patient. One transaction: all or nothing. Safe to run twice.
--
-- The auth users are deleted last; public.users, and anything that cascades from users, goes with them.

do $rm$
declare
  v_pids uuid[];
  v_uids uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_pids
  from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$';

  select coalesce(array_agg(id), '{}') into v_uids
  from (
    select id from public.users where email ~ '^demo\.patient[0-9]{2}@example\.com$'
    union
    select id from auth.users  where email ~ '^demo\.patient[0-9]{2}@example\.com$'
  ) u;

  delete from public.notifications  where user_id = any (v_uids);
  delete from public.messages       where sender_id = any (v_uids) or receiver_id = any (v_uids);
  delete from public.alerts         where patient_id = any (v_pids);
  delete from public.session_notes  where patient_id = any (v_pids);
  delete from public.session_logs   where session_id in (select id from public.sessions where patient_id = any (v_pids));
  delete from public.sessions       where patient_id = any (v_pids);
  delete from public.plan_exercises where plan_id in (select id from public.exercise_plans where patient_id = any (v_pids));
  delete from public.exercise_plans where patient_id = any (v_pids);
  delete from public.progress_metrics where patient_id = any (v_pids);
  delete from public.patients       where id = any (v_pids);
  delete from auth.identities       where user_id = any (v_uids);
  delete from auth.users            where id = any (v_uids);   -- cascades to public.users
end
$rm$;

-- Expect 0 on every line.
select 'patients' as what, count(*) as left_over from public.patients where email ~ '^demo\.patient[0-9]{2}@example\.com$'
union all select 'users',       count(*) from public.users  where email ~ '^demo\.patient[0-9]{2}@example\.com$'
union all select 'auth_users',  count(*) from auth.users    where email ~ '^demo\.patient[0-9]{2}@example\.com$'
union all select 'alerts',      count(*) from public.alerts where message is not null and patient_id not in (select id from public.patients)
union all select 'sessions',    count(*) from public.sessions where patient_id not in (select id from public.patients);
