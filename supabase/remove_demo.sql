-- Run as the database owner. This transaction is limited to the demo namespace.
begin;
select pg_advisory_xact_lock(hashtextextended('stream-demo-v2', 0));

create temporary table stream_demo_targets on commit drop as
with expected as (
  select n, 'demo.patient' || lpad(n::text, 2, '0') || '@example.com' as email,
         md5('stream-demo-v2:patient:' || n)::uuid as patient_id,
         case when n <= 3 then md5('stream-demo-v2:auth:' || n)::uuid end as expected_auth_id
  from generate_series(1, 10) as g(n)
)
select e.*, p.user_id as linked_user_id, a.id as owned_auth_id
from expected e
left join public.patients p on p.id = e.patient_id and lower(p.email) = e.email
left join auth.users a on a.id = e.expected_auth_id and lower(a.email) = e.email;

-- A matching ID whose email was changed might no longer be a demo record. Also
-- refuse to cascade into a different patient's records or change their plan links.
do $guard$
begin
  if exists (
    select 1 from public.patients p join stream_demo_targets t on t.patient_id = p.id
    where lower(p.email) is distinct from t.email
  ) or exists (
    select 1 from auth.users a join stream_demo_targets t on t.expected_auth_id = a.id
    where lower(a.email) is distinct from t.email
  ) then
    raise exception 'A demo ID has a different email; review the conflicting record before removal';
  end if;

  if exists (
    select 1 from public.users u join stream_demo_targets t on t.owned_auth_id = u.id
    where u.role is distinct from 'patient' or lower(u.email) is distinct from t.email
  ) or exists (
    select 1 from public.patients p join stream_demo_targets t on t.owned_auth_id = p.user_id
    where p.id <> t.patient_id
  ) or exists (
    select 1 from public.therapist_profiles tp join stream_demo_targets t
      on t.owned_auth_id in (tp.user_id, tp.verified_by)
  ) then
    raise exception 'A demo login has a non-demo dependency; review it before removal';
  end if;

  if exists (
    select 1 from public.sessions s join public.exercise_plans p on p.id = s.plan_id
    where p.patient_id in (select patient_id from stream_demo_targets)
      and s.patient_id not in (select patient_id from stream_demo_targets)
  ) or exists (
    select 1 from public.session_notes n join public.sessions s on s.id = n.session_id
    where s.patient_id in (select patient_id from stream_demo_targets)
      and n.patient_id not in (select patient_id from stream_demo_targets)
  ) then
    raise exception 'A non-demo session or note refers to demo data; review it before removal';
  end if;
end;
$guard$;

create temporary table stream_demo_plans on commit drop as
select p.id from public.exercise_plans p join stream_demo_targets t on t.patient_id = p.patient_id;

create temporary table stream_demo_sessions on commit drop as
select s.id from public.sessions s join stream_demo_targets t on t.patient_id = s.patient_id;

-- A pre-existing login reused by the seed keeps its account and unrelated communication.
create temporary table stream_demo_notification_ids on commit drop as
select n.id
from public.notifications n
where exists (
  select 1 from stream_demo_targets t
  where n.user_id = t.owned_auth_id
     or (n.user_id = t.linked_user_id and n.id in (
       select md5('stream-demo-v2:notification:' || t.n || ':' || g.i)::uuid
       from generate_series(1, 3) as g(i)
     ))
);

create temporary table stream_demo_message_ids on commit drop as
select m.id
from public.messages m
where exists (
  select 1 from stream_demo_targets t
  where (
    (t.linked_user_id in (m.sender_id, m.receiver_id) or t.owned_auth_id in (m.sender_id, m.receiver_id))
    and m.id in (
      select md5('stream-demo-v2:message:' || t.n || ':' || g.i)::uuid
      from generate_series(1, 5) as g(i)
    )
  ) or (
    t.owned_auth_id in (m.sender_id, m.receiver_id)
    and exists (
      select 1 from public.users u
      where lower(u.email) = 'demo.therapist@example.com' and u.role = 'therapist'
        and u.id in (m.sender_id, m.receiver_id)
    )
  )
);

-- Messages and notifications have NO ACTION FKs to public.users.
delete from public.notifications where id in (select id from stream_demo_notification_ids);
delete from public.messages where id in (select id from stream_demo_message_ids);
delete from public.alerts where patient_id in (select patient_id from stream_demo_targets);
delete from public.session_notes where patient_id in (select patient_id from stream_demo_targets);
delete from public.session_logs where session_id in (select id from stream_demo_sessions);
delete from public.sessions where id in (select id from stream_demo_sessions);
delete from public.plan_exercises where plan_id in (select id from stream_demo_plans);
delete from public.exercise_plans where id in (select id from stream_demo_plans);
delete from public.progress_metrics where patient_id in (select patient_id from stream_demo_targets);
delete from public.patients p using stream_demo_targets t where p.id = t.patient_id and lower(p.email) = t.email;

-- A demo login with a message outside the removable thread causes the NO ACTION FK
-- to reject the final delete and roll back this transaction, preserving that message.
delete from auth.identities where user_id in (select owned_auth_id from stream_demo_targets);
delete from auth.users a using stream_demo_targets t where a.id = t.owned_auth_id and lower(a.email) = t.email;

select 'notifications' as item, count(*) as remaining from public.notifications where id in (select id from stream_demo_notification_ids)
union all select 'messages', count(*) from public.messages where id in (select id from stream_demo_message_ids)
union all select 'alerts', count(*) from public.alerts where patient_id in (select patient_id from stream_demo_targets)
union all select 'session_notes', count(*) from public.session_notes where patient_id in (select patient_id from stream_demo_targets)
union all select 'session_logs', count(*) from public.session_logs where session_id in (select id from stream_demo_sessions)
union all select 'sessions', count(*) from public.sessions where patient_id in (select patient_id from stream_demo_targets)
union all select 'plan_exercises', count(*) from public.plan_exercises where plan_id in (select id from stream_demo_plans)
union all select 'exercise_plans', count(*) from public.exercise_plans where patient_id in (select patient_id from stream_demo_targets)
union all select 'progress_metrics', count(*) from public.progress_metrics where patient_id in (select patient_id from stream_demo_targets)
union all select 'patients', count(*) from public.patients where id in (select patient_id from stream_demo_targets)
union all select 'public.users', count(*) from public.users where id in (select owned_auth_id from stream_demo_targets)
union all select 'auth.identities', count(*) from auth.identities where user_id in (select owned_auth_id from stream_demo_targets)
union all select 'auth.users', count(*) from auth.users where id in (select owned_auth_id from stream_demo_targets);

commit;
