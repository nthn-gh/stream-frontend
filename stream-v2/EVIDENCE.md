# STREAM security and admin-module evidence

Project under test: `nthn-gh-STREAM-v2` (ref `bxunyqjcjpfarjcywmlx`, Singapore).
Baseline compared against: `nthn-gh-STREAM` (ref `enatklmakcnxqnlhujxi`), audited 2026-11-11.
All times are UTC. Last database and log check for this file: 2026-11-17.

How to read the labels:
- **[DB]** observed in the live v2 database by a read-only query.
- **[TEST]** passed in `supabase/tests/admin_module_test.sql` (rolled-back simulated roles).
- **[LIVE]** passed in `e2e-live/live.spec.ts`, which drives the real portal against the real v2 project (no mock).
- **[MOCK]** passed only in the Playwright suite, which answers every Supabase call from an in-memory mock. It shows portal behaviour, NOT real RLS.
- **[NOT RUN]** no evidence yet.

## 1. Before: findings on the old database

Source: `admin-module-audit-2026-11-11.md` (read-only scan plus simulated roles, always rolled back).
Older notes: `AUDIT_REPORT.md`, `RLS_PREP_FINDINGS.md`.
Catalog snapshot of the old database (policies, grants, functions): `evidence/old-project-snapshot-2026-11-15.md`.

## 2. Before and after, per finding

| ID | Sev | Finding on the old database | v2 status | Evidence |
|---|---|---|---|---|
| A-01 | P1 | Deactivation only checked in the browser; a deactivated therapist could still read patients and reactivate themselves | Fixed in design: access requires `verified` AND `is_active` in RLS; `is_active` and `verification_*` are not client-writable | [TEST] T09, T10; [LIVE] test D ("Deactivate with an audit reason and verify restricted access") passed on 2026-11-16 |
| A-02 | P1 | Any sign-up could promote itself to therapist and read unassigned patients | Fixed: therapists are created only by `admin_provision_therapist`; users cannot change role or create a profile; unassigned patients are admin-only | [TEST] T01, T03, T04 |
| A-03 | P1 | H-20: a patient could set their own `therapist_id`, `claim_code`, stats, on UPDATE and INSERT | Fixed: those columns are not client-writable | [TEST] T06 |
| A-04 | P1 | H-21: messages to anyone; a receiver could rewrite content and sender | Fixed: only a patient and their assigned verified therapist; only `read_at` is updatable | [TEST] T07 |
| A-05 | P2 | Admin tiles always showed 0 | `admin_overview()` returns aggregates through a SECURITY DEFINER function | [TEST] T12; [MOCK] tiles; [LIVE] test A; API log: `admin_overview` 200 |
| A-06 | P1 | No migration history | Four migrations recorded, versions 20261111104357 to 20261111104516 | [DB]; CLI `migration list --remote` matched local and remote |
| A-07 | P2 | Removing a therapist exposed their patients to every therapist | Patients stay unassigned and are invisible to therapists; reassign through `admin_assign_patient` | [TEST] T04, T11; [LIVE] test B (assign) passed. Delete-with-history behaviour not exercised |
| A-08 | P2 | Admin edited `public.users.email` only | Edit dialog removed. Replacement `admin_update_therapist_profile` (name, clinic, licence; audited as `therapist.update`) is written and passes 9 local checks (T15) but is NOT applied to v2 yet | [TEST] local only |
| A-09 | P2 | Three-step client-side therapist creation; admin chose the password | Edge Function `invite-therapist`; random one-time password; rolls back the auth user on failure | [DB] audit rows for two therapists; 11-case fake-server run |
| A-10 | P2 | No audit log | Append-only `admin_audit_log`, even the owner cannot edit or delete rows | [TEST] T13; [DB] rows in section 3; [LIVE] test G (newest-first order) |
| A-11 | P2 | Admin UI: native `confirm()`, no toasts, inaccessible tables | Rebuilt in the portal repo (see `docs/admin-module-audit-2026-11-12.md`) | [MOCK] 24 of 25 steps; step 24 marked fixme; [LIVE] A to H passed |
| A-12 | P2 | SECURITY DEFINER functions callable by anon | Internal functions ungranted; anon cannot call any function | [TEST] T14; advisors: only 13 WARN, all for functions meant to be callable by signed-in users |
| A-13 | P2 | 56 duplicate policies, 46 initplan, 15 unindexed FKs | 39 policies, one per command; `(select auth.uid())`; every FK indexed | [DB] 39 policies; performance advisor: only "unused index" INFO on an empty database |
| A-14 | P3 | anon and authenticated held ALL privileges incl. TRUNCATE | anon has 0 table grants; authenticated has only listed column and table grants | [DB] `anon_table_grants = 0`; RLS on for every table, none off |
| A-15 | P3 | Two backup tables | Not carried over | [DB] no such tables |
| A-16 | P3 | Leaked-password protection off | Still off on v2 (advisor, 2026-11-15). Dashboard setting; may need a paid plan | [DB] advisor WARN `auth_leaked_password_protection` |
| A-17 | P3 | No storage buckets | Unchanged | n/a |
| A-18 | P3 | `/register` reachable by anyone | Self-registration removed in the portal; the database also blocks non-patient self-insert | [MOCK]; [TEST] T03; [LIVE] test H (therapist has no admin link, direct navigation redirects) |

