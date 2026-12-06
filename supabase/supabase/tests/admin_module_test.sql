-- STREAM v2: simulated-role security tests.
-- Run AFTER the four migrations and seed.sql, against a dev or local database.
-- Everything happens inside one transaction that is always rolled back; no rows survive.
-- Any failed expectation raises an exception and stops the script. On success the last
-- result row reads 'ALL TESTS PASSED'.

begin;

-- ---------------------------------------------------------------- helpers (rolled back with the rest)
create schema test_h;
grant usage on schema test_h to public;

-- Become an authenticated user. Call after `reset role`.
create function test_h.as_user(p_uid uuid) returns void language plpgsql as $$
declare v_email text;
begin
  select email into v_email from auth.users where id = p_uid;
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'email', v_email)::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end $$;

create function test_h.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;

-- The statement must fail with exactly this SQLSTATE.
create function test_h.expect_error(p_sql text, p_state text, p_label text) returns void
language plpgsql as $$
declare v_ok boolean := false;
begin
  begin
    execute p_sql;
    v_ok := true;
  exception when others then
    if sqlstate <> p_state then
      raise exception 'FAIL [%]: expected %, got % (%)', p_label, p_state, sqlstate, sqlerrm;
    end if;
  end;
  if v_ok then raise exception 'FAIL [%]: expected error %, but it succeeded', p_label, p_state; end if;
end $$;

-- A count query must return exactly p_expected.
create function test_h.expect_count(p_sql text, p_expected bigint, p_label text) returns void
language plpgsql as $$
declare v bigint;
begin
  execute p_sql into v;
  if v is distinct from p_expected then
    raise exception 'FAIL [%]: expected %, got %', p_label, p_expected, v;
  end if;
end $$;

-- ---------------------------------------------------------------- fixtures (as owner)
create table test_h.ids (k text primary key, v uuid);
grant all on test_h.ids to public;

