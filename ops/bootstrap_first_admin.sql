-- STREAM v2: create the first admin. Run ONCE, as the database owner (SQL editor or CLI).
--
-- 1. Dashboard > Authentication > Users > Add user: the admin email, a password you choose,
--    "Auto Confirm User" on. (Never put the password in chat, a file or the repo.)
-- 2. Run this script. It promotes that account and writes the first audit row.
--
-- Change v_email here if the admin address changes. Everything else is guarded.
do $$
declare
  v_email text := lower('admin@example.com');
  v_id    uuid;
begin
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is null then
    raise exception 'No auth user for %. Create it in the dashboard first.', v_email;
  end if;
  if exists (select 1 from public.users where role = 'admin' and id <> v_id) then
    raise exception 'An admin already exists. Manage admins through the admin tools.';
  end if;
  if exists (select 1 from public.therapist_profiles where user_id = v_id)
     or exists (select 1 from public.patients where user_id = v_id) then
    raise exception '% already has a therapist or patient record; use a dedicated admin account.', v_email;
  end if;

  update public.users
  set role = 'admin', full_name = coalesce(nullif(btrim(full_name), ''), 'STREAM Admin')
  where id = v_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, target_type, target_id, details)
  values (null, 'bootstrap', 'admin.bootstrap', 'user', v_id, jsonb_build_object('email', v_email));
end
$$;
