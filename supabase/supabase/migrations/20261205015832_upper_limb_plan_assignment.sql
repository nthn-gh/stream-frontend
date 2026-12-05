begin;

insert into public.exercises
  (name, description, category, difficulty, instructions, target_joints, duration_minutes, duration_seconds)
values
  ('Elbow Flexion', 'Bend the arm at the elbow joint', 'upper_body', 'medium',
   'Start with your arm at your side and your elbow straight. Bend your elbow, then return to the starting position.',
   array['elbow'], 10, 600),
  ('Wrist Bend', 'Bend the hand at the wrist joint', 'upper_body', 'easy',
   'Keep your hand visible and your fingers extended. Bend your wrist, then return to the starting position.',
   array['wrist'], 10, 600)
on conflict (lower(name)) do nothing;

create unique index plan_exercises_plan_id_exercise_id_key
  on public.plan_exercises (plan_id, exercise_id);

-- Use numeric inputs so fractional values can be rejected before conversion to integer columns.
create function public.assign_plan_exercise(
  p_patient_id uuid,
  p_exercise_id uuid,
  p_sets numeric,
  p_reps numeric,
  p_rom_min numeric default null,
  p_rom_max numeric default null
)
returns table (plan_id uuid, plan_name text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_therapist_id uuid := public.current_therapist_id();
  v_plan public.exercise_plans%rowtype;
  v_exercise public.exercises%rowtype;
  v_duration_seconds integer;
  v_order integer;
  v_constraint text;
begin
  if v_therapist_id is null then
    raise exception 'A verified and active therapist is required.' using errcode = '42501';
  end if;

  if p_sets is null or p_sets not between 1 and 2147483647 or p_sets <> pg_catalog.trunc(p_sets)
     or p_reps is null or p_reps not between 1 and 2147483647 or p_reps <> pg_catalog.trunc(p_reps) then
    raise exception 'Sets and reps must be positive whole numbers within the supported range.' using errcode = '22023';
  end if;

  if (p_rom_min is not null and (p_rom_min not between 0 and 180 or p_rom_min <> pg_catalog.trunc(p_rom_min)))
     or (p_rom_max is not null and (p_rom_max not between 0 and 180 or p_rom_max <> pg_catalog.trunc(p_rom_max)))
     or p_rom_min > p_rom_max then
    raise exception 'ROM must be in whole degrees from 0 to 180, with the minimum no higher than the maximum.'
      using errcode = '22023';
  end if;

  -- Check the patient's current assignment as well as plan ownership. Locking the patient
  -- keeps reassignment and inserts of new plans from racing with the plan lookup.
  perform patient.id
  from public.patients as patient
  where patient.id = p_patient_id and patient.therapist_id = v_therapist_id
  for update;

  if not found then
    raise exception 'You do not have access to assign exercises to this patient.' using errcode = '42501';
  end if;

  -- Match PatientRepository.getActiveExercisePlan() on Android, including plans by a prior therapist.
  select active_plan.* into v_plan
  from public.exercise_plans as active_plan
  where active_plan.patient_id = p_patient_id and active_plan.status = 'active'
  order by active_plan.created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'This patient has no active plan. Create an exercise plan first.' using errcode = 'P0002';
  end if;

  if v_plan.therapist_id <> v_therapist_id then
    raise exception 'The patient''s active plan belongs to another therapist.' using errcode = '42501';
  end if;

  select exercise.* into v_exercise
  from public.exercises as exercise
  where exercise.id = p_exercise_id
    and exercise.category = 'upper_body'
    and pg_catalog.lower(exercise.name) in ('elbow flexion', 'elbow extension', 'shoulder flexion', 'wrist bend');

  if not found then
    raise exception 'Choose a supported upper-limb exercise.' using errcode = '22023';
  end if;

  v_duration_seconds := case when v_exercise.duration_seconds > 0 then v_exercise.duration_seconds
    else greatest(1, coalesce(nullif(v_exercise.duration_minutes, 0), 10)) * 60 end;

  select coalesce(pg_catalog.max(assigned."order"), -1) + 1 into v_order
  from public.plan_exercises as assigned
  where assigned.plan_id = v_plan.id;

  begin
    insert into public.plan_exercises
      (plan_id, exercise_id, sets, reps, rom_min_degrees, rom_max_degrees, duration_minutes, duration_seconds, difficulty, "order")
    values
      (v_plan.id, v_exercise.id, p_sets::integer, p_reps::integer, p_rom_min::integer, p_rom_max::integer,
       greatest(1, pg_catalog.round(v_duration_seconds / 60.0)::integer), v_duration_seconds, v_exercise.difficulty, v_order);
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'plan_exercises_plan_id_exercise_id_key' then
      raise exception 'This exercise is already assigned to the active plan.' using errcode = '23505';
    end if;
    raise;
  end;

  return query select v_plan.id, v_plan.name;
end;
$$;

revoke all on function public.assign_plan_exercise(uuid, uuid, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.assign_plan_exercise(uuid, uuid, numeric, numeric, numeric, numeric) to authenticated;

commit;

-- Expect four rows with upper_body and the expected elbow, shoulder or wrist tag.
select id, name, category, target_joints
from public.exercises
where lower(name) in ('elbow flexion', 'elbow extension', 'shoulder flexion', 'wrist bend')
order by lower(name);

-- Expect both indexes to be unique and valid.
select idx.relname, i.indisunique, i.indisvalid, pg_get_indexdef(i.indexrelid) as definition
from pg_index i
join pg_class idx on idx.oid = i.indexrelid
where (i.indrelid = 'public.exercises'::regclass and idx.relname = 'exercises_name_lower_key')
   or (i.indrelid = 'public.plan_exercises'::regclass and idx.relname = 'plan_exercises_plan_id_exercise_id_key')
order by idx.relname;

-- Expect zero duplicate plan/exercise pairs.
select plan_id, exercise_id, count(*) as duplicate_count
from public.plan_exercises
group by plan_id, exercise_id
having count(*) > 1;

-- Expect SECURITY DEFINER, an empty search path and execution for authenticated only among public API roles.
select p.prosecdef, p.proconfig,
  exists (
    select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
    where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
  ) as public_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
where p.oid = 'public.assign_plan_exercise(uuid, uuid, numeric, numeric, numeric, numeric)'::regprocedure;
