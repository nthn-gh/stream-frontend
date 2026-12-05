begin;

alter table public.patients
  add column stroke_type_code text,
  add column stroke_type_other text,
  add constraint patients_stroke_type_code_check check (
    stroke_type_code in (
      'ischemic', 'hemorrhagic_intracerebral', 'hemorrhagic_subarachnoid', 'tia', 'unknown', 'other'
    )
  ),
  add constraint patients_stroke_type_other_check check (
    case when stroke_type_code = 'other' then
      stroke_type_other is not null and stroke_type_other ~ '[^[:space:]]'
    else
      stroke_type_other is null
    end
  );

grant insert (stroke_type_code, stroke_type_other) on public.patients to authenticated;

-- The insert grant is shared by patients and therapists. Only the therapist
-- branch of the existing insert policy may set the clinical classification.
create policy patients_insert_stroke_type_therapist
  on public.patients as restrictive for insert to authenticated
  with check (
    stroke_type_code is null
    or (user_id is null and therapist_id = (select public.current_therapist_id()))
  );

create function public.update_patient_stroke_type(
  p_patient_id uuid,
  p_stroke_type_code text,
  p_stroke_type_other text default null
)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_therapist_id uuid := public.current_therapist_id();
  v_updated_at timestamptz;
begin
  if v_therapist_id is null then
    raise exception 'A verified and active therapist is required.' using errcode = '42501';
  end if;

  if p_stroke_type_code is null then
    raise exception 'Select a stroke type.' using errcode = '22023';
  end if;

  update public.patients as patient
  set stroke_type_code = p_stroke_type_code,
      stroke_type_other = case when p_stroke_type_code = 'other'
                               then nullif(pg_catalog.btrim(p_stroke_type_other), '')
                               else null end,
      updated_at = pg_catalog.now()
  where patient.id = p_patient_id and patient.therapist_id = v_therapist_id
  returning patient.updated_at into v_updated_at;

  if not found then
    raise exception 'You do not have access to edit this patient.' using errcode = '42501';
  end if;

  return v_updated_at;
end;
$$;

revoke all on function public.update_patient_stroke_type(uuid, text, text) from public, anon;
grant execute on function public.update_patient_stroke_type(uuid, text, text) to authenticated;

commit;

-- Verification: the legacy and both new columns are nullable text.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'patients'
  and column_name in ('stroke_type', 'stroke_type_code', 'stroke_type_other')
order by column_name;

-- Both checks should exist and be validated.
select conname, convalidated, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.patients'::regclass
  and conname in ('patients_stroke_type_code_check', 'patients_stroke_type_other_check')
order by conname;

-- Expect SECURITY DEFINER, a pinned search path, and authenticated execution only among API callers.
select p.prosecdef, p.proconfig,
  exists (
    select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
    where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
  ) as public_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
where p.oid = 'public.update_patient_stroke_type(uuid, text, text)'::regprocedure;

-- Expect INSERT to be granted for the new columns and direct UPDATE to be unavailable.
select column_name,
  has_column_privilege('authenticated', 'public.patients', column_name::text, 'INSERT') as can_insert,
  has_column_privilege('authenticated', 'public.patients', column_name::text, 'UPDATE') as can_update
from information_schema.columns
where table_schema = 'public' and table_name = 'patients'
  and column_name in ('stroke_type_code', 'stroke_type_other')
order by column_name;

-- Confirm the original read/insert/self-update policies and the restrictive insert policy.
select policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'patients'
order by policyname;
