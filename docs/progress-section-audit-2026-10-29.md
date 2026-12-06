# Progress section audit: therapist portal vs STREAM patient app

Read-only audit. Nothing in either repo was changed, no migration or query was run against the live database, nothing was committed. This file is the only thing written.

Evidence tags: **[V]** verified (read in code, or in a command's output), **[I]** inferred (follows from code but not observed running). Paths are relative to `stream-frontend/` unless prefixed `STREAM/` (the Android repo at `C:\Users\Ethan\stream\STREAM`). The other copy at `C:\Users\Ethan\AndroidStudioProjects\STREAM` is an April 2026 checkout (4 commits, last `8302fce` 2026-04-02) and was not used [V].

The "Observed symptom" in the brief was left as the template text (`<e.g. portal chart empty ...>`). Section 6 therefore ranks causes for every symptom in that example, not for one. Please fill it in (Decision 1).

---

## 1. Summary

1. The portal's two ROM charts and its Progress tab read `progress_metrics`, which nothing in either app writes, so they are empty by construction. The ROM data that does exist (`session_logs.range_of_motion`) is not read by any portal screen. [V]
2. The two clients define "session" and "score" differently. The app counts every session row in its newest 10, in any status, and scores by reps ÷ target reps. The portal's Reports count completed sessions only and score by `accuracy_score`, while its Sessions tab and Overview chart count every status. [V]
3. The brief's `reportStore` description is already stale: commit `a8b10fb` fixed status counting and 0-score averaging. The Reports still have a date-window bug and one ROM `?? 0`. [V]
4. The Android Progress screen has **no Week/Month/All-Time tabs and no ROM line chart** in either Android copy. It shows 3 stat cards, a last-7-sessions bar chart, a legend and a history list. [V]
5. The live database had 0 completed sessions and 0 logs on 2026-10-14 (`STREAM/docs/patient-stats-plan.md` §0.2). I did not re-check, so queries are in §5. A therapist also sees no sessions for unassigned patients, by RLS design. Type-check passes (0 errors), but would not catch the stale `createExercisePlan` insert. [V]

---

## 2. Inventory

### 2.1 Portal (`stream-frontend`)

Working tree note: `reportStore.ts`, `PatientProfileView.vue`, `ReportsView.vue`, `types/index.ts` have **uncommitted** edits (ROM improvement → `null` instead of 0, `formatMetric`, `hasRomData`). I read the working tree; `git diff` confirms the uncommitted hunks are only those ROM/dash changes [V].

There is no `AdherenceBar`, no "Activity Log" tab and no dashboard ROM chart in `src/` (`grep` returns nothing; the adherence UI was removed in `a8b10fb`). The profile tabs are Overview, Sessions, Progress, Clinical Notes, Exercise Plans (`views/PatientProfileView.vue:355-361`). "Activity Log" in the brief maps to the **Sessions** tab. [V]

| # | UI | Source (table, columns) | Filters | Aggregation | Time zone | Empty / null / loading | Gate |
|---|---|---|---|---|---|---|---|
| P1 | Dashboard "Sessions Today" card (`DashboardView.vue:30-39, 302-311, 430-440`) | `sessions` head count (`id`) | `patient_id IN (ids of the patients list)`; `started_at >= local midnight`; **no status filter, no upper bound** | `count` | browser-local midnight, sent as UTC ISO | `count ?? 0`; the query error is ignored (`:434-439`), so a failed or RLS-empty read shows "0" like a real 0; no loading state | no |
| P2 | Dashboard table "LAST SESSION", Patients list, Profile "Last Session" (`DashboardView.vue:132, 378-381`; `PatientsView.vue:90, 196`; `PatientProfileView.vue:77-80`) | **stored** `patients.last_session` (date) | none | none | `new Date('YYYY-MM-DD')` parses as UTC midnight and renders in browser-local time (a viewer west of UTC sees the previous day) [I] | null → "No sessions" / "N/A" | **no**: `PATIENT_STATS_SHOWN` does not cover it |
| P3 | Dashboard "Today's Sessions" (`DashboardView.vue:327-339`) | stored `patients.last_session` | equals today's **UTC** date | `slice(0,4)` | UTC `toISOString()` date | "No sessions scheduled"; every row shows a **hard-coded `time: '9:00 AM'`** and `active: true` (`:336-337`) | no |
| P4 | Profile header "Sessions" and "Average Score" (`PatientProfileView.vue:40-51`) | stored `patients.total_sessions`, `avg_accuracy` | none | none | none | `countText` / `percentText`: dash when null | **gated off** (`composables/patientStats.ts:10`, `PATIENT_STATS_SHOWN = false`) |
| P5 | Overview "ROM Progress" chart (`:84-95, 391, 398-410`) | `progress_metrics` (`rom_degrees`, `date`) via `patientStore.fetchPatientProgress` (`stores/patientStore.ts:127-156`) | `patient_id = :id`, order `date` asc, no range | none (one point per row) | `date` is a `date`, formatted in browser-local time | "No ROM metrics recorded yet." **Always taken today**. The card subtitle prints the literal text ``Based on `progress_metrics.rom_degrees`.`` | no |
| P6 | Overview "Recent Session Accuracy" bar chart (`:97-108, 418-437`) | `sessions` + embedded `session_logs(id, reps_completed, accuracy_score, range_of_motion, notes)` + `exercise` (`stores/patientStore.ts:96-125`) | `patient_id = :id`, order `started_at` desc, **no status filter, no limit**; chart takes the first 6 | per session: mean of non-null log scores (**0s included**), rounded; `0` when no logs | local; bar label date = `started_at ?? completed_at ?? created_at` (`:514-516`) | empty only when there are no session rows; an `in_progress` row with no log draws a **0% bar** | no |
| P7 | Sessions tab (`:134-178, 574-591`) | same rows as P6 | same (all statuses) | session accuracy = mean of non-null log scores, else 0; `formatPercent(null)` → "0%" (`:574-576`); `formatDecimal(null)` → "0.0 deg" (`:589-591`) | local `toLocaleString` | "No sessions recorded for this patient yet."; null ROM or score is drawn as **0**, not a dash | no |
| P8 | Progress tab (`:180-207, 439-464`) | `progress_metrics` (`rom_degrees`, `strength_score`, `balance_score`) | as P5 | none | local | chart hidden if all null; table or "No progress metrics recorded yet." **Always empty today** | no |
| P9 | Overview "Active Plan Exercises" and Plans tab (`:110-131, 233-271, 371-388`) | `exercise_plans` + `plan_exercises` via `exerciseStore.fetchPatientPlans` | Overview flattens **every** plan with `status = active` | none | none | "No active exercises assigned." | no |
| P10 | Reports summary: "Completed sessions", "Avg. score", "ROM change" (`views/ReportsView.vue:67-75, 208-212`; `stores/reportStore.ts:23-127`) | `sessions` + `session_logs(accuracy_score, range_of_motion)` + `exercise`; **and** `progress_metrics` | `patient_id`; `started_at >= start_date`; `started_at <= end_date` (**date-only string**, see §4 f); then `status = 'completed' AND completed_at` in JS (`:67-69`) | count of completed; mean of **scored** logs (`scoredLogs` drops null and "0 with null ROM", `:199-205`); ROM change = last − first of `progress_metrics` (`:86-90`) | range built with `toISOString().split('T')[0]` (**UTC date**, `ReportsView.vue:183`) | avg null → dash; ROM change null → dash (uncommitted); `rom_progress` still maps `rom_degrees ?? 0` (`reportStore.ts:93-96`) | `percentText` only; the report is not behind the gate |
| P11 | Reports "Range of motion over time" chart, "Exercise breakdown", weekly sessions (`ReportsView.vue:77-93, 214-228`; `reportStore.ts:98-102, 206-251`) | `progress_metrics` (ROM chart); `sessions`+`session_logs` (breakdown, weeks) | as P10 | breakdown: count + mean of scored logs per exercise name; weeks: `date.setDate(date.getDate() - date.getDay())` then `toISOString()` | week start in **local** time, key in **UTC** (`:210-216`) [I] | "Unknown" exercise name when the join is null | no |
| P12 | Reports page cards | `patients` only | `ReportsView.vue:175`: "Active care plans" = `patients.filter(status === 'active').length`, i.e. **active patients, not plans** | | | | no |

Other reads: `adminStore.ts:96` counts `sessions` in `in_progress` (admin screen only). `patientStore.fetchPatientSessionLogs` (`:184-211`) exists but the profile never calls it (`loadPatientDetail`, `:655-681`). Nothing in `src/` reads `exercise_sessions` [V].

Identity wiring [V]: the profile route param is `patients.id` and every query uses `.eq('patient_id', patientId)`; `sessions.patient_id → patients.id` (`schema-snapshot.sql:225`). The therapist's id is `therapist_profiles.id` found by `user_id` (`stores/authStore.ts:68-70`) and used against `patients.therapist_id` (`patientStore.ts:44-48`). Consistent with RLS.

### 2.2 Patient app (`STREAM/app/src/main/java/com/tech/stream`)

Screen: `ui/screens/patient/ProgressScreen.kt`. It is **not** behind `PatientStatsGate` (the gate is used only by Home, Profile and the Android therapist screens: `PatientHomeScreen.kt:154`, `ProfileScreen.kt:87`, `therapist/PatientDetailScreen.kt:109`) [V].

| # | UI | Source and rule | Filter / window | Aggregation | Time zone | Empty / null / loading |
|---|---|---|---|---|---|---|
| A1 | Load | `SessionViewModel.loadRecentSessions` (`viewmodel/SessionViewModel.kt:37-69`) → `SessionRepository.getRecentSessions(patientId, limit = 10)` (`data/supabase/SessionRepository.kt:143-160`); `patientId` = `patients.id` found from the signed-in user id | `sessions WHERE patient_id = :id ORDER BY started_at DESC LIMIT 10`. **No status filter, no date window.** Null `started_at` sorts first (Postgres DESC) [I] | none | none | loading spinner; error with "Try again"; empty history is a separate state (`ProgressScreen.kt:144-174`) |
| A2 | Row model | `buildHistory` (`SessionRepository.kt:219-282`): newest `session_logs` row per session (`:226-235`); `targetReps` from `plan_exercises` for `(plan_id, exercise_id)` (`:242-252, 275`) | | duplicates collapse to the newest log | | no log → `repsCompleted = 0`, `accuracyScore = null` |
| A3 | "Sessions" card (`ProgressScreen.kt:127, 180`) | `sessions.size` of the (at most 10) rows | all statuses count | count | | "0" only after a successful load |
| A4 | "Avg score" card (`:127, 181`) | mean of `completionPercent` truncated with `toInt()` | `completionPercent = repsCompleted / targetReps × 100` when `targetReps > 0`, else `accuracyScore ?: 0`, clamped 0..100 (`data/model/Session.kt`, `completionPercent`) | mean | | 0 when there are no sessions (the empty state hides the page's lower half) |
| A5 | "Total reps" card (`:128, 182`) | `sum(repsCompleted)` (from the log) | | sum | | |
| A6 | Score bar chart (`:258-354`) | `sessions.take(7).reversed()`, bar height = `completionPercent`, colour = `ScoreBand` | last 7 of the 10 | none | | hidden when no sessions |
| A7 | Bands (`data/model/ScoreBand.kt:12-20`) | Excellent ≥ 90, Good ≥ 70, Fair ≥ 50, Needs Work ≥ 0, **by share of target reps** | | | | |
| A8 | History list (`:356-417`) | exercise name, reps, duration, band chip, `dayText(session.createdAt)` where `createdAt` is a computed property = `completedAt ?: startedAt` (`Session.kt`) | the same 10 rows, any status | | `dayText` uses `ZoneId.systemDefault()` (**phone-local**, `ui/screens/patient/ExerciseText.kt:75-84`) | no usable date → no date line |
| A9 | ROM | `rangeOfMotion` is loaded into the model but **no patient screen displays it** (only `SessionLog.kt`, `TherapistRepository.kt:253`, `ExerciseSessionViewModel.kt:445`) | | | | |
| A10 | Weekly / daily helpers | `getSessionsThisWeek` (`SessionRepository.kt:162-177`) has **no callers**; `getCompletedExerciseIdsToday` (`:184-196`) compares `LocalDate.now()` (phone-local) with `timestamp.take(10)` (the server string's UTC date) [I] | | | mixed | |
| A11 | Plans | `getActiveExercisePlan`: newest `active` plan only (`data/repository/PatientRepository.kt:63-75`) | | | | |

Write path [V]: `completeSession` (`SessionRepository.kt:103-141`) updates `sessions` (`status = 'completed'`, `duration_seconds`, `completed_at`) then inserts one `session_logs` row (`reps_completed`, `accuracy_score`, `range_of_motion`, `notes`, `created_at = completed_at`). Two calls, not atomic. `ExerciseSessionViewModel.kt:440-447` passes `rangeOfMotion = maxRangeOfMotion.takeIf { it > 0.0 }` (null when nothing measured) and `accuracyScore = averageAccuracy`, which starts at `0.0` (`:52`). Nothing in the Kotlin code inserts into `progress_metrics`: its only two uses are selects (`PatientRepository.kt:185`, `TherapistRepository.kt:273`) [V]. The portal has no insert either [V].

### 2.3 Corrections to the brief's "known background"

| Claim in the brief | Status |
|---|---|
| `progress_metrics` has 0 rows and nothing writes it | Writers: none in either repo [V]. Row count 0 was true on 2026-10-14 (`STREAM/docs/patient-stats-plan.md` §0.2); not re-queried. Schema defaults are `rom_degrees/strength_score/balance_score = 0` (`supabase/schema-snapshot.sql:165-172`), so a future insert that omits a metric would store a **0**, not null. |
| Legacy `sessions` columns dropped 2026-09-15; `createExercisePlan` may still reference them | Dropped [V] (`migrations/20260915_drop_sessions_legacy_columns.sql`; the snapshot's `sessions` has none, `schema-snapshot.sql:212-229`). `exerciseStore.ts:200-212` still inserts `date`, `sets_completed`, `accuracy_percent`, `duration_minutes` into `sessions` with `status: 'paused'`; PostgREST rejects unknown columns, and the code catches it as a warning (`:216-223`) [I on the rejection]. No placeholder rows are created today. |
| App writes `sessions` + one `session_logs` row; unscored = score 0, null ROM | [V] as above. Whether a null ROM is stored as NULL rather than the column default 0 depends on the Kotlin JSON setting; `data/supabase/RequestBodies.kt:19` says defaults are not encoded and the log payload has no defaults, so null is sent explicitly [I]. Query I2 checks the data. |
| `reportStore.ts` counts every status and averages 0-score logs | **Stale.** Fixed in `a8b10fb` [V]: completed + `completed_at` only (`reportStore.ts:67-69`), `scoredLogs` (`:199-205`). What remains is in §4(f) and the ROM row P10/P11. |
| `PatientStatsGate` / `patientStats.ts` hide stats | [V], but they hide only Sessions / Average cards. `last_session` (P2, P3) and the Android Progress screen are not gated. |
| RLS SELECT policies on `sessions` and `session_logs` for therapists are not in the repo | **Partly stale.** Not in `migrations/`, but present in `supabase/schema-snapshot.sql` (2026-10-14): `sessions_therapist_r` (`:489-493`), `session_logs_therapist_select` (`:453-458`), `progress_metrics_therapist_r` (`:435-439`). All scope through `patients.therapist_id → therapist_profiles.user_id = auth.uid()`. The snapshot is 16 days old; later migrations (`20261026`, `20261027`) do not alter these tables' policies [V]. |
| Several `active` plans; Android uses newest, portal lists all | [V] (`PatientRepository.kt:63-75` vs `PatientProfileView.vue:371-388`). It affects the plan lists only; neither client filters sessions by plan. |
| Legacy `exercise_sessions` may still be read | **No.** Only a deprecated Kotlin typealias mentions it (`STREAM/.../data/model/ExerciseSession.kt:3`); the table is gone from the types and from the snapshot [V]. |
| Live DB may have 0 completed sessions | Was true on 2026-10-14 (19 rows: 17 `in_progress`, 2 `paused`, 0 `completed`; 0 logs). Current state unknown. |

---

## 3. Comparison table

| Metric | App source + rule | Portal source + rule | Same? | Why not |
|---|---|---|---|---|
| **Session count** | `sessions.size` of the newest 10 rows, **any status** (A1, A3) | Dashboard "Sessions Today": every row since local midnight, any status (P1). Sessions tab and Overview chart: every row, any status (P6, P7). **Reports: completed with `completed_at` only** (P10). Profile card: stored `total_sessions`, hidden (P4) | App vs Sessions tab: same rule but the app caps at 10. App vs Reports: **no** | Reports and the app disagree on whether an abandoned `in_progress`/`paused` row is a session. With the 10-14 data (all rows abandoned) the app shows up to 10 sessions and the report shows 0. |
| **Average score** | mean of `completionPercent` = reps ÷ **target reps** × 100 (A4); `accuracy_score` only if `targetReps = 0` | Reports: mean of `session_logs.accuracy_score` over completed sessions, scored logs only (P10). Overview chart and Sessions tab: mean of non-null `accuracy_score` incl. 0s, 0 when no log (P6, P7) | **No**, in every pairing | Different quantity: the app scores "share of target reps done"; the portal scores the pose-accuracy field. A session of 8/10 reps with accuracy 92 is "Good 80%" in the app and 92% in the portal. The portal also treats "no score" as 0 in P6/P7 and as "unknown" in P10. |
| **Total reps** | sum of newest log's `reps_completed` (A5) | Sessions tab shows `session.reps_completed` (the `sessions` column, default 0) and per log `reps_completed` (P7); no total | n/a / mismatch risk | The app reads the **log's** reps; the portal's session line reads `sessions.reps_completed`, which `completeSession` never sets (it stays 0) [V: the update body has no reps field, `SessionRepository.kt:115-117`]. |
| **ROM over time** | not displayed anywhere on the patient side (A9). Stored in `session_logs.range_of_motion` | Overview and Progress charts, Reports ROM chart and ROM change: **`progress_metrics.rom_degrees`** (P5, P8, P10, P11). Sessions tab shows log ROM as "x.x deg", with null as "0.0 deg" (P7) | The app has no ROM view, so there is no like-for-like. The portal's ROM charts are on a dead source | `progress_metrics` has no writer. The real ROM data (`session_logs`) is read only in the Sessions list. |
| **Last session date** | no stat; history row date = `completed_at ?: started_at`, phone-local (A8) | stored `patients.last_session` (UTC date, set only by the completion trigger, null on 10 of 10 patients on 10-14) (P2). Sessions tab: `started_at ?? completed_at ?? created_at`, browser-local (P7) | **No** | Different source (stored column vs rows), different timestamp preference, different zone. |
| **Streak** | not on the Progress screen; Home pill hidden by gate | not read anywhere (`current_streak` appears only in inserts) | Neither shows it | Stored value is stale and UTC-based (`schema-snapshot.sql:792-806`): no yesterday grace, never decays. |
| **History list** | newest 10 rows, any status, newest log per session, one line per session | all rows, any status, **every** log listed under its session (P7) | Mostly, if ≤ 10 rows and ≤ 1 log each | The app caps at 10 and collapses duplicate logs; the portal does not. Date preference differs (above). Portal prints 0% / "0.0 deg" for missing values; the app has band chips from reps, never a dash for score. |
| **Date windows** | none: newest 10 rows. (`getSessionsThisWeek` unused) | Sessions tab: none. Overview chart: newest 6. Dashboard: since local midnight, no upper bound. **Reports: 30 / 90 days / quarter** by UTC date strings, `started_at <= 'YYYY-MM-DD'` | **No** | The app has no Week/Month/All-Time tabs (§1 item 4), so the only comparable range is "newest N". Reports' upper bound excludes the whole end day (§4f). |
| **Active plan** | newest `active` plan only | all `active` plans listed | No | Display only; no effect on progress numbers. |
| **Empty / null display** | spinner / error+retry / empty state; chart hidden when empty | dashes in Reports and gated cards; **0, 0%, "0.0 deg" and 0-height bars** in Overview and Sessions tab | No | Unfinished `formatMetric` / `percentText` rollout (§7). |
| **Time zone** | phone-local for display; server rows are UTC | browser-local for display; Reports build UTC date strings; week buckets mix local and UTC | No | Neither uses the Asia/Manila rule proposed in `STREAM/docs/patient-stats-plan.md` §3. `grep Manila` finds nothing in either code base. |

---

## 4. Failure-mode checks

| | Check | Applies? | Evidence |
|---|---|---|---|
| (a) | Dead source | **Yes, certain.** `progress_metrics` backs P5, P8, P10 (ROM change) and P11 (ROM chart). No writer in either repo [V]. Legacy columns: not read anywhere in the portal now; `createExercisePlan` still *writes* them and fails silently (`exerciseStore.ts:200-223`) [I on the failure]. `exercise_sessions`: no [V]. |
| (b) | RLS returns 0 rows to the therapist | **Conditional, yes for unassigned patients.** The portal lists patients with `therapist_id IS NULL` (`patientStore.ts:47`, policy `patients_therapist_unassigned_r`, snapshot `:398-402`), but `sessions_therapist_r` and `session_logs_therapist_select` only match patients with the caller's `therapist_id` (snapshot `:453-458, 489-493`). So an unassigned patient's profile says "No sessions recorded" while the app shows data. 5 of 10 patients were unassigned on 10-14. Migration `20261026_claim_unassigned_patient.sql` (an RPC, untracked in git) is the written fix; whether it was applied is unknown (query C3). For an assigned patient the policies are correct by reading [V]; actual results under simulated roles: queries H1/H2. |
| (c) | No completed data | **Likely, unverified now.** 0 completed sessions and 0 logs on 2026-10-14 (`patient-stats-plan.md` §0.2). If still true: Reports show 0 / dashes and the app still shows abandoned rows as sessions with 0% "Needs Work". Query A. |
| (d) | Filter / definition mismatch | **Yes.** Statuses (all vs completed), score definition (reps ÷ target vs `accuracy_score`), 0-score logs (P6/P7 include; P10 excludes), duplicate logs (app takes newest; portal averages all, P6/P7; possible after a retried non-atomic completion, `SessionRepository.kt:115-134`). Query I1. |
| (e) | ID mismatch | **No** for the progress queries. Both clients use `patients.id` for `sessions.patient_id`; the therapist side maps `therapist_profiles.id` ↔ `auth.uid()` through `user_id` in RLS [V]. Unclaimed patients (`user_id IS NULL`) cannot be written to by the app but are still listed. |
| (f) | Time zone / window drift | **Yes.** (1) `reportStore.ts:61-63` uses `.lte('started_at', end_date)` with `end_date = 'YYYY-MM-DD'` → midnight at the **start** of the last day, so sessions on the final day are dropped; a report run today omits today's sessions [I: Postgres casts the date string to `timestamptz` at 00:00 UTC]. (2) Range dates come from `toISOString()` = UTC date (`ReportsView.vue:183`). (3) Weekly buckets: local week start, UTC key (`reportStore.ts:206-216`) [I]. (4) Dashboard "Sessions Today" uses the therapist's browser midnight, "Today's Sessions" uses UTC date (P1 vs P3). (5) `patients.last_session` and the streak are computed in UTC by the trigger. (6) Android `getCompletedExerciseIdsToday` mixes phone-local today with a UTC date prefix [I]. Query J lists rows whose UTC day ≠ Manila day. |
| (g) | Multiple active plans | **Exists, does not affect progress numbers.** 2 patients had more than one on 10-14 (`patient-stats-plan.md` §0.2). It changes "Active Plan Exercises" (portal lists all, app uses newest). |
| (h) | Type errors / stale types | **Type-check passes.** `npx vue-tsc --build --force` → exit 0, no output [V]. `src/services/database.types.ts` matches the snapshot for `sessions`, `session_logs`, `progress_metrics` (no legacy columns) [V]. Types are therefore **not** the cause. They also don't protect `createExercisePlan`: `sessionRows` is built as a variable, so TypeScript's excess-property check does not apply when it is passed to `.insert()` [I]. |
| (i) | Gated / hidden by design | **Partly.** Sessions / Average cards on the profile and the adherence UI are hidden by design (`patientStats.ts:10`). Not hidden: stored `last_session` (P2/P3) and the Android Progress stats. The ROM empty state is not a gate, it is a dead source. |

Also found:
- Reports page: all four report cards call the same `downloadReport()` (`ReportsView.vue:46-52`), although "Exercise completion log" promises sets/reps/accuracy and "Clinical outcomes" promises strength and balance trends. [V]
- "Active care plans" counts active patients (P12). [V]
- The profile text prints table names in backticks ("Loaded from `sessions`...", "Tracked from `progress_metrics`", `PatientProfileView.vue:88, 138, 184`). [V]

---

## 5. Queries to run

Run in the Supabase SQL Editor, in order. All are read-only. Replace `<PATIENT_ID>` (`patients.id`), `<PATIENT_USER_ID>` (that patient's `patients.user_id`), `<THERAPIST_USER_ID>` (`therapist_profiles.user_id` of the logged-in therapist). Queries H1/H2 are multi-statement by design and end in `ROLLBACK`. If your editor shows only the last statement's output (an empty `ROLLBACK`), run them with `supabase db query --linked` as in `STREAM/docs/patient-stats-plan.md` §0.7.

**A. Row counts.** Answers failure mode (c) and (a): is there any completed data, is `progress_metrics` still empty, does `exercise_sessions` exist.
```sql
SELECT 'sessions' AS source, coalesce(status, '(null)') AS detail, count(*) AS n FROM public.sessions GROUP BY status
UNION ALL SELECT 'session_logs', 'all', count(*) FROM public.session_logs
UNION ALL SELECT 'progress_metrics', 'all', count(*) FROM public.progress_metrics
UNION ALL SELECT 'exercise_sessions', coalesce(to_regclass('public.exercise_sessions')::text, 'table does not exist'), 0
ORDER BY 1, 2;
```

**B1. Policies.** Compare with the snapshot (`schema-snapshot.sql:430-498`); any difference means the snapshot is stale.
```sql
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('sessions', 'session_logs', 'progress_metrics')
ORDER BY tablename, cmd, policyname;
```

**B2. RLS flags and table grants.** Confirms RLS is on and not forced.
```sql
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relacl::text
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('sessions', 'session_logs', 'progress_metrics', 'patients')
ORDER BY 1;
```

**C1. Triggers on these tables.** Expect `trg_after_session_log_insert` and `trg_after_session_status_update`.
```sql
SELECT c.relname AS table_name, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal AND c.relname IN ('sessions', 'session_logs', 'progress_metrics', 'patients')
ORDER BY 1, 2;
```

**C2. Functions touching these tables, including `recalculate_patient_stats`.** The `body_md5` lets you compare against the snapshot's text without pasting it.
```sql
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef AS security_definer,
       p.proacl::text AS acl, md5(p.prosrc) AS body_md5
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.prosrc ILIKE '%sessions%' OR p.prosrc ILIKE '%session_logs%' OR p.prosrc ILIKE '%progress_metrics%' OR p.proname ILIKE '%stats%')
ORDER BY 1;
```

**C3. Which pending migrations are live.** Tells us whether `claim_unassigned_patient` (fixes unassigned-patient visibility), the `20261014` revoke, and a `patient_stats` view exist.
```sql
SELECT to_regprocedure('public.claim_unassigned_patient(uuid)') AS claim_rpc,
       has_function_privilege('anon', 'public.recalculate_patient_stats(uuid)', 'EXECUTE') AS anon_can_run_recalc,
       to_regclass('public.patient_stats') AS patient_stats_view;
```

**D. Pick a test patient.** One row per patient with real counts next to the stored (stale) columns; choose a patient with `completed > 0` if any, otherwise the one with the most rows.
```sql
SELECT p.id AS patient_id, p.name, p.user_id AS patient_user_id, p.therapist_id,
       count(s.id) AS sessions_all,
       count(s.id) FILTER (WHERE s.status = 'completed') AS completed,
       count(s.id) FILTER (WHERE s.status = 'completed' AND s.completed_at IS NOT NULL) AS completed_with_time,
       p.total_sessions AS stored_total, p.avg_accuracy AS stored_avg, p.last_session AS stored_last
FROM public.patients p LEFT JOIN public.sessions s ON s.patient_id = p.id
GROUP BY p.id ORDER BY sessions_all DESC;
```

**E. Hand count for one patient** (run as the default SQL Editor role, which bypasses RLS, so it is ground truth). Count by hand: rows, statuses, logs per session, scores.
```sql
SELECT s.id AS session_id, s.status, s.started_at, s.completed_at, e.name AS exercise,
       s.reps_completed AS session_reps, l.id AS log_id, l.reps_completed AS log_reps,
       l.accuracy_score, l.range_of_motion, l.created_at AS log_created, pe.reps AS target_reps
FROM public.sessions s
LEFT JOIN public.exercises e ON e.id = s.exercise_id
LEFT JOIN public.session_logs l ON l.session_id = s.id
LEFT JOIN public.plan_exercises pe ON pe.plan_id = s.plan_id AND pe.exercise_id = s.exercise_id
WHERE s.patient_id = '<PATIENT_ID>'
ORDER BY s.started_at DESC NULLS FIRST, l.created_at DESC;
```

**F. What the app's Progress cards should show for that patient** (A1-A5 rules: newest 10 rows, any status, newest log, reps ÷ target, truncated mean).
```sql
WITH recent AS (
  SELECT * FROM public.sessions WHERE patient_id = '<PATIENT_ID>' ORDER BY started_at DESC NULLS FIRST LIMIT 10
), latest_log AS (
  SELECT DISTINCT ON (session_id) * FROM public.session_logs
  WHERE session_id IN (SELECT id FROM recent) ORDER BY session_id, created_at DESC
), target AS (
  SELECT DISTINCT ON (plan_id, exercise_id) plan_id, exercise_id, reps
  FROM public.plan_exercises ORDER BY plan_id, exercise_id, "order"
), scored AS (
  SELECT coalesce(l.reps_completed, 0) AS reps,
         LEAST(100, GREATEST(0, CASE WHEN coalesce(t.reps, 0) > 0
              THEN coalesce(l.reps_completed, 0)::numeric / t.reps * 100
              ELSE coalesce(l.accuracy_score, 0) END)) AS pct
  FROM recent r
  LEFT JOIN latest_log l ON l.session_id = r.id
  LEFT JOIN target t ON t.plan_id = r.plan_id AND t.exercise_id = r.exercise_id
)
SELECT count(*) AS app_sessions_card, trunc(avg(pct))::int AS app_avg_score_card, sum(reps) AS app_total_reps_card FROM scored;
```

**G. What the portal's Reports should show for the same patient** (P10 rules, whole history).
```sql
WITH done AS (
  SELECT id FROM public.sessions
  WHERE patient_id = '<PATIENT_ID>' AND status = 'completed' AND completed_at IS NOT NULL
)
SELECT (SELECT count(*) FROM done) AS portal_completed_sessions,
       (SELECT round(avg(l.accuracy_score)) FROM public.session_logs l
         WHERE l.session_id IN (SELECT id FROM done) AND l.accuracy_score IS NOT NULL
           AND NOT (l.accuracy_score = 0 AND l.range_of_motion IS NULL)) AS portal_avg_scored_logs,
       (SELECT round(avg(l.accuracy_score)) FROM public.session_logs l
         WHERE l.session_id IN (SELECT id FROM done)) AS avg_if_zero_scores_counted;
```
F vs G shows the definition gap in numbers; F vs E by hand checks F itself.

**H1. What the patient's own account sees** (RLS as the patient).
```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"<PATIENT_USER_ID>","role":"authenticated"}', true);
SELECT (SELECT count(*) FROM public.sessions WHERE patient_id = '<PATIENT_ID>') AS sessions_visible,
       (SELECT count(*) FROM public.session_logs l JOIN public.sessions s ON s.id = l.session_id WHERE s.patient_id = '<PATIENT_ID>') AS logs_visible,
       (SELECT count(*) FROM public.progress_metrics WHERE patient_id = '<PATIENT_ID>') AS progress_metrics_visible,
       (SELECT count(*) FROM public.patients) AS patients_visible;
ROLLBACK;
```

**H2. What the assigned therapist sees**, for every patient the portal lists (shows (b) directly: `unassigned = true` rows with 0 visible sessions while E/D show rows).
```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"<THERAPIST_USER_ID>","role":"authenticated"}', true);
SELECT p.id, p.name, p.therapist_id IS NULL AS unassigned,
       (SELECT count(*) FROM public.sessions s WHERE s.patient_id = p.id) AS sessions_visible,
       (SELECT count(*) FROM public.session_logs l JOIN public.sessions s ON s.id = l.session_id WHERE s.patient_id = p.id) AS logs_visible,
       (SELECT count(*) FROM public.progress_metrics m WHERE m.patient_id = p.id) AS progress_metrics_visible
FROM public.patients p ORDER BY unassigned, p.name;
ROLLBACK;
```
Compare H1 (patient) with H2 (therapist) and with D (no RLS): equal counts mean RLS is not the cause for that patient.

**I1. Definition-mismatch and data-quality counts** (failure modes d, g).
```sql
SELECT 'completed without a log' AS finding, count(*) AS n FROM public.sessions s
  WHERE s.status = 'completed' AND NOT EXISTS (SELECT 1 FROM public.session_logs l WHERE l.session_id = s.id)
UNION ALL SELECT 'sessions with more than one log', count(*) FROM (SELECT session_id FROM public.session_logs GROUP BY session_id HAVING count(*) > 1) d
UNION ALL SELECT 'completed with null completed_at', count(*) FROM public.sessions WHERE status = 'completed' AND completed_at IS NULL
UNION ALL SELECT 'sessions with null started_at', count(*) FROM public.sessions WHERE started_at IS NULL
UNION ALL SELECT 'patients with more than one active plan', count(*) FROM (SELECT patient_id FROM public.exercise_plans WHERE status = 'active' GROUP BY patient_id HAVING count(*) > 1) d
UNION ALL SELECT 'patients without a therapist', count(*) FROM public.patients WHERE therapist_id IS NULL
UNION ALL SELECT 'patients whose stored total_sessions <> real completed', count(*) FROM public.patients p
  WHERE p.total_sessions IS DISTINCT FROM (SELECT count(*) FROM public.sessions s WHERE s.patient_id = p.id AND s.status = 'completed');
```

**I2. Is a column default masquerading as data?** Shows how unscored and ROM-less logs are really stored. A large "score 0 and ROM = 0" count means a default leaked and the portal's `scoredLogs` rule (which only drops "0 with **null** ROM") would then count unscored logs.
```sql
SELECT count(*) FILTER (WHERE accuracy_score IS NULL) AS score_null,
       count(*) FILTER (WHERE accuracy_score = 0 AND range_of_motion IS NULL) AS score0_rom_null,
       count(*) FILTER (WHERE accuracy_score = 0 AND range_of_motion = 0) AS score0_rom0,
       count(*) FILTER (WHERE accuracy_score > 0) AS score_positive,
       count(*) FILTER (WHERE range_of_motion > 0) AS rom_positive,
       count(*) AS logs_total
FROM public.session_logs;
```

**J. Rows whose UTC day differs from their Manila day** (failure mode f).
```sql
SELECT s.id, s.patient_id, s.completed_at,
       (s.completed_at AT TIME ZONE 'UTC')::date AS utc_day,
       (s.completed_at AT TIME ZONE 'Asia/Manila')::date AS manila_day
FROM public.sessions s
WHERE s.status = 'completed' AND (s.completed_at AT TIME ZONE 'UTC')::date <> (s.completed_at AT TIME ZONE 'Asia/Manila')::date
ORDER BY s.completed_at DESC LIMIT 20;
```

---

## 6. Root cause (ranked)

No live data was available, so likelihood is by what the code guarantees and what the 2026-10-14 snapshot showed.

1. **The portal's ROM views read a source nobody writes** (certain, whenever a ROM chart is the symptom). `progress_metrics`: portal reads at `patientStore.ts:131-135`, `reportStore.ts:43-51`, shown at `PatientProfileView.vue:88-94, 184-206`; no writer in either repo; 0 rows on 10-14. Real ROM sits unread in `session_logs.range_of_motion`.
2. **"Session" and "score" mean different things in the two clients** (certain, visible as soon as any patient has data). Evidence: A1/A3 (all statuses, newest 10) vs P10 (completed only); A4 (reps ÷ target) vs P6/P7/P10 (`accuracy_score`); P6/P7 count 0-score and no-log sessions as 0%. With abandoned `in_progress` rows the app shows "N sessions, 0%, Needs Work" while the Reports show "0 completed, —". This is the most probable explanation for "the app shows 4 sessions".
3. **No completed data in the live database** (probable on 10-14, unknown now). 17 `in_progress` + 2 `paused`, 0 `completed`, 0 `session_logs`; every completed-only portal number is then 0 or a dash by design, and the completion path was never exercised on a device (`patient-stats-plan.md` §0.2, §0.7). Query A decides it.
4. **RLS gives the therapist 0 rows for unassigned patients** (certain for those patients, absent for assigned ones). `sessions_therapist_r` / `session_logs_therapist_select` vs `patients_therapist_unassigned_r`; 5 of 10 patients unassigned on 10-14. Queries C3 and H2 decide it. Widening RLS is not the fix; the already-written claim RPC is.
5. **Reports window and time zone**. The `lte(started_at, end_date)` cut drops the last day (`reportStore.ts:61-63`); UTC/local mixes (§4f). Causes small, hard-to-explain differences, not empty screens.
6. **Fabricated or stale values on the dashboard** (`'9:00 AM'`, stored `last_session`, "Active care plans" = active patients). Misleading, not a data mismatch.
7. **Hidden by design**: gated stats. Not a defect; mention only so nobody "fixes" it.

Ruled out: reading dropped columns (none read) [V]; reading `exercise_sessions` [V]; ID mismatch [V]; stale generated types [V]; type errors [V]. The multiple-active-plans case does not change any progress number.

---

## 7. Fix options

None of these widens RLS. The portal-only options need no database change.

### 7.1 Minimal, before the Oct 30 freeze (portal-first)

By my system clock today is 2026-10-30, so the freeze may be today (Decision 11).

| # | Change | Repo / files | Size | Risk |
|---|---|---|---|---|
| M1 | **ROM from `session_logs`**: build the Overview and Progress ROM series from `patientSessions` (completed + log with non-null `range_of_motion`, x = `completed_at`); drop the Strength/Balance series and table columns (no source); stop calling `fetchPatientProgress` on the profile; in `reportStore` compute `rom_progress` and `rom_improvement` the same way and remove the `?? 0` at `:95`. Show "—" when there is nothing. | portal: `PatientProfileView.vue`, `patientStore.ts`, `reportStore.ts`, `ReportsView.vue` | M (about half a day) | Low: read-only, same tables the Sessions tab already reads. Needs ≥ 1 completed session with ROM to show a line. |
| M2 | **One set of rules in the portal**, in a small composable (e.g. `composables/sessionRules.ts`) used by P6, P7 and the Reports: counted session, per-session score, missing value = dash. Option A: mirror the app exactly (any status, newest log, reps ÷ target from the loaded `plan_exercises`). Option B: completed-only everywhere in the portal and change one filter in the app (below). | portal (A) or portal + `STREAM` `SessionViewModel`/`ProgressScreen` (B) | M | A: low, zero Android change, but copies a debatable rule (abandoned rows count). B: tiny Android change, needs a rebuild and device re-test. |
| M3 | **No invented zeros**: use `percentText` / `formatMetric`-style dashes for `formatPercent`, `formatDecimal`, and the `0` in `accuracyChartData` and `sessionAccuracy` (`PatientProfileView.vue:429, 574-591`); fix the `reps_completed` line to read the log, not `sessions.reps_completed`. | portal `PatientProfileView.vue` | S | Low |
| M4 | **Reports window**: upper bound = start of the day after `end_date`, built from the same day rule as the rest; weekly key from the same zone. Disable or hide the three report cards that do not deliver what their text says. | portal `reportStore.ts`, `ReportsView.vue` | S | Low |
| M5 | **Remove fabricated and internal text**: the `'9:00 AM'` row time, backticked table names in card copy, "Active care plans" label or value. | portal `DashboardView.vue`, `PatientProfileView.vue`, `ReportsView.vue` | S | Low |
| M6 | **Demo data and visibility (no code)**: complete one real session on a device for the demo patient; run queries A, C3, H2; if `claim_unassigned_patient` is not live, apply `20261026` by hand (a narrow RPC, not an RLS change) and assign the demo patient. | database (SQL Editor) | S | Low; follows the existing hand-applied migration process |
| M7 | **Dead insert**: remove the placeholder `sessions` insert in `createExercisePlan` (`exerciseStore.ts:198-230`), which cannot succeed and may surface a warning to the therapist [I]. | portal `exerciseStore.ts` | S | Low; check that no UI relies on `compatibilitySessionsCreated` first |
| M8 | **Fallback if M1 is not done in time**: keep the ROM card and Progress tab out of the demo path (hide the Progress tab and ROM card; Reports ROM row already shows a dash). | portal `PatientProfileView.vue` | S | Low |

### 7.2 Proper, after the defense

| # | Change | Repo | Size | Risk |
|---|---|---|---|---|
| P1 | `patient_stats` view (`security_invoker = true`) per `STREAM/docs/patient-stats-plan.md` option (a): total, scored average, streak with yesterday grace, last session, active days; both apps read it, then switch the stat gates on. | database + both | L | Medium; verify under simulated patient and therapist roles first. No new policy needed (§0.3 of that plan). |
| P2 | A second `security_invoker` view, one row per session with the newest log, band, completion percent and Manila day, read by the Android Progress screen and by the portal Sessions tab, Overview chart and Reports. This removes the definition drift at the source. | database + both | L | Medium |
| P3 | Retire `recalculate_patient_stats`, its two triggers and the stored `patients` stats columns (or reduce the log trigger to the alert call). | database | M | Medium; separate step after P1 is verified |
| P4 | Make `completeSession` atomic (one RPC that updates the session and inserts the log) so "completed without log" and duplicate logs cannot occur. | database + `STREAM` | M | Medium |
| P5 | Decide `progress_metrics`: drop it, or give it a real writer (for example clinician-entered assessments). Until then keep the portal off it. | database + portal | S–M | Low |
| P6 | One zone rule (Asia/Manila) in SQL views and both clients. | all | M | Low |
| P7 | If a ROM trend or Week/Month/All-Time view is wanted in the patient app, build it on P2. It does not exist today. | `STREAM` | M | Low |
| P8 | Plan frequency in `exercise_plans`, so adherence can mean something. | database + both | L | Medium |
| P9 | CI check that fails on `.from(...).insert(...)` columns missing from `database.types.ts` for variable payloads (the gap in §4h). | portal | S | Low |

---

## 8. Decisions

1. What exactly did you observe? (The symptom line in the brief is still the template.) Which patient, which screen on each side, which numbers?
2. Which definition of "session" is canonical: every row in any status (what the app does now), or completed only (what the Reports do)? This decides M2 option A vs B.
3. Which "score" is canonical: share of target reps (the app's bands) or `accuracy_score` (the portal's)? A patient-facing band that disagrees with the clinician's number will be noticed at the defense.
4. May the portal ROM chart use `session_logs.range_of_motion` (one point per completed session), and may Strength and Balance be dropped from the portal?
5. Time zone: fixed Asia/Manila for both clients, or viewer-local?
6. For the freeze: portal-only (M1–M5), or also the one-line completed-only filter in the Android app (M2 option B)?
7. Are `20261026_claim_unassigned_patient` and `20261014_revoke_execute...` applied? Run query C3. Do you want them applied before the demo, and which patient is the demo patient?
8. Can a real session be completed on a device before the demo, so there is completed data to show (and to verify M1)?
9. The Reports page: hide the report cards that do not deliver what their text promises, or leave them?
10. `progress_metrics` after the defense: drop it or give it a writer (P5)?
11. Is the freeze today? My clock says 2026-10-30. If it is, which of M1–M8 are in?
12. The portal working tree has uncommitted edits in `reportStore.ts`, `PatientProfileView.vue`, `ReportsView.vue`, `types/index.ts` (and others unrelated to this audit). Commit them first, or fold them into the next change?

---

## What I ran and did not run

Ran: file reads and `grep` across both repos; `git diff`, `git log`, `git status` (read-only); `npx vue-tsc --build --force` in `stream-frontend` (exit 0, no output; `git status` was unchanged afterwards, and a `--build` run may write `.tsbuildinfo` files under `node_modules`, which is untracked).

Did not run: any query against the live database (no credentials used; the anon key cannot see RLS-protected rows), the Android build or tests, the portal in a browser, or the app on a device. Everything about live row counts comes from `STREAM/docs/patient-stats-plan.md` (2026-10-14) and `stream-frontend/supabase/schema-snapshot.sql` (2026-10-14), and is 16 days old.

---

## Decisions recorded (after review)

| # | Answer |
|---|---|
| 1 | Symptom: **no sessions at all** (portal shows no sessions for a patient who has them in the app). Points to causes 4 (RLS, unassigned patient) and 3 (no completed data) in §6. Run C3, D and H2 first. |
| 2 | Session = **completed only**, in both clients. |
| 3 | Score = **reps ÷ target reps** (the app's bands), in both clients. |
| 6, 11 | Before the freeze: **portal only, M1–M5**. |

Open tension: with the app unchanged, the app still counts abandoned `in_progress`/`paused` rows (Decision 2 applies to Android as well). Until the one-line status filter is added to the Android Progress screen, the two clients will still disagree on the session count. Decisions 4, 5, 7–10 and 12 are unanswered. Nothing has been changed in either repo.

---

## Implemented (M1–M5, portal only, uncommitted)

- **New** `src/composables/sessionRules.ts`: one definition of a counted session (completed + `completed_at`), its newest log, score (log reps ÷ plan target reps, truncated, accuracy fallback only when the plan has no target, no log = unknown), ROM (log `range_of_motion` > 0) and the app's four bands.
- **M1/M2/M3** `PatientProfileView.vue`: ROM charts and the Progress tab now come from completed sessions' logs (Strength/Balance dropped, `fetchPatientProgress` no longer called); Sessions tab, Overview score chart and the note picker list completed sessions only; missing score, reps and ROM show a dash or "Not scored", never 0.
- **M1/M2/M4** `reportStore.ts`, `ReportsView.vue`: completed sessions only (filtered in the query); window is local whole days with an exclusive upper bound; score, ROM series, ROM change (same-exercise readings only), weekly buckets and exercise breakdown use the shared rules; `avg_accuracy` renamed `avg_score`; only the "Monthly progress summary" card is offered (the other three are flagged `available: false`).
- **M5** `DashboardView.vue`, `ReportsView.vue`, profile copy: "Sessions Today" counts sessions completed today; the fake `9:00 AM` row text is gone; table names removed from card copy; "Active care plans" relabelled "Active patients".
- Not changed: stored `patients.last_session` on the dashboard, Patients list and profile Snapshot; `patientStore.fetchPatientProgress` (now unused); the Android app; any database object.