## 3. Live run on the real project

### 3.1 Audit log (all rows, oldest first)

| Time | Action | Detail |
|---|---|---|
| 11-12 09:05:57 | `admin.bootstrap` | admin@example.com |
| 11-12 09:33:06 | `therapist.provision` | Dr. Demo Therapist, verified now |
| 11-15 07:53:16 | `therapist.provision` | Test Therapist, pending |
| 11-15 07:53:50 | `therapist.verification` | pending to verified |
| 11-15 07:56:03 | `therapist.deactivate` | Test Therapist, reason null (reason field left empty in that manual run) |
| 11-16 03:34:38 | `patient.assign` | Test Patient reassigned from Test Therapist to Dr. Demo Therapist |
| 11-16 03:34:49 | `therapist.deactivate` | reason "Playwright live test" |
| 11-16 03:34:56 | `therapist.activate` | reactivated |

Every row carries the real admin's identity, written by the `admin_*` functions.

### 3.2 State on 2026-11-17 (after the rerun of test F)

- 4 users: 1 admin, 2 therapists, 1 patient account. 4 auth users, 0 orphans (checked 2026-11-16).
- Therapists: Dr. Demo Therapist (verified, active, 1 patient); Test Therapist (verified, **inactive**, 0 patients).
- 1 patient: Test Patient, linked to an app account, assigned to Dr. Demo Therapist.
- 1 exercise plan "Live test plan" (created 2026-11-17 01:02:33) by Dr. Demo Therapist for Test Patient, 3 plan exercises (Elbow Extension, Knee Extension, Shoulder Flexion). The plan from 2026-11-16 was deleted first (by SQL, at the user's request) so the rerun started clean.
- 1 notification: type `plan_updated`, "New exercise plan assigned", recipient test.patient@example.com, unread.
- 0 sessions, 0 messages, 7 exercises.

### 3.3 Automated live test (`e2e-live/live.spec.ts`, portal on localhost:5173 calling v2)

| Test | Result |
|---|---|
| A. Admin overview and users load | passed |
| B. Assign Test Patient to the demo therapist | passed (`patient.assign` row) |
| C. The demo therapist sees the patient after reload | passed |
| D. Deactivate with an audit reason and verify restricted access | passed (reason stored) |
| E. Reactivate and verify the patient list returns | passed (`therapist.activate` row) |
| F. Create the exercise plan once and confirm it after reload | passed on the second attempt; rerun on 2026-11-17 after the portal fix also passed, now failing on any HTTP status of 400 or higher during plan creation (see 3.5) |
| G. Audit log shows the three actions in newest-first order | passed |
| H. The therapist has no admin link and direct navigation redirects | passed |

Run history, stated honestly: A to E passed on the first run. F failed first because Test Patient had no linked app account, and the portal correctly refuses to save a plan for an unlinked patient. After linking the patient (3.4), F passed. G failed once because it depended on pages opened by earlier tests, so G and H were rewritten to be self-contained (commit `5d2e885`) and then passed. The live scenario was not rerun as a whole: A to E ran once, F three times (once failing before any write, once passing with two failed follow-up calls that only the logs revealed, once after the portal fix), G and H after their fix.

### 3.4 Test data set-up that did NOT go through the product

Be explicit about this in the paper:
- The Test Patient app account (`test.patient@example.com`) was created by a direct insert into `auth.users` and `auth.identities` through the database connector, not through the sign-up flow. The `handle_new_user` trigger then created the `users` row as role patient.
- It was linked by calling the real `claim_patient_record(email, claim_code)` function with a simulated patient JWT in a single transaction. The link itself therefore exercised the real function, but the account creation did not exercise sign-up.
- The Dr. Demo Therapist password was reset directly in `auth.users` on 2026-11-16 because the one-time password from 2026-11-12 was not saved. Password changes made this way are not in `admin_audit_log`.

### 3.5 API log check (2026-11-16, 03:30 to 04:30 UTC)

Source: Supabase edge logs for `bxunyqjcjpfarjcywmlx`.

Succeeded:
- `admin_overview`, `admin_message_stats`, `admin_list_users`, `admin_list_patients`: 200.
- `admin_assign_patient` 204, `admin_set_therapist_active` 204 (twice: deactivate, reactivate).
- Therapist reads (`patients`, `sessions`, `session_notes`, `exercise_plans`, `exercises`, `alerts`): 200.
- `POST /exercise_plans` 201 and `POST /plan_exercises` 201 (plan creation, 03:48:31).
- `GET /admin_audit_log` 200 (admin audit view).

Failed:

| Time | Call | Status | Cause |
|---|---|---|---|
| 03:30:41 | `POST /auth/v1/token` (6 calls) | 400 | Most likely wrong-password sign-in attempts for the demo therapist before its password was reset (inferred from timing; the request bodies are not logged) |
| 03:48:31 | `POST /rest/v1/sessions` | 400 | Portal sends columns `date`, `sets_completed`, `accuracy_percent`, `duration_minutes`. These were dropped from `sessions` on 2026-09-15 (the migration `20260915_drop_sessions_legacy_columns.sql` on the old project), and v2 matches that live schema, so the insert cannot succeed. Not a v2 defect |
| 03:48:32 | `POST /rest/v1/notifications` | 403 | Postgres: "permission denied for table notifications". The v2 grant allows therapists to insert only `user_id, title, body, type` (policy `notifications_insert_therapist` limits the recipient to the therapist's linked patients). The portal most likely sends an additional column. Request body is not logged, so the extra column is not yet confirmed |

Effect: the plan and its exercises save correctly, but the portal's follow-up "placeholder session" and the "plan updated" notification to the patient both fail, and the test did not notice because it only checks that the plan exists after reload. This is a portal defect found by the log check, not a security failure: RLS and grants refused exactly what they should refuse.

#### Rerun after the portal fix (2026-11-17, 01:00 to 01:30 UTC; portal commits `f34899e` and `93a8c81`)

The portal no longer inserts into `sessions` and sends only `user_id, title, body, type` ("plan_updated") to `notifications`. Edge logs for the rerun of test F (non-OPTIONS requests):
- `POST /auth/v1/token` 200, reads of `users`, `therapist_profiles`, `patients`, `exercise_plans`, `session_notes`, `sessions`, `alerts`, `messages`, `exercises`: all 200.
- `POST /exercise_plans` 201 (01:02:33), `POST /plan_exercises` 201, `POST /notifications` 201 (01:02:34).
- No `POST /sessions`. No 4xx or 5xx responses in the window.
- Database: the plan has 3 exercises and the `plan_updated` notification exists for Test Patient (see 3.2). Both failures in the table above are resolved without any change to the database grants.

Not exercised yet: messages and session notes with real rows; the deactivated therapist's own direct API reads (covered by T09/T10 in the database tests and test D in the portal).

### 3.6 Android app against v2 (2026-11-17, 01:35 to 01:37 UTC, manual run on a phone)

The Android app was repointed to v2 and the Test Patient account (`test.patient@example.com`) signed in and completed one exercise. This is a manual check, not an automated test.

Edge logs (non-OPTIONS requests), all with success statuses and no 4xx or 5xx:
- `POST /auth/v1/token` 200 (sign-in); reads of `users`, `patients`, `exercise_plans`, `progress_metrics`, `sessions`, `plan_exercises`, `exercises` 200; `rpc/get_my_therapist` 200.
- `POST /sessions` 201 (session start, 01:35:24), `PATCH /sessions` 200 (completion), `POST /session_logs` 201, `GET /session_logs` 200.

Database after the run:
- 1 session: Elbow Extension, status `completed`, linked to the plan, `duration_seconds` 46, started 01:35:24, completed 01:36:30.
- 1 session log: 10 reps, accuracy 100.0, range of motion 143.46, note "Move your full arm into frame".
- `patients` stats for Test Patient updated by the database triggers: `total_sessions` 1, `avg_accuracy` 100.00, `current_streak` 1, `last_session` 2026-11-17, `adherence_rate` 50. On the old project these triggers had never fired for a real completion; on v2 they did.

Observations, not yet explained:
- `sessions.reps_completed` is 0 while `session_logs.reps_completed` is 10. The portal reads reps from the log, so nothing breaks today, but the two disagree.
- `adherence_rate` 50 after one session comes from the old formula (sessions divided by days since enrolment). It has no real denominator, as noted in `patient-stats-plan.md`; do not present it as clinical adherence.
- The log has accuracy 100 together with a corrective note ("Move your full arm into frame"). Whether 100 is a real score is not established.
- The first window (01:35 to 01:37) showed no `GET /notifications` from the app. A later check (below) shows the app does read notifications.

Follow-up checks, 01:39 to 01:42 UTC, manual:
- **Notification in the app:** `GET /notifications` 200 at 01:41:09; the user confirmed the "New exercise plan assigned" notification displays on the phone. The row is still `read = false`.
- **Therapist view of the session:** the user confirmed the completed session (Nov 17, 2026, Elbow Extension, range of motion 143.5 deg, score 100%) shows in the therapist's patient profile in the portal.
- **Messages:** one row, sent by test.patient@example.com to demo.therapist@example.com at 01:41:53 (`POST /messages` 201), then marked read by the therapist (`PATCH /messages` 204 at 01:41:57). Only the patient to therapist direction is evidenced; therapist to patient has no row yet.
- `read_at` (01:41:47) is earlier than the message's `created_at` (01:41:53) because the client sets `read_at` from its own clock, which here runs about 10 seconds behind the server. Minor; setting it from the server clock would avoid out-of-order timestamps.
- One `POST /auth/v1/token` returned 400 at 01:39:45: a single failed sign-in (cause not recorded; request bodies are not logged).

### 3.7 Demo data loaded on v2 (2026-11-17)

`supabase/seed_demo.sql` was run on v2 to give the portal and the Android app something to preview (guide: `docs/DEMO_DATA.md`). **The state in 3.2 describes the database before this step; after it, v2 also holds the rows below.** Take screenshots and counts for the paper from a database state you name explicitly, or run `supabase/remove_demo.sql` first.

- 10 fictional patients (`demo.patient01` to `demo.patient10@example.com`) assigned to Dr. Demo Therapist, 3 with app logins and 7 not yet signed up; 12 plans, 34 plan exercises, 62 completed sessions with 62 logs, 7 alerts (5 inserted, 2 raised by the database trigger), 6 clinician notes, 13 messages, 8 notifications, 9 progress checkpoints.
- Everything is inserted directly as the database owner, so none of it is in `admin_audit_log` (still 8 rows) and it bypasses row-level security while it runs. The three demo logins were created by direct insert into `auth.users` and `auth.identities`, like the Test Patient account (3.4).
- Patient statistics (totals, accuracy, streak, last session, adherence) were computed by the database triggers and match the real session data.
- Tested locally before it touched v2: first run gives the counts above, a second run changes nothing, a failure partway through leaves zero rows (all-or-nothing), no null status or accuracy and nothing dated in the future, access checked with simulated roles (the therapist sees all 11 patients; each demo patient sees only their own data; Test Patient and an anonymous visitor see none of it), removal leaves only the therapist and Test Patient, and reseeding after removal works.
- On v2 after the run: the same counts as the local run, 0 orphan auth users, Test Patient with its plan and session untouched.
- Not yet checked: signing in as a demo patient in the Android app.

## 4. Test runs

| Run | Result |
|---|---|
| Local Postgres 16, Supabase stub, 70 checks (re-run 2026-11-15 on a clean rebuild) | All passed; see `evidence/local-test-run-2026-11-15.md` |
| Local mutation test, re-run 2026-11-15: five deliberate regressions (patient can update `therapist_id`, `is_active` ignored, message content updatable, unassigned patients visible, anon table access) | Each made the suite fail, at T06, T10, T07, T04 and T14 respectively |
| Real v2 project, 2026-11-11, empty database, 70 checks | All passed; run ended with a deliberate error so nothing persisted; afterwards 0 rows left |
| Local, after adding T15 (admin_update_therapist_profile) | 79 checks, all passed |
| Playwright, mock backend, before the plan-creation fix | 24 passed, 1 fixme |
| Playwright, mock backend, after `f34899e` and `93a8c81` | 26 passed according to the implementing agent, which had to serve a build through request mocks because its sandbox blocks localhost. NOT yet confirmed with `npm run test:e2e` on the developer machine |
| Playwright, live backend (v2), 2026-11-16 | 8 of 8 passed (see 3.3 for the run history) |

The Nov 11 real-project run was not saved as a file; the local re-run above is saved. `admin_module_test.sql` expects an empty database, so it cannot run against the v2 project now that test data exists. To repeat it on real Supabase, use a Supabase branch or a fresh project.

## 5. Open items

| Item | Status |
|---|---|
| Portal sends dropped columns to `sessions` after plan creation (400) | Closed 2026-11-17: the insert was removed (commit `f34899e`); the rerun shows no `/sessions` request |
| Portal notification insert on plan creation (403) | Closed 2026-11-17: payload limited to `user_id, title, body, type = plan_updated`; rerun returned 201 and the row exists. Database grant unchanged. A failure now shows "Plan saved, but the patient could not be notified." |
| Mock suite after the fix confirmed on the developer machine | Open: run `npm run test:e2e` and expect 26 passed |
| `admin_update_therapist_profile` not applied to v2; Edit dialog not restored | Open |
| Leaked-password protection (A-16) | Open, dashboard setting |
| Android sign-in with the Test Patient account against v2 | Done 2026-11-17 (section 3.6): sign-in, plan read, session start and completion, log insert, trigger updates, no errors |
| Android notification display | Done 2026-11-17 (confirmed on the phone; see 3.6) |
| `sessions.reps_completed` 0 versus log 10; adherence formula | Open, see 3.6 |
| Portal shows the completed session on the patient profile (therapist side of the loop) | Done 2026-11-17 (confirmed by the user, screenshot of the session table) |
| Message from therapist to patient | Not evidenced yet (only patient to therapist has a row) |

## 6. Reproduce

1. Local: start Postgres, apply `ops/local/stub_supabase.sql`, the four migrations and `seed.sql`, then run `supabase/tests/admin_module_test.sql`. It ends with `ALL TESTS PASSED`.
2. Migration history: `npx supabase migration list --remote`.
3. Audit trail: `select * from public.admin_audit_log order by created_at;`
4. Portal, mock: `npm run test:e2e`.
5. Portal, live: start `npm run dev`, create `e2e-live/.auth/admin.json` and `therapist.json` (`npm run live:login`), then `npm run test:live`. Use a throwaway project: the scenario writes permanent audit rows.

## 7. Limits

- The mock suite cannot detect a wrong reading of the RLS contract; the live suite and the database tests are the evidence for that.
- The live suite checks outcomes visible in the portal. It did not catch the two failed follow-up calls in 3.5; only the API logs did. Test F now fails on any HTTP status of 400 or higher during plan creation. The other live tests (A to E, G, H) have no such check, and the logs were read by hand for them.
- The old project is the only live copy of the "before" state. It was PAUSED on 2026-11-15 (about 08:15 UTC), after the last sign-in on it (Nov 10) and after `evidence/old-project-snapshot-2026-11-15.md` was saved. Pausing is reversible with `restore_project` or the dashboard; a project paused for a long time on the free tier may eventually become non-restorable, so export it if the paper needs it past a few months.
- Advisors on v2 (2026-11-15): 13 WARN, all for functions meant to be callable by signed-in users, plus the leaked-password WARN. Nothing callable by anon. Not re-run after the 2026-11-16 test data was added.
- Request bodies are not in the Supabase logs, so claims about what the portal sent are inferred from the schema and the error messages.
