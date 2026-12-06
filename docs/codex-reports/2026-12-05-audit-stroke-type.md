# Task 1 audit — Stroke type on the therapist portal

**2026-12-05 · STOP — waiting for a decision.** The portal accepts optional free text on Add Patient and has no Edit Patient form. In the local v2 baseline, a therapist can create and read their own patient records. Direct updates are limited to the patient's own account. Android patient registration also writes free text to the same column. Adding a strict constraint immediately could interrupt registration, invite claims, patient settings, reassignment, and session completion.

## Findings

| Severity | Finding | Evidence |
| --- | --- | --- |
| High | **No therapist edit surface or authorized write path.** The patient profile renders `stroke_type` as-is, with `N/A` for empty values. A normal therapist `UPDATE` cannot edit the row under the v2 patient self-update policy. Giving therapists a general row UPDATE policy would also let them modify the other columns already granted to `authenticated`, including name, age, condition, and patient settings. | [`PatientProfileView.vue:61–81, 590–661`](../../src/views/PatientProfileView.vue#L61), [`patientStore.ts:72–94, 242–261`](../../src/stores/patientStore.ts#L72), [`v2 security SQL:46–57, 98–117`](../../supabase/supabase/migrations/20261111104449_baseline_security.sql#L46) |
| High | **A strict CHECK or enum would affect existing data and another writer.** The v2 baseline defines `stroke_type` as nullable `text` and contains no `stroke_type_other`. Android sends optional free text, such as the examples “Ischaemic” and “Haemorrhagic,” when an invite claim does not link a record. Demo seeds include `ischemic` and the unspecific `hemorrhagic`. A hemorrhagic subtype cannot be inferred from that value. The current v2 row counts and allowed values are unverified. | [`v2 schema SQL:46–77`](../../supabase/supabase/migrations/20261111104357_baseline_schema.sql#L46), [`RegisterScreen.kt:520–528`](../../../STREAM/app/src/main/java/com/tech/stream/ui/screens/auth/RegisterScreen.kt#L520), [`AuthRepository.kt:126–156`](../../../STREAM/app/src/main/java/com/tech/stream/data/supabase/AuthRepository.kt#L126), [`seed_demo.sql:59–81, 147–152`](../../supabase/seed_demo.sql#L59), [`v2 evidence:148–156`](../../stream-v2/EVIDENCE.md#L148) |
| High | **Existing free text can affect updates to other columns.** `CHECK … NOT VALID` skips the initial scan but still checks newly inserted or updated rows. A legacy row that fails the new check could reject invite claims, patient settings, admin reassignment, or the patient-stat update that runs from session triggers. | [`v2 logic SQL:62–85, 182–189, 280–315`](../../supabase/supabase/migrations/20261111104421_baseline_logic.sql#L62), [`PatientRepository.kt:212–225`](../../../STREAM/app/src/main/java/com/tech/stream/data/repository/PatientRepository.kt#L212), [`v2 admin SQL:186–216`](../../supabase/supabase/migrations/20261111104516_admin_module.sql#L186), [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html) |
| Medium | **Current Add Patient validation and tests expect stroke type to be optional.** The shared modal trims the text and sends `null` when blank. The current Playwright Add Patient case submits with no stroke type. The mock returns the submitted fields on POST but discards them on later reads, so it cannot yet prove a round trip. | [`AddPatientModal.vue:149–157, 343–384, 408–448`](../../src/components/modals/AddPatientModal.vue#L149), [`admin-module.spec.ts:296–308`](../../e2e/admin-module.spec.ts#L296), [`mockBackend.ts:107–109, 153–167, 216–259`](../../e2e/mockBackend.ts#L107) |
| Low | **Use the actual portal type file and v2 schema baseline.** The Supabase client uses `src/services/database.types.ts`. `src/types/database.ts` is an identical untracked copy with no imports found. The four November v2 baseline files are in the untracked `supabase/supabase/migrations/` directory. The older migration directory and schema snapshot predate that baseline. Confirm the destination for the new migration as part of implementation scope. | [`supabase.ts:3–13`](../../src/services/supabase.ts#L3), [`database.types.ts:267–354`](../../src/services/database.types.ts#L267), [`v2 evidence:14–31`](../../stream-v2/EVIDENCE.md#L14) |

## Data path

- **Portal creation.** Dashboard and Patients both open `AddPatientModal.vue`. `handleSubmit()` validates the form, gets the signed-in therapist’s profile ID from `authStore`, generates a claim code, and inserts a `patients` row with `user_id` null. On success it returns the invite code to the therapist and emits `patientAdded`. v2’s insert policy uses `current_therapist_id()`, which derives the caller’s profile from `auth.uid()` and checks `verification_status = 'verified'` and `is_active`. [Dashboard](../../src/views/DashboardView.vue#L4) · [Patients](../../src/views/PatientsView.vue#L4) · [v2 helper](../../supabase/supabase/migrations/20261111104421_baseline_logic.sql#L16)
- **Portal read.** `/patients/:id` loads `PatientProfileView.vue`. `fetchPatientById()` selects by patient ID into `selectedPatient`; RLS restricts the therapist to their own rows. Patient Snapshot binds straight to `patient.stroke_type`. Older text currently displays verbatim. [Router](../../src/router/index.ts#L41) · [Store](../../src/stores/patientStore.ts#L72)
- **Android registration.** `RegisterScreen.kt` passes the text to `AuthViewModel.savePatientFields()`, which converts blank input to `null`. `AuthRepository.createUserProfile()` tries `claim_patient_record` with the invite code and email. A successful claim only links the existing row and preserves its clinical fields. If the RPC returns no match or the code is omitted, the app upserts its own independent row by `user_id` and sends `stroke_type`. Android also reads this field as a string. [View model](../../../STREAM/app/src/main/java/com/tech/stream/viewmodel/AuthViewModel.kt#L71) · [Auth repository](../../../STREAM/app/src/main/java/com/tech/stream/data/supabase/AuthRepository.kt#L126) · [Patient model](../../../STREAM/app/src/main/java/com/tech/stream/data/model/PatientProfile.kt#L8)

## Options for approval

| Option | Scope and effort | Trade-off |
| --- | --- | --- |
| **A. Coordinate the rollout and constrain `patients.stroke_type` — recommended** | Higher. Keep `stroke_type` as text with a six-value CHECK and add nullable `stroke_type_other`. Inventory existing values and current access rules first. Coordinate the portal with the Android **patient** registration writer and old app versions. Enable strict enforcement only once all writers and retained rows are compatible. | Meets the requested schema. If existing rows need conversion, or if demo seed scripts need changes, stop for explicit scope and data approval. For older text, request clinician confirmation before choosing a subtype. Preserve database NULL for unrecorded history unless the approved rollout replaces it explicitly. |
| **B. Add a separate constrained portal field** | Medium. Add nullable `stroke_type_code` and `stroke_type_other`; apply the CHECK to that pair and keep `stroke_type` as legacy free text. Use the new classification on the portal record when present and fall back to the old text otherwise. | Ships Add/Edit without changing the Android writer or rewriting old rows. Requires approval for a third column, and the existing `stroke_type` would remain unconstrained. |
| **C. Add-only interim dropdown** | Lower. Replace the portal Add Patient field with the five named non-Other choices and require a selection in the form. Save to the existing text column. | Delivers only part of Task 1. The Other option, Edit Patient, and database enforcement would wait for a follow-up. |

### Proposed portal behavior for A or B

| Dropdown label | Proposed stored value |
| --- | --- |
| Ischemic stroke | `ischemic` |
| Hemorrhagic stroke – intracerebral | `hemorrhagic_intracerebral` |
| Hemorrhagic stroke – subarachnoid | `hemorrhagic_subarachnoid` |
| Transient ischemic attack (TIA) | `tia` |
| Unknown / not yet determined | `unknown` |
| Other (specify) | `other` |

- Reuse one native `.sl-select` stroke type field in Add Patient and an **Edit stroke type** dialog in Patient Snapshot using the shared `AppModal`. Require a selection on both forms and use inline errors linked to their inputs. For Other, reveal a required text field, reject whitespace-only values, and display `Other: <text>` in the record. Save `stroke_type_other = NULL` for every other choice. Use existing design tokens and verify keyboard focus, dark mode, long labels, and a narrow viewport. Keep the existing number-safe `String(form.age).trim()` handling.
- Prefill a saved canonical choice when editing. Show unrecorded or legacy text as existing information until the therapist explicitly picks one of the six choices. Keep the raw legacy text distinct from a recorded `unknown` and preserve it on Cancel.
- Create a narrowly scoped edit RPC. Derive the verified and active therapist from `auth.uid()` through `current_therapist_id()` and match both patient ID and therapist profile ID in the same UPDATE. Validate and modify only the stroke-type fields and `updated_at`. Deny an unmatched row. If using `SECURITY DEFINER`, pin a safe search path, qualify object names, and revoke default `PUBLIC` and `anon` execution before granting `authenticated` execution in the same transaction. Preserve the existing self-update restrictions and invite code plus email claim. Review the shared `authenticated` insert grant with the two existing INSERT policy branches when adding write access to a new column. [PostgreSQL CREATE FUNCTION](https://www.postgresql.org/docs/current/sql-createfunction.html)

## Next step after approval

1. For **A**, confirm that Task 1 may include Android patient registration compatibility and whether long-lived app versions must keep their existing free-text payload. Get current v2 columns, constraints, policies and aggregate counts using read-only queries. If there are existing incompatible values, present the mapping and row counts for approval before preparing any migration that rewrites them. For **B**, approve the extra column. The proposed edit scope for A or B is stroke type and its Other detail only.
2. Proposed portal file scope for A or B is `src/components/modals/AddPatientModal.vue`, a shared stroke-type form field, `src/views/PatientProfileView.vue`, `src/stores/patientStore.ts`, `src/services/database.types.ts`, the Add Patient case in `e2e/admin-module.spec.ts`, `e2e/mockBackend.ts`, and a focused patient stroke-type test. Add a new v2 migration file with verification SELECTs at the bottom for columns, constraint validation, policies, and exact RPC execution grants. Android patient registration and seed changes need explicit scope if the selected rollout requires them.

### Optional v2 preflight for option A

Run the aggregate in the v2 SQL Editor only after independently confirming the target project. It returns counts and keeps raw patient text out of the audit.

```sql
SELECT
  count(*) AS total_patients,
  count(*) FILTER (WHERE stroke_type IS NULL) AS unrecorded,
  count(*) FILTER (WHERE stroke_type ~ '^[[:space:]]*$') AS blank_text,
  count(*) FILTER (WHERE lower(btrim(stroke_type)) IN ('hemorrhagic', 'haemorrhagic')) AS hemorrhagic_unspecified,
  count(*) FILTER (WHERE stroke_type IN ('ischemic', 'hemorrhagic_intracerebral',
    'hemorrhagic_subarachnoid', 'tia', 'unknown')) AS exact_candidate_codes,
  count(*) FILTER (WHERE stroke_type = 'other') AS other_code_needs_detail_review,
  count(*) FILTER (WHERE stroke_type IS NOT NULL
    AND stroke_type !~ '^[[:space:]]*$'
    AND lower(btrim(stroke_type)) NOT IN ('hemorrhagic', 'haemorrhagic')
    AND stroke_type NOT IN ('ischemic', 'hemorrhagic_intracerebral',
      'hemorrhagic_subarachnoid', 'tia', 'unknown', 'other')) AS other_legacy_text
FROM public.patients;
```

## Verification and STOP status

- **Construction-verified** for the current worktree’s Task 1 data paths. Existing local work in the portal and Android was used as the audit baseline. No implementation, vault changes, or commit.
- **[NOT RUN]** `[DB]` v2 inspection, local SQL execution, portal build/lint/Playwright, click-through, and Android device checks. The cited v2 evidence is historical. The audit changed only this report. Task 2 starts after the Task 1 implementation and reporting gates and the user's “next.”
- **[TEST] after implementation:** Build, lint, and test with `npm run build`, `npm run lint`, and `npm run test:e2e`. `npm run lint` uses both `--fix` and caching, so run it on an isolated copy of the approved changes to avoid rewriting unrelated work. In a local v2 database, verify positive and negative authorization for the edit, including another therapist’s patient, pending and deactivated therapists, unauthenticated callers, and patients. Confirm constraints handle NULL and whitespace explicitly, and exercise claim, settings, reassignment, and session completion for legacy fixtures.
- **[MOCK] after implementation:** Confirm the Add Patient and Edit stroke type forms reject missing values and whitespace-only Other details; persist a valid value to the record after reload; clear Other detail when switching types; keep entered values after a rejected save. Keep the existing Add Patient claim-code and protected-column assertions.
- **Manual test after review and your migration apply:** Use a disposable patient. Add with Other, reload the record, edit to a named category, and verify the detail clears. Check keyboard operation and error focus. On Android check both a valid invite claim and independent patient registration, plus a settings update and a completed session. If Android code changes, run `./gradlew.bat --offline clean assembleDebug` and unit tests, then check the affected screen on a phone with TalkBack and large text. Update Roborazzi snapshots for changed screens only.

Waiting for your decision.
