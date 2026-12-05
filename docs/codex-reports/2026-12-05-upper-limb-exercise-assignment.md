# Task 2 — Upper-limb exercise catalog and patient assignment

**2026-12-05 · Applied to v2 and live-verified [LIVE], per Nathan and Claude.** Implemented locked Option A. Patient Profile offers a dropdown of supported upper-limb exercises and shows which active plan will receive the assignment. The local migration filename matches remote version `20261205015832`.

## Files changed

| File | Change |
| --- | --- |
| [20261205015832_upper_limb_plan_assignment.sql](../../supabase/supabase/migrations/20261205015832_upper_limb_plan_assignment.sql) | Remote version `20261205015832`. Inserts Elbow Flexion and Wrist Bend if absent. Adds a unique `(plan_id, exercise_id)` index across all statuses and `assign_plan_exercise`. Ends with four verification SELECTs. |
| [AssignPlanExerciseModal.vue](../../src/components/modals/AssignPlanExerciseModal.vue) | Shows the active-plan name and a native, token-styled exercise dropdown. Disables exercises already in the plan. Validates whole positive sets/reps and optional ROM bounds. Shows a wizard action when the active plan is unavailable to the therapist. |
| [PatientProfileView.vue](../../src/views/PatientProfileView.vue) | Opens the assignment dialog from Patient Profile and refreshes the patient’s plans after a save. Routes the fallback action to the existing wizard with `patientId`. |
| [AssignExerciseView.vue](../../src/views/AssignExerciseView.vue) | Preselects the patient from `?patientId=` after loading the therapist’s patient list. The wizard still asks the therapist to confirm the patient and configure the plan. |
| [exerciseStore.ts](../../src/stores/exerciseStore.ts) | Reads the newest active plan by creation time and loads the live `upper_body` catalog through one documented four-name allowlist. Calls the RPC and reuses the existing `plan_updated` notification path after the database save. |
| [database.types.ts](../../src/services/database.types.ts) | Adds only the new RPC arguments and return type, based on the reviewed migration SQL. |
| [mockBackend.ts](../../e2e/mockBackend.ts) | Models active-plan reads, the RPC, ownership checks, and duplicate rejection for portal tests. |
| [upper-limb-assignment.spec.ts](../../e2e/upper-limb-assignment.spec.ts) | Tests the four choices, disabled duplicates, newest-plan selection, numeric validation, concurrent duplicate rejection, notification failure, and the two wizard fallback states. |
| [2026-12-05-upper-limb-exercise-assignment.md](2026-12-05-upper-limb-exercise-assignment.md) | Records the Task 2 file list, verification gates, live migration version, and follow-ups. |

The RPC obtains the verified, active therapist profile from `current_therapist_id()`. It locks the patient's row and checks current ownership before locking the newest plan with status `active`, ordered by `created_at DESC` as on Android. It also requires the therapist to own that plan. The `SECURITY DEFINER` function pins an empty search path, revokes `PUBLIC` and `anon` execution, and grants `authenticated` execution. Optional ROM arguments default to NULL. The RPC inserts one assignment at `max(order) + 1` and returns the plan used. The dropdown leaves plan statuses untouched.

## Verification and deviations