insert into auth.users (id, aud, role, email, email_confirmed_at, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'admin@test.invalid',  now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000b1', 'authenticated', 'authenticated', 'ther1@test.invalid',  now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000b2', 'authenticated', 'authenticated', 'ther2@test.invalid',  now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000b3', 'authenticated', 'authenticated', 'ther3@test.invalid',  now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', 'pat1@test.invalid',   now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000c2', 'authenticated', 'authenticated', 'pat2@test.invalid',   now(), now(), now()),
  ('00000000-0000-0000-0000-0000000000d1', 'authenticated', 'authenticated', 'rando@test.invalid',  now(), now(), now());

-- signup trigger must have created a patient-role user row for each
select test_h.expect_count($$select count(*) from public.users where role = 'patient'$$, 7, 'signup trigger creates patient rows');

-- bootstrap the admin the way ops/bootstrap_first_admin.sql does (owner context)
update public.users set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';

-- ---------------------------------------------------------------- T01 admin provisions therapists
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
insert into test_h.ids select 'ther1', public.admin_provision_therapist('00000000-0000-0000-0000-0000000000b1', 'Therapist One',   'Clinic A', 'LIC-1', true);
insert into test_h.ids select 'ther2', public.admin_provision_therapist('00000000-0000-0000-0000-0000000000b2', 'Therapist Two',   'Clinic A', 'LIC-2', false);
insert into test_h.ids select 'ther3', public.admin_provision_therapist('00000000-0000-0000-0000-0000000000b3', 'Therapist Three', 'Clinic B', 'LIC-3', true);
select test_h.expect_count($$select count(*) from public.users where role = 'therapist'$$, 3, 'T01 provisioning promotes role');
select test_h.expect_count($$select count(*) from public.therapist_profiles where verification_status = 'pending'$$, 1, 'T01 un-verified therapist starts pending');
select test_h.expect_error($$select public.admin_provision_therapist('00000000-0000-0000-0000-0000000000b1', 'dup')$$, '23505', 'T01 cannot provision twice');
select test_h.expect_error($$select public.admin_provision_therapist('00000000-0000-0000-0000-0000000000a1', 'x')$$, '22023', 'T01 cannot turn the admin into a therapist');

-- ---------------------------------------------------------------- T02 patients create their own records
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.patients (user_id, name, email) values ('00000000-0000-0000-0000-0000000000c1', 'Patient One', 'pat1@test.invalid');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c2');
insert into public.patients (user_id, name, email) values ('00000000-0000-0000-0000-0000000000c2', 'Patient Two', 'pat2@test.invalid');
reset role;
insert into test_h.ids select 'pat1', id from public.patients where name = 'Patient One';
insert into test_h.ids select 'pat2', id from public.patients where name = 'Patient Two';

-- ---------------------------------------------------------------- T03 self-promotion is closed
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000d1');
select test_h.expect_error($$update public.users set role = 'therapist' where id = '00000000-0000-0000-0000-0000000000d1'$$, '42501', 'T03 user cannot change own role');
select test_h.expect_error($$update public.users set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d1'$$, '42501', 'T03 user cannot make self admin');
select test_h.expect_error($$insert into public.therapist_profiles (user_id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Fake Therapist')$$, '42501', 'T03 user cannot create a therapist profile');
select test_h.expect_error($$insert into public.users (id, email, role) values (gen_random_uuid(), 'x@test.invalid', 'admin')$$, '42501', 'T03 user cannot insert an admin row');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T03 a self-made account sees no patients');

-- ---------------------------------------------------------------- T04 unassigned patients are invisible to therapists
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T04 verified therapist cannot see unassigned patients');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b2');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T04 pending therapist sees nothing');

-- ---------------------------------------------------------------- T05 admin assignment rules
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T05 admin has no direct patient access');
select test_h.expect_count($$select count(*) from public.admin_list_patients()$$, 2, 'T05 admin sees the minimal patient directory');
select test_h.expect_error(format($$select public.admin_assign_patient(%L, %L)$$, (select v from test_h.ids where k='pat1'), (select v from test_h.ids where k='ther2')), '22023', 'T05 cannot assign to a pending therapist');
select public.admin_assign_patient((select v from test_h.ids where k='pat1'), (select v from test_h.ids where k='ther1'));
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 1, 'T05 assigned patient is visible to the assigned therapist');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b3');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T05 other therapist still sees nothing');

-- ---------------------------------------------------------------- T06 H-20: patient cannot reassign or tamper
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c1');
select test_h.expect_error(format($$update public.patients set therapist_id = %L where user_id = %L$$, (select v from test_h.ids where k='ther3'), '00000000-0000-0000-0000-0000000000c1'), '42501', 'T06 patient cannot change own therapist_id');
select test_h.expect_error($$update public.patients set claim_code = 'HACK' where user_id = '00000000-0000-0000-0000-0000000000c1'$$, '42501', 'T06 patient cannot set claim_code');
select test_h.expect_error($$update public.patients set total_sessions = 999 where user_id = '00000000-0000-0000-0000-0000000000c1'$$, '42501', 'T06 patient cannot forge stats');
select test_h.expect_error($$update public.patients set user_id = '00000000-0000-0000-0000-0000000000c2' where user_id = '00000000-0000-0000-0000-0000000000c1'$$, '42501', 'T06 patient cannot re-point user_id');
update public.patients set age = 61 where user_id = '00000000-0000-0000-0000-0000000000c1';   -- allowed column
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000d1');
select test_h.expect_error(format($$insert into public.patients (user_id, name, email, therapist_id) values (%L, 'Forged', 'f@test.invalid', %L)$$, '00000000-0000-0000-0000-0000000000d1', (select v from test_h.ids where k='ther3')), '42501', 'T06 patient cannot insert a record pointing at a therapist');

-- ---------------------------------------------------------------- T07 H-21: messages
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c1');
select test_h.expect_error($$insert into public.messages (sender_id, receiver_id, content) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b3', 'hi')$$, '42501', 'T07 cannot message a therapist who is not yours');
select test_h.expect_error($$insert into public.messages (sender_id, receiver_id, content) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'spoof')$$, '42501', 'T07 cannot spoof the sender');
insert into public.messages (sender_id, receiver_id, content) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Hello therapist');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.messages$$, 1, 'T07 receiver sees the message');
select test_h.expect_error($$update public.messages set content = 'rewritten' where receiver_id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', 'T07 receiver cannot rewrite content');
select test_h.expect_error($$update public.messages set sender_id = '00000000-0000-0000-0000-0000000000b3' where receiver_id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', 'T07 receiver cannot rewrite sender');
update public.messages set read_at = now() where receiver_id = '00000000-0000-0000-0000-0000000000b1';   -- allowed
insert into public.messages (sender_id, receiver_id, content) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'Hello patient');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b3');
select test_h.expect_count($$select count(*) from public.messages$$, 0, 'T07 uninvolved therapist sees no messages');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select test_h.expect_count($$select count(*) from public.messages$$, 0, 'T07 admin cannot read message content');
select test_h.expect_count($$select (public.admin_message_stats()->>'total')::bigint$$, 2, 'T07 admin gets message metadata');

-- ---------------------------------------------------------------- T08 sessions, logs, plans
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
insert into public.exercise_plans (patient_id, therapist_id, name, start_date, end_date)
  values ((select v from test_h.ids where k='pat1'), (select v from test_h.ids where k='ther1'), 'Plan A', current_date, current_date + 14);
select test_h.expect_error(format($$insert into public.exercise_plans (patient_id, therapist_id, name, start_date, end_date) values (%L, %L, 'Plan X', current_date, current_date + 1)$$, (select v from test_h.ids where k='pat2'), (select v from test_h.ids where k='ther1')), '42501', 'T08 therapist cannot write a plan for an unassigned patient');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.sessions (patient_id, plan_id, started_at, status)
  values ((select v from test_h.ids where k='pat1'), (select id from public.exercise_plans limit 1), now() - interval '1 minute', 'in_progress');
insert into public.session_logs (session_id, exercise_id, reps_completed, accuracy_score)
  values ((select id from public.sessions limit 1), '143d5922-5ab2-4492-a889-157ba3feabac', 8, 91);
update public.sessions set status = 'completed', completed_at = now(), duration_seconds = 60 where patient_id = (select v from test_h.ids where k='pat1');
reset role;
select test_h.expect_count($$select total_sessions from public.patients where name = 'Patient One'$$, 1, 'T08 trigger recalculated patient stats');
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.sessions$$, 1, 'T08 assigned therapist sees the session');
select test_h.expect_count($$select count(*) from public.exercise_plans$$, 1, 'T08 assigned therapist sees the plan');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b3');
select test_h.expect_count($$select count(*) from public.sessions$$, 0, 'T08 other therapist sees no sessions');
select test_h.expect_count($$select count(*) from public.exercise_plans$$, 0, 'T08 other therapist sees no plans');

-- ---------------------------------------------------------------- T09 therapist cannot touch admin-controlled columns
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_error($$update public.therapist_profiles set is_active = true where user_id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', 'T09 therapist cannot edit is_active');
select test_h.expect_error($$update public.therapist_profiles set license_number = 'FORGED' where user_id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', 'T09 therapist cannot edit license_number');
select test_h.expect_error($$update public.therapist_profiles set verification_status = 'verified' where user_id = '00000000-0000-0000-0000-0000000000b1'$$, '42501', 'T09 therapist cannot self-verify');
update public.therapist_profiles set clinic_name = 'Clinic A (renamed)' where user_id = '00000000-0000-0000-0000-0000000000b1';   -- allowed setting
select test_h.expect_error($$select public.admin_set_therapist_verification(gen_random_uuid(), 'verified')$$, '42501', 'T09 therapist cannot call admin RPCs');
select test_h.expect_error($$select public.admin_overview()$$, '42501', 'T09 therapist cannot read the admin overview');
select test_h.expect_error($$insert into public.exercises (name, category, difficulty) values ('Sneaky', 'balance', 'easy')$$, '42501', 'T09 therapist cannot edit the exercise library');

-- ---------------------------------------------------------------- T10 deactivation and un-verification are enforced server-side
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select public.admin_set_therapist_active((select v from test_h.ids where k='ther1'), false, 'test');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T10 deactivated therapist loses patient access');
select test_h.expect_count($$select count(*) from public.sessions$$, 0, 'T10 deactivated therapist loses session access');
select test_h.expect_error($$insert into public.messages (sender_id, receiver_id, content) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'still here?')$$, '42501', 'T10 deactivated therapist cannot message');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select public.admin_set_therapist_active((select v from test_h.ids where k='ther1'), true, 'test');
select public.admin_set_therapist_verification((select v from test_h.ids where k='ther1'), 'pending', 'test');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T10 un-verified therapist loses patient access');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select public.admin_set_therapist_verification((select v from test_h.ids where k='ther1'), 'verified', 'test');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 1, 'T10 re-verified therapist regains access');

-- ---------------------------------------------------------------- T11 reassignment moves access
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select public.admin_assign_patient((select v from test_h.ids where k='pat1'), (select v from test_h.ids where k='ther3'));
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b1');
select test_h.expect_count($$select count(*) from public.patients$$, 0, 'T11 previous therapist loses the patient');
select test_h.expect_count($$select count(*) from public.exercise_plans$$, 0, 'T11 previous therapist loses the plans');
select test_h.expect_count($$select count(*) from public.sessions$$, 0, 'T11 previous therapist loses the sessions');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b3');
select test_h.expect_count($$select count(*) from public.patients$$, 1, 'T11 new therapist gains the patient');
select test_h.expect_count($$select count(*) from public.sessions$$, 1, 'T11 new therapist gains the sessions');

-- ---------------------------------------------------------------- T12 admin tools
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select test_h.expect_count($$select (public.admin_overview()->'patients'->>'total')::bigint$$, 2, 'T12 overview counts patients');
select test_h.expect_count($$select (public.admin_overview()->'patients'->>'unassigned')::bigint$$, 1, 'T12 overview counts unassigned patients');
select test_h.expect_count($$select count(*) from public.admin_list_users()$$, 7, 'T12 user directory lists everyone');
select test_h.expect_count($$select count(*) from public.users$$, 7, 'T12 admin can read users directly');
insert into public.exercises (name, category, difficulty) values ('Admin Added', 'balance', 'easy');   -- admin may edit the library
select test_h.expect_count($$select count(*) from public.exercises$$, 8, 'T12 admin added an exercise');

-- stuck-session metric: backdate an in-progress session (owner context)
reset role;
insert into public.sessions (patient_id, started_at, status)
  values ((select v from test_h.ids where k='pat2'), now() - interval '5 hours', 'in_progress');
select test_h.as_user('00000000-0000-0000-0000-0000000000a1');
select test_h.expect_count($$select (public.admin_overview()->'sessions'->>'stuck')::bigint$$, 1, 'T12 stuck-session metric');
select test_h.expect_count($$select (public.admin_overview(interval '10 hours')->'sessions'->>'stuck')::bigint$$, 0, 'T12 stuck threshold is a parameter');

-- ---------------------------------------------------------------- T13 audit log
select test_h.expect_count($$select count(*) from public.admin_audit_log where action like 'therapist.%' or action = 'patient.assign'$$, 9, 'T13 every admin action was audited');
select test_h.expect_error($$insert into public.admin_audit_log (action, target_type) values ('forged', 'x')$$, '42501', 'T13 admin cannot write the log directly');
select test_h.expect_error($$update public.admin_audit_log set action = 'edited'$$, '42501', 'T13 log cannot be edited');
select test_h.expect_error($$delete from public.admin_audit_log$$, '42501', 'T13 log cannot be deleted');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000b3');
select test_h.expect_count($$select count(*) from public.admin_audit_log$$, 0, 'T13 therapists cannot read the log');
reset role;
select test_h.expect_error($$delete from public.admin_audit_log$$, '42501', 'T13 even the owner cannot delete audit rows');

-- ---------------------------------------------------------------- T14 anon and internal functions
reset role;
select test_h.as_anon();
select test_h.expect_error($$select count(*) from public.patients$$, '42501', 'T14 anon has no table access');
select test_h.expect_error($$select public.is_admin()$$, '42501', 'T14 anon cannot call is_admin');
reset role;
select test_h.as_user('00000000-0000-0000-0000-0000000000c1');
select test_h.expect_error($$select public.recalculate_patient_stats(gen_random_uuid())$$, '42501', 'T14 internal stats function is not callable');
select test_h.expect_error($$select public.create_missed_session_alerts()$$, '42501', 'T14 alert job is not callable');
select test_h.expect_error($$select public._audit('x', 'y', null, null)$$, '42501', 'T14 _audit is not callable');

reset role;
select 'ALL TESTS PASSED' as result;
rollback;
