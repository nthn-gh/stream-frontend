# Task 2 audit — Upper-limb exercise catalog and patient assignment

**2026-12-05 · STOP for decision.** The v2 seed has seven distinct exercises. Two are upper-limb exercises the Android tracker can score. Elbow Flexion and Wrist Bend have tracker support and are missing from the seed. The portal’s current assignment flow always creates a new plan. Android loads only the newest plan marked active, so reusing that write flow for every dropdown submission could hide an existing plan from the patient.

## Catalog inventory

All seven rows below come from the local [v2 seed](../../supabase/supabase/seed.sql). The audit checked IDs and names for duplicates, including case and surrounding spaces. The mappings come from the [Android resolver](../../../STREAM/app/src/main/java/com/tech/stream/viewmodel/ExerciseSessionViewModel.kt#L521) and [RepCounter](../../../STREAM/app/src/main/java/com/tech/stream/ml/RepCounter.kt#L475).

| Exercise | ID | Category | `target_joints` | `RepCounter.ExerciseType` | New dropdown |
| --- | --- | --- | --- | --- | --- |
| Ankle Dorsiflexion | `ad26ad46-c263-4d8f-a8ce-71cec1a4bb05` | `lower_body` | `{ankle}` | None | Exclude. No ankle angle tracker. |
| Balance Training | `a620e1c6-e030-4e56-b480-4f282df1dff1` | `balance` | `NULL` | None | Exclude. Balance is explicitly untracked. |
| Elbow Extension | `143d5922-5ab2-4492-a889-157ba3feabac` | `upper_body` | `{elbow}` | `ELBOW_FLEXION` | Include. Counts extension from a bent baseline after calibration. The fixed-threshold fallback counts curls and does not count that extension cycle. |
| Knee Extension | `8e494f76-c589-4bd4-9589-e529c54b5b37` | `lower_body` | `{knee}` | None | Exclude. No knee angle tracker. |
| Neck Rotation | `9e8b1f2b-5f16-4bfb-b312-6283cb7b834a` | `flexibility` | `{neck}` | None | Exclude. No neck rotation tracker. |
| Shoulder Flexion | `86f4a712-3427-4f8f-a2cf-844f79b08beb` | `upper_body` | `{shoulder}` | `SHOULDER_FLEXION` | Include. The counter expects a straight arm and a visible open hand. |
| Standing Balance | `28fa63c5-6040-48c2-b140-3627aaf4d648` | `balance` | `NULL` | None | Exclude. Distinct from Balance Training by name and ID, with the same seeded description. |

| Proposed catalog row | Category | `target_joints` | `RepCounter.ExerciseType` | Evidence |
| --- | --- | --- | --- | --- |
| Elbow Flexion | `upper_body` | `{elbow}` | `ELBOW_FLEXION` | Existing unit-test source covers a calibrated curl. |
| Wrist Bend | `upper_body` | `{wrist}` | `WRIST_BEND` | The angle is elbow–wrist–index fingertip, with a visible open hand. Existing unit-test source covers a calibrated bend. |

Forearm pronation and supination are excluded because the single-camera tracker has no forearm axial rotation measurement. A wrist or hand tag would route them to `WRIST_BEND` and measure a different motion. The same joint tag can also misroute shoulder abduction to Shoulder Flexion. The dropdown should therefore use the live `upper_body` catalog and confirm the exercise is one of the four supported motions by catalog identity. Existing tests were read as source and were not run in this audit. [RepCounter tests](../../../STREAM/app/src/test/java/com/tech/stream/ml/RepCounterTest.kt#L178) · [Android resolver](../../../STREAM/app/src/main/java/com/tech/stream/viewmodel/ExerciseSessionViewModel.kt#L521)

**Deduplication.** `20261021_deduplicate_exercises_unique_name.sql` is marked `NOT APPLIED` and documents three repeated names in the old project. It would repoint historical rows in `plan_exercises`, `sessions`, and `session_logs` before deleting catalog rows. The November v2 baseline already declares the unique index `exercises_name_lower_key` on `lower(name)`, and its seed carries the seven retained IDs. The November v2 evidence recorded seven exercises. The live catalog, current index validity, and remote migration history were not queried this turn. The index definition would still permit spelling variants and names that differ only by leading or trailing spaces. [October migration](../../supabase/migrations/20261021_deduplicate_exercises_unique_name.sql) · [v2 schema](../../supabase/supabase/migrations/20261111104357_baseline_schema.sql#L79) · [Historical v2 evidence](../../stream-v2/EVIDENCE.md#L63)

## Findings and write path

| Severity | Finding | Evidence |
| --- | --- | --- |
| High | **Patient Profile links to the general wizard.** Its links pass `?patientId=`, but the wizard starts on patient selection and never reads the query. The wizard can list all categories, uses checkboxes by exercise ID, and configures sets, reps, duration, difficulty, and min/max ROM. It always calls the create-plan path. | [Patient Profile](../../src/views/PatientProfileView.vue#L8) · [Wizard](../../src/views/AssignExerciseView.vue#L427) · [Submit path](../../src/views/AssignExerciseView.vue#L499) |
| High | **Plan creation can succeed before child insertion fails.** The store inserts a new active row in `exercise_plans`, sends a separate batch insert to `plan_exercises`, and then attempts a `plan_updated` notification. An error on the second write leaves an empty plan. Android chooses the most recently created row with status `active` and returns no exercises when that row is empty. Its active-plan query has no start/end-date condition. | [Portal store](../../src/stores/exerciseStore.ts#L109) · [Android active-plan selection](../../../STREAM/app/src/main/java/com/tech/stream/data/repository/PatientRepository.kt#L63) · [Android empty-plan result](../../../STREAM/app/src/main/java/com/tech/stream/data/repository/PatientRepository.kt#L109) |
| High | **Catalog name uniqueness is separate from plan exercise uniqueness.** The v2 schema has no unique `(plan_id, exercise_id)` pair. The wizard’s selection keeps an ID once in a local draft, but the database can accept the same pair from another request. Android therapist assignment searches then updates or inserts in separate operations. Android history groups by `(plan_id, exercise_id)` and uses the first row, so duplicates can make the original target ambiguous. | [v2 plan schema](../../supabase/supabase/migrations/20261111104357_baseline_schema.sql#L97) · [Android therapist writer](../../../STREAM/app/src/main/java/com/tech/stream/data/supabase/TherapistRepository.kt#L310) · [Android history reader](../../../STREAM/app/src/main/java/com/tech/stream/data/supabase/SessionRepository.kt#L242) |
| High | **The current therapist may be different from the plan author.** v2 plan reads follow the assigned patient. Plan writes require the verified and active therapist plus ownership, and `plan_exercises` writes require ownership of a visible parent plan. Portal `fetchPatientPlans()` also filters by author, while Android’s patient query does not. Reassignment can therefore leave an Android-visible plan that the new therapist may see under RLS but cannot edit. | [v2 plan policies](../../supabase/supabase/migrations/20261111104449_baseline_security.sql#L130) · [Portal author filter](../../src/stores/exerciseStore.ts#L255) · [Android active-plan selection](../../../STREAM/app/src/main/java/com/tech/stream/data/repository/PatientRepository.kt#L63) |
| Medium | **ROM is excursion from the calibrated start.** The existing wizard checks linked account, presence of dates/name, and date order. It does not validate integer sets/reps or the ROM range and order before sending. Android feeds `rom_min_degrees` into calibrated count thresholds and both bounds into the per-completed-rep scorer. An unreachable prescribed minimum can reject calibration. With no ROM target, a completed positive excursion gets the scorer’s default 100. | [Wizard validation](../../src/views/AssignExerciseView.vue#L399) · [Android session wiring](../../../STREAM/app/src/main/java/com/tech/stream/viewmodel/ExerciseSessionViewModel.kt#L202) · [Thresholds](../../../STREAM/app/src/main/java/com/tech/stream/ml/RepCounter.kt#L637) · [Scorer](../../../STREAM/app/src/main/java/com/tech/stream/ml/AccuracyScorer.kt#L15) |

**End to end.** The portal reads live `exercises`, queues the IDs and configuration, and writes to `exercise_plans` and `plan_exercises`. The notification has separate error handling and there is no portal session insert. Android reads `exercise_plans` by patient and active status, reads `plan_exercises` by plan and order, and joins the catalog records by `exercise_id`. The resulting `AssignedExercise` carries the stored sets, reps, duration, ROM bounds, and catalog target joints into the exercise detail and session. Android creates the session when the patient starts the exercise. [Portal write](../../src/stores/exerciseStore.ts#L142) · [Android assignment](../../../STREAM/app/src/main/java/com/tech/stream/data/repository/PatientRepository.kt#L109) · [Android session start](../../../STREAM/app/src/main/java/com/tech/stream/viewmodel/ExerciseSessionViewModel.kt#L95)

## Options for approval

| Option | Implementation | Trade-off |
| --- | --- | --- |
| **A. Patient dropdown with a database uniqueness guard — recommended if the live check is clean** | Add only any missing Elbow Flexion and Wrist Bend catalog rows in a reviewed v2 migration. Add a native, token-styled dropdown in Patient Profile for the four supported motions. Append to the Android-visible active plan only when the signed-in therapist owns it. Use one database transaction for plan selection, validation, ordering, and insertion. When a new plan is needed, reuse the portal’s create-plan flow with the patient preselected and require explicit plan details. Enforce unique `(plan_id, exercise_id)` through a unique index. | Prevents duplicates even with concurrent requests. The guard also covers draft and completed plans, so it needs approval for that broader scope and a live check for historical pairs. Stop if any duplicate rows would need conversion or removal. |
| **B. Database enforcement limited to active plans** | Keep the same portal workflow and catalog. Enforce the active-only rule in PostgreSQL for both assignment writes and plan activation. Lock the affected parent plan so simultaneous writes cannot insert the same exercise. | Can preserve completed or draft plans with historical pairs. Adds write and status-transition logic that must be checked against both portal and Android writers. Existing duplicate pairs on an active plan still need a decision. |
| **C. Portal-only duplicate guard** | Check the selected active plan and block repeats in the UI and store. Use the new dropdown and catalog with the existing table-write permissions. | Fastest implementation, but direct writes and concurrent saves can still add a duplicate. This is an interim option. |

For A or B, load the exercise names from Supabase, disable assigned options with an explanation, and present a clear empty state when the patient has no editable active plan or no linked app account. Reuse the existing modal and native select styles. Validate whole positive sets and reps, with optional whole-degree ROM bounds from 0 to 180 and minimum no higher than maximum. Store blank ROM fields as NULL. Derive difficulty and duration from the catalog using the existing duration fallback. After a successful save, refresh the patient view and send the existing `plan_updated` notification without rolling back the saved assignment if notification fails. Keep `sessions` and `session_logs` outside the migration.

## Live read-only preflight

These queries are for `nthn-gh-STREAM-v2`. The catalog query returns every current row, and the remaining queries check the index, duplicate exercise names and plan pairs, and whether multiple active plans need special handling. No patient names or emails are needed.

```sql
SELECT id, name, category, target_joints
FROM public.exercises
ORDER BY lower(name), id;

SELECT idx.relname, i.indisunique, i.indisvalid, pg_get_indexdef(i.indexrelid) AS definition
FROM pg_index i
JOIN pg_class idx ON idx.oid = i.indexrelid
WHERE i.indrelid = 'public.exercises'::regclass
  AND idx.relname = 'exercises_name_lower_key';

SELECT lower(btrim(name)) AS normalized_name, count(*) AS rows
FROM public.exercises
GROUP BY lower(btrim(name))
HAVING count(*) > 1;

SELECT version
FROM supabase_migrations.schema_migrations
WHERE version LIKE '20261021%' OR version = '20261111104357'
ORDER BY version;

SELECT p.status, count(*) AS duplicated_plan_exercise_pairs
FROM (
  SELECT plan_id, exercise_id
  FROM public.plan_exercises
  GROUP BY plan_id, exercise_id
  HAVING count(*) > 1
) d
JOIN public.exercise_plans p ON p.id = d.plan_id
GROUP BY p.status;

SELECT count(*) AS patients_with_multiple_active_plans
FROM (
  SELECT patient_id
  FROM public.exercise_plans
  WHERE status = 'active'
  GROUP BY patient_id
  HAVING count(*) > 1
) multi_plan;
```

## Verification and STOP status

- **Construction-verified** for the current portal and Android read/write paths and the seven-row local seed. **[NOT RUN]** Live catalog, v2 plan duplicate counts, builds, tests, click-through, and device checks. The November live evidence is historical.
- An implementation must check same-patient ownership, blocked duplicate saves including concurrent requests, reassigned patients, missing or multiple active plans, null ROM, and transaction rollback when plan creation fails. Portal gates are build, lint, and Playwright. A real Android run should confirm the written sets, reps and ROM, the intended active plan, and a calibrated rep for each supported motion. Existing session history should remain readable.
- Task 2 wrote only this audit. It is stopped for the choice of duplicate enforcement and the live inventory check. No catalog, assignment, or session changes were made.

Waiting for your decision.