| Gate | Result |
| --- | --- |
| Live preflight | **[LIVE] Claude’s read-only checks, reported by Nathan.** Seven catalog rows, unique and valid `exercises_name_lower_key`, zero duplicate names, zero duplicate plan/exercise pairs, 15 plans, 39 plan exercise rows, and one patient with two active plans. |
| Live migration | **[LIVE] Applied by Claude to v2, reported by Nathan.** Remote version `20261205015832`; four supported motions have the expected tags; both unique indexes are valid; zero duplicate plan/exercise pairs; `assign_plan_exercise` is `SECURITY DEFINER` with pinned `search_path`, executable by `authenticated` only among public API roles. |
| Built | **[TEST] Passed on the Task 2 staged checkout.** `npm run build` completed Vite’s production build and Vue TypeScript checking after Task 1’s template repair in `b0cf288`. |
| Construction-verified | Checked the matching portal/SQL allowlists, plan ordering and ownership guards, insert scope, and function grants by inspection. Tracked-file `git diff --check` and new-file whitespace checks passed. |
| Mocked click-through | **[MOCK] Passed.** All 31 Chromium tests passed, including the three new assignment cases. The offline harness served the production build and intercepted all Supabase requests because localhost access is restricted in this environment. |
| Live click-through | **[LIVE] Completed by Nathan after the v2 migration, reported by Nathan.** Detailed scenario results were not supplied for this report. |
| Scoped ESLint | **[TEST] Ran without `--fix`.** Eight existing errors remain in the three touched files, seven `no-explicit-any` errors and one unused `router` variable. The new component and tests had zero ESLint errors. |
| Live RPC and Android device | **[NOT RUN in this report]** No separate live RPC trace or Android device evidence was supplied. |

An unlinked patient with an editable active plan can receive the assignment, and the portal reports that it could not notify the patient. The wizard keeps its existing linked-account rule. The migration is applied to v2 at remote version `20261205015832`.

### Task 1 repair resolved

Partial staging in `79a6587` misplaced the Edit Stroke Type dialog and some script sections in the committed `PatientProfileView.vue`. Commit `b0cf288` repaired the dialog placement before this Task 2 commit. The working-tree file compiled and passed the browser tests recorded above.

## Detailed manual checks

Nathan reports completing live portal click-through. The following detailed cases remain a reference where separate outcomes or Android device evidence have not been recorded.

1. The four migration verification SELECTs were live-verified by Claude, as reported by Nathan: four correctly tagged motions, both unique indexes valid, no duplicate plan/exercise pairs, and execution for `authenticated` with `PUBLIC` and `anon` denied.
2. For a linked test patient with two active plans, compare “Adding to” in the portal with the plan displayed in Android. Assign a supported exercise with sets and reps and leave both ROM fields blank. Confirm it appears once in the portal and patient app, with the entered values, and that the patient receives the plan-update notification.
3. Reopen the dropdown and check that the assigned item is disabled. For a test patient with no active plan or a plan authored by the prior therapist, confirm the existing wizard opens with that patient selected.
4. On Android, confirm the patient sees the saved sets, reps, and any supplied ROM. Check a calibrated repetition for each supported motion. Elbow Extension uses the calibrated elbow counter for the extension cycle.

## Follow-ups outside Task 2

- `exerciseStore` still creates the parent plan and its exercise rows in separate requests. A failed child insert can leave an empty active plan.
- Android’s scorer can return its default 100 for a completed positive excursion when the therapist supplies no ROM target.
- The Android therapist writer still uses separate lookup and update/insert operations. The applied index protects the plan/exercise pair, but the Android writer’s handling of concurrent writes remains a follow-up.

## Vault notes

### D-009 — 2026-12-05 — Portal assignment follows Android’s newest active plan

- Decision: The patient-profile dropdown uses the live catalog for Elbow Flexion, Elbow Extension, Shoulder Flexion, and Wrist Bend. The verified, active therapist can append to the current plan when they own it. PostgreSQL enforces one row per plan/exercise pair across all statuses.
- Why: The patient and therapist should see the new exercise on the same plan. A database index prevents duplicate assignments from overlapping requests.
- Rejected: A portal-only duplicate check leaves other writers and simultaneous requests free to insert the same pair. Creating a plan automatically on every assignment can hide the previously active plan from the patient.
- Status: locked. Migration `20261205015832_upper_limb_plan_assignment` applied to v2 and live-verified 2026-12-05.

### L-010 — Selecting an editable plan can hide the plan Android displays

- Symptom: Filtering active plans by therapist author before selecting the newest can pick an older plan after a patient changes therapists.
- Root cause: Android selects the newest created row marked `active` for the patient, independent of author.
- Fix: Resolve the same active plan first, then verify current patient and plan ownership before saving. Route to the existing wizard when the plan cannot be edited.
- Rule: Match the patient app’s plan-selection rule before checking therapist write access.
