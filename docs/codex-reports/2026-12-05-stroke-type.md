# Task 1 — Stroke type on the therapist portal

**2026-12-05 · Task 1 approved.** Implemented locked Option B. Therapists select one of six stroke types on Add Patient. Other requires a non-blank detail. Patient Snapshot shows the saved label, `Other: <text>`, the old text with “Recorded at registration,” or “Not recorded.” The verified, active therapist assigned to a patient can edit their classification from Patient Snapshot.

## Files changed

| File | Change |
| --- | --- |
| [StrokeTypeFields.vue](../../src/components/shared/StrokeTypeFields.vue) | Shares the exact six labels and codes across both forms. Uses the portal’s native select styling, labelled controls, inline errors, and focus on the invalid field. |
| [AddPatientModal.vue](../../src/components/modals/AddPatientModal.vue) | Requires a selection. Writes `stroke_type_code` and nullable `stroke_type_other` with the existing patient insert and invite-code flow. The portal insert omits legacy `stroke_type`. |
| [PatientProfileView.vue](../../src/views/PatientProfileView.vue) | Shows the classification and legacy fallback in Patient Snapshot. Opens a shared `AppModal`, preloads recorded values, and preserves input when Save fails. |
| [patientStore.ts](../../src/stores/patientStore.ts) | Calls `update_patient_stroke_type` and refreshes the matching profile and patient-list entries when the server confirms the save. |
| [database.types.ts](../../src/services/database.types.ts) | Adds the two nullable patient columns and the RPC signature. The optional Other argument reflects the SQL default. |
| [20261205011836_patient_stroke_type_code.sql](../../supabase/supabase/migrations/20261205011836_patient_stroke_type_code.sql) | Matches the applied v2 migration version `20261205011836`. Adds the nullable columns, checks, restrictive INSERT policy, and scoped edit RPC. The RPC trims Other detail, converts empty results to NULL for the constraint to reject, and clears the detail for every other code. |
| [mockBackend.ts](../../e2e/mockBackend.ts) | Persists the classification on mock insert and RPC, and simulates the ownership and therapist-eligibility checks. |
| [admin-module.spec.ts](../../e2e/admin-module.spec.ts) | Updates the existing Add Patient test to select a type and verify the request omits the legacy field and protected stats. |
| [patient-stroke-type.spec.ts](../../e2e/patient-stroke-type.spec.ts) | Tests Add Patient from Dashboard and the edit dialog. Covers all six labels, missing or whitespace-only inputs, saved Other detail, legacy fallback, retry after failure, and clearing Other when changing the type. |

The RPC derives the therapist profile from `current_therapist_id()` and filters the update by both patient ID and assigned therapist ID. It writes the two classification fields and `updated_at`. It pins the search path, revokes default `PUBLIC` and `anon` execution, and grants execution to `authenticated`. Existing records retain the legacy text, and Android registration can continue using it. The migration has no data rewrite. Android, seeds, session tables, and account provisioning were outside this change.

## Verification and deviations

| Gate | Result |
| --- | --- |
| Built | **[TEST] Passed.** `npm run build` completed Vite’s production build and the Vue TypeScript check. |
| Construction-verified | **[TEST] Passed.** The six UI codes match the SQL check. Reviewed the write path, two-column constraint, and targeted TypeScript changes. `git diff --check` passed for tracked files in scope, and whitespace checks passed for the new source, SQL, and test. |
| Click-through-verified | **[LIVE]** Nathan completed the portal click-through. **[MOCK]** All 26 existing Chromium cases passed in the offline full-suite run, and both stroke-type cases passed on the focused rerun. |
| Scoped ESLint | **[TEST] Ran without `--fix`.** Nine pre-existing `no-explicit-any` errors remain, seven in `patientStore.ts` and two in `PatientProfileView.vue`. The pre-change baseline had ten, including the Add Patient error removed while updating its save handler. |
| Standard E2E command | `npm run test:e2e` was attempted and stopped at web-server startup. The execution environment denied localhost connections, so the offline Chromium run supplied the browser evidence. |
| Database verification | **[LIVE] Passed.** Claude applied v2 migration `20261205011836`. All five verification SELECTs passed on v2, as reported by Nathan. |
| Android device | **[NOT RUN]** Android device checks. |

The database declarations were updated directly from the reviewed SQL. A schema regeneration against v2 remains unverified. Task 1 passed review, and Nathan authorized its commit and the next audit. No scope change, data rewrite, or session-table change triggered a STOP condition.

Local commit `79a6587` contains the nine implementation files in the table. The staged patient-profile changes were limited to the stroke-type edits. The post-commit hook could not start in this environment. The approved vault entries below are pending because the vault path denied writes.

## Nathan’s manual checks

Nathan reported completion of the live portal click-through. The checklist below records the manual test scenarios.

1. Confirm the five v2 verification SELECTs. Nathan reported all five passed after Claude applied the migration.
2. As the assigned verified, active therapist, add a disposable patient. Check that an empty selection and empty Other detail both show validation. Save a valid Other detail, reload the record, edit to a named category, and reload again. The named label should persist and the Other detail should clear.
3. Open a record with legacy text and a record with neither classification nor legacy text. Confirm the respective “Recorded at registration” and “Not recorded” states. Verify the edit dialog works by keyboard, restores focus on close, and fits in light and dark mode on a narrow window.
4. Confirm the v2 write boundary with existing test accounts. A second therapist and a pending or deactivated therapist should have no edit access. The patient account should retain Android registration and self-settings behavior, including the invite claim using the correct email and code.

## Vault notes

### D-008 — 2026-12-05 — Stroke type stored as `stroke_type_code`; legacy `stroke_type` kept for Android registration

- Decision: Store therapist classification in nullable `patients.stroke_type_code` and require nullable `stroke_type_other` to contain a non-blank detail only for `other`. Preserve `patients.stroke_type` for the Android registration and legacy display paths.
- Why: The portal needs six consistent choices and controlled therapist editing. Android registration still submits optional free text, and existing values may not identify a specific hemorrhagic subtype.
- Rejected: Constraining `stroke_type` directly would require a coordinated Android rollout and review of existing data. An Add-only dropdown would leave older records without a therapist edit path.
- Status: locked.

### L-009 — Supabase column insert grants are shared by patient and therapist accounts

- Symptom: The two patient-creation flows use the same `authenticated` database role.
- Root cause: A column INSERT grant alone applies to both branches of `patients_insert`.
- Fix: The new restrictive INSERT policy allows classified rows through the verified, active therapist branch. It preserves the existing independent patient insert path with a null classification.
- Rule: Pair shared column grants with row policies when application roles have different write permissions.
