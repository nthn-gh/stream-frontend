# Audit: patient record, session history, progress over time (Task 4, Step 1)

Date: 2026-12-05. Read-only. No code, no DB change, nothing committed.
Panel requirement: "Patient records and history: therapists can view a patient's record, session history and progress over time."

## Gates (what was and was not done)

| Gate | Result | Label |
|---|---|---|
| Vault (`AGENTS.md`, `_index.md`, `rules.md`, `decisions.md`, `lessons.md`, the "Next" section of the week-1 log) | **NOT READ.** `D:\Projects\Nathan's Brain\` is outside this session's allowed directories (`blockReadsOutsideWorkingDirectories`), so every read was refused and I did not work around it. Locked decisions and L-003 were not checked against the vault text. The L-003 comparison below was done from the code and live rows instead. | [NOT RUN] |
| Portal source read in full: `PatientProfileView.vue`, `composables/patientStats.ts`, `composables/sessionRules.ts`; `patientStore.fetchPatientSessions`; `AppTable.vue` props | done | construction-verified (read, not run) |
| Android write path: `SessionRepository.completeSession`, `ExerciseSessionViewModel` (scoring, completion), `AccuracyScorer.kt` | done | construction-verified |
| Live data, project `nthn-gh-STREAM-v2` (read-only `SELECT` on `pg_policies`, `sessions`, `session_logs`, `patients`) | done 2026-12-05 | [LIVE] |
| RLS read from the v2 baseline migration and from live `pg_policies` (identical) | done | [LIVE] + construction-verified |
| RLS tested as two different therapists | not done (only one therapist owns patients; see section 3) | [NOT RUN] |
| Portal run, screens looked at, tests | not run (audit only) | [NOT RUN] |

## 1. What already exists (so nothing is rebuilt)

`src/views/PatientProfileView.vue` (one 1,150-line file, five tabs) already has most of the record:

| Panel need | Exists? | Where / what | Gap |
|---|---|---|---|
| Patient record (name, email, status, condition, age, enrolled, last session) | Done | header card + Overview "Patient Snapshot" | none for the record itself |
| Stroke type | Done | Overview, with "Edit stroke type" modal (`StrokeTypeFields`) | its uncommitted edits belong to another task |
| Assigned exercises | Done | Overview "Active Plan Exercises"; "Exercise Plans" tab with demo thumbnails, sets x reps, ROM window | none |
| Clinical notes | Done | "Clinical Notes" tab + modal | out of scope |
| Session history | **Partial** | "Sessions" tab: a **card list**, completed sessions only, newest first, with date, duration, "Reps N", score %, band badge, ROM, the last coaching sentence | not a table; no accuracy column; no prescribed reps; no status; no pagination (fetches all rows, renders all); in-progress sessions are filtered out entirely (so "Not finished" cannot show) |
| Progress over time | **Partial** | Overview "ROM Progress" line chart; Overview "Recent Session Scores" bar chart (last 6); "Progress" tab: the same ROM line + a Date/Exercise/ROM/Score table | one ROM line that **mixes exercises** (tooltip names the exercise); no accuracy line; no per-exercise split; no date-range filter; no one-session state (a single point draws as a lone dot); chart has no text alternative other than the table below it (the table exists only on the Progress tab); colours: hex fallbacks and an `rgba(37,99,235,.12)` literal in the script |
| "How progress is measured" note | **Missing** | nothing | new |
| Patient stats (sessions, average) | Hidden on purpose | `PATIENT_STATS_SHOWN = false` in `composables/patientStats.ts` (stored columns are stale; the `patient_stats` view does not exist, confirmed: no stats view in `public`) | leave off; compute from the sessions we already fetch if wanted |

Reusable pieces that already exist: `composables/sessionRules.ts` (counted-session rule, newest-log rule, score, ROM, date, band, averages), `AppTable.vue` (scroll region, visually hidden caption, `th scope="col"`), `AppTabs.vue`, `AppBadge`, `AppSkeleton`, `AppCard`, `PageHeader`, `chart.js ^4.5.1` + `vue-chartjs ^5.3.3`, `resolveToken()` for design-token colours.

Two things in the existing code the next step must respect:
- **The portal's "Score" is not `accuracy_score`.** `sessionScore()` returns *reps done / prescribed reps*, and uses `accuracy_score` only as a fallback when the plan has no target. The panel wants accuracy and ROM, so accuracy needs its own column and its own name, or the clinician will read "Score" as accuracy.
- The existing `.metrics-row` grid is `1.3fr repeat(4, 1fr)` but the header has only 4 columns (layout mismatch). Replacing it with `AppTable` removes the problem.

## 2. Real vs seeded data (L-003) and what the Android app writes

### Which rows are seeded (live, 2026-12-05) [LIVE]

The seed script is `stream-v2/supabase/seed_demo.sql`. It builds ids as `md5('stream-demo:session:<patient n>:<i>')::uuid`. I recomputed that formula against the live table:

| Group | Sessions | Logs | Patients | Dates | How identified |
|---|---|---|---|---|---|
| **Seeded** (`stream-v2/supabase/seed_demo.sql`) | **60 completed** | 60 | 9 demo patients (`demo.patient01..10@example.com`, no session for 09) | 2026-10-28 to 2026-11-16 | all 60 ids equal the seed's md5 formula (60 of 60) |
| **Not seeded**, app-style timestamps | **7 completed + 6 in_progress** | 7 (none for the in_progress) | 3 (`demo.patient01`, `test.patient`, one more) | 2026-11-17 to 2026-12-05 | ids are random UUIDs; timestamps have microseconds |

Notes on the second group (honest limits):
- Their provenance is by evidence, not proof. At least 5 of the 7 have float ROM values (e.g. 153.787...) that only the pose pipeline produces. The 2026-11-17 `demo.patient01` row has round values (accuracy 92.0, ROM 124.0, reps 10) and a microsecond timestamp: it may be a hand-inserted test row. I did not verify that.
- 4 of the 6 `in_progress` rows are `test.patient` sessions started today (2026-12-05 04:24 to 04:29): abandoned starts from developer testing.
- Patient ids do not match the `supabase/seed_demo.sql` ("stream-demo-v2") formula, and no session id does either: that newer seed was never run against this database.

Consequences for any chart or number shown to the panel: **about 90% of the completed history is synthetic** (60 of 67), and the seeded rows look nothing like real app rows:

| | Seeded (60) | App (7) |
|---|---|---|
| ROM (degrees) | 57 to 132, rising smoothly | 93 to 169, noisy |
| Accuracy | 55-ish distinct smooth values, none above 99 | 0.0, 92.0, 99.1, 99.6, 100.0, 100.0, (one more) |
| `sessions.reps_completed` | filled (8 to 12) | **0 on 5 of 7** (see below) |
| ROM target in the plan (`plan_exercises.rom_*`) | none on 30 of the 60 | none on 2 of the 7 |

(The task brief says "only 2 equal 100"; I count the same: 2 of the 67 logs.) Anything the panel sees today is mostly seed. Chapter 3 must not quote these numbers as patient results; "live data only" is satisfied by the code path, not by the content. See open question 1.

### What the Android app writes (trace) [construction-verified, rows confirm it]

Written **once**, when the patient taps Finish (`ExerciseSessionViewModel.completeSession` -> `SessionRepository.completeSession`), in two statements:

1. `UPDATE sessions SET status='completed', duration_seconds, completed_at WHERE id` (the row was created `in_progress` at start). **`sessions.reps_completed` is not written** (the body has only status, duration, completed_at), so it stays 0 on every app session. Confirmed live: 5 of 7 app sessions have `sessions.reps_completed = 0` while their log has 10, 10, 27, 10, 0. **The history must read reps from `session_logs.reps_completed`** (as `sessionRules.ts` already does), never `sessions.reps_completed`.
2. `INSERT session_logs (reps_completed, accuracy_score, range_of_motion, notes, created_at)`. Not atomic with step 1: if step 2 fails after step 1 the session is `completed` with **no log** (rows like that would show as "no data", not as 0).

| Column | Unit and meaning | Detail |
|---|---|---|
| `accuracy_score` | **0 to 100, a percent-like score** (not a fraction). The **mean of per-rep scores** over the session. | `AccuracyScorer.score(excursion, romMin, romMax)` is run **once per completed rep** on that rep's peak excursion. Inside the therapist's ROM window: 90 to 100 (rises toward the top of the window). Below the minimum: `excursion / min x 100`, capped at 99. Above the maximum: 100 minus an overshoot penalty, floor 60. **No ROM target set (min and max both empty or 0): always 100** ("Good control"). |
| `range_of_motion` | **Degrees**. The **single largest excursion (angle change from the calibrated start posture) seen in any frame** of the whole session, not a per-rep average. | `maxOf(previous, result.excursion)` on every frame. Null if never above 0. One tracking glitch or a big arm swing sets it for the whole session. 169 degrees recorded live is above a normal elbow-flexion range, which suggests peak-noise inflation (not confirmed). |
| `reps_completed` | Count at Finish. | Can exceed the plan's reps (27 on a plan of 10 reps x 3 sets); see question 3. |
| `notes` | The **last coaching sentence** the counter produced, in English, e.g. "Move your full arm into frame" (`state.feedbackText`). | Not a clinician note and not a summary; often unrelated to how the session went. |

### Known gaps confirmed (these change what the screen may claim)

1. **100 when no ROM target** (the gap you named): confirmed in `AccuracyScorer`. Live: both `test.patient` sessions are 100.0 exactly and their ROM is 143 and 167 degrees. A 100 therefore means "no target to miss" for plans without a ROM window, not "perfect form". `plan_exercises` rows with no ROM min/max: 30 of 60 seeded sessions and 2 of 7 app sessions.
2. **Accuracy 0.0 means "no rep was scored"**, not "all reps were bad". `averageAccuracy` starts at 0.0 and the column is non-null, so a session with 0 reps is written as `accuracy_score = 0`. Live: `demo.patient01` 2026-11-25 02:09 has 0 reps, accuracy 0.0, ROM 169. `scoredAccuracy()` in `sessionRules.ts` treats 0 as "not scored" only when ROM is also null; here ROM is 169, so it would be shown as **0%**. The display rule needs `reps_completed = 0` as well.
3. **No therapist-visible "unit" marker** on either column: the scale is only in the code. The "how it is measured" note must state it.
4. Seeded accuracy is a 0 to 100 score too, so the units are consistent between seed and app.

## 3. RLS: what a therapist can read [LIVE] (live `pg_policies` equals the baseline migration)

- `sessions_select`: `patient_id IN (SELECT p.id FROM patients p)`. It has no therapist check of its own; it relies on the `patients` SELECT policy filtering `p`.
- `session_logs_select`: `session_id IN (SELECT s.id FROM sessions s)`. Same chaining.
- `patients_select`: `user_id = auth.uid() OR therapist_id = current_therapist_id()`.

So a therapist reads sessions and logs **only for patients whose `patients.therapist_id` is that therapist right now**; a patient reads their own. `session_logs` is read-only for therapists (INSERT only for the owning patient). Therapists cannot UPDATE sessions (update policy is patient-only).

After reassignment (`patients.therapist_id` changes): access follows the current owner at query time. The old therapist loses **all** of that patient's history immediately (past sessions included), the new therapist sees all of it from the first day, and nothing is copied or archived per therapist. That is probably right for continuity of care, but it means the record is "the patient's", not "the therapist's"; confirm that is intended (question 4).

Not verified: I did not execute a query as a second therapist (live has 11 patients, all owned by one therapist; 2 therapist profiles exist). The conclusion is from the policy text, which is unambiguous, but an isolation test would be needed to call it tested. The store also asks for `therapist_id IS NULL` patients (`fetchPatients`); RLS returns none of them to a therapist.

## 4. Options

### 4a. Session history table (date, exercise, reps done vs prescribed, accuracy, ROM, duration, status; newest first; paginated; in-progress = "Not finished", never 0%)

| Option | What | Effort | Risk |
|---|---|---|---|
| **A (recommend)** | New `SessionHistoryTable.vue` on the Sessions tab, built on `AppTable` (caption, scoped headers, scroll region). Client-side pagination (25 per page) over rows the store already fetches, plus `composables/sessionHistory.ts` (pure functions: row model, status, accuracy display rule, page slicing) with unit tests. Include `in_progress` and `paused` rows as "Not finished" (dash for every metric); completed rows show reps from the newest log, "10 / 10" (done / prescribed), accuracy %, ROM degrees, duration. Add `started_at, completed_at, duration_seconds, status` to what is already selected; no new query. | Medium (1 new component, 1 composable, tests; edit one tab of `PatientProfileView.vue`) | Low. Reads only. Largest risk: `PatientProfileView.vue` has another task's uncommitted edits, so changes must be staged by hunk. |
| B | Same table, **server-side** pagination (`range()`, `count: 'exact'`) | Medium-high | Low data risk, but filters the chart and the table from two sources; 73 rows total today do not need it. |
| C | Keep the card list, add columns | Low | Poor: not scannable by a clinician; fails "table-first" |

Recommendation: **A.** Rows needing care: (a) accuracy shown as a whole percent only when `reps_completed > 0` and the log exists, else a dash (fixes known gap 2); (b) accuracy with no ROM target in the plan shown with a small "no ROM target" marker rather than a bare 100 (known gap 1; needs a join to `plan_exercises` that the profile page already loads); (c) "Not finished" as a text badge plus the dash, so it never reads as 0; (d) the 6 in-progress rows are mostly developer test starts, so in the live data they would dominate the newest rows of `test.patient` (see question 5).

### 4b. Progress over time (per-exercise line chart of accuracy and ROM, one point per completed session, date-range filter, empty and one-session states)

| Option | What | Effort | Risk |
|---|---|---|---|
| **A (recommend)** | New `PatientProgressChart.vue` on the Progress tab: an exercise `<select>` (default = exercise with most completed sessions), a date-range control (7 / 30 / 90 days / all, `<select>`, not a date picker), **two separate small charts** (accuracy 0 to 100, ROM in degrees) so the two scales are not drawn on one axis, **points with different marker shapes plus direct text labels on the last point and a visible data table** (the existing `AppTable`) as the accessible alternative; one-session state shows the single value as text plus a lone labelled point; empty state explains why. Colours from tokens via `resolveToken` (no hex, no Tailwind defaults). Replaces the mixed-exercise ROM line on the Progress tab; the Overview thumbnails stay as they are. Pure filter/series code in `composables/progressSeries.ts` with unit tests. | Medium | Low. Needs a dataviz rule check (zero-based accuracy axis 0 to 100, no smoothing/`tension` that invents values between points; the current chart uses `tension: 0.3` and `fill`). |
| B | One chart, two Y axes (accuracy left, ROM right) | Medium | Dual axes mislead (they let any two trends be made to "cross"); worse for colour-blind and screen-reader users. Not recommended. |
| C | Extend the existing mixed ROM line with an accuracy dataset | Low | Mixes exercises (different movements are not comparable, `romChange()` already refuses to subtract them). Not recommended. |

Recommendation: **A.** Date filter applies to both the chart and (optionally) the table; default "All" so a short history is not hidden.

### 4c. "How progress is measured" note

| Option | What | Effort | Risk |
|---|---|---|---|
| **A (recommend)** | A short collapsible `<details>` block (open by default for the first visit is not needed; closed, with a visible summary) under the chart and table, 4 plain-language lines taken from section 2: Accuracy (0 to 100, mean of per-rep scores, 100 when no ROM target is set, 0 means no rep was scored); ROM (degrees, largest movement from the start position seen in the session, not an average); Reps (done / prescribed from the plan); "Not finished" (started, never completed). Text lives in one constants module so Chapter 3 can quote it verbatim. | Low | Low. The wording must be correct, which depends on the open questions below (especially 1 and 2). |
| B | Tooltip/info icon only | Low | Hidden from keyboard and touch users; not quotable |
| C | Separate help page | Medium | Out of context; not read |

Recommendation: **A.**

### Overall

All three together are one task of roughly 2 new components, 2 composables, tests, and edits to the Sessions and Progress tabs of `PatientProfileView.vue`. Reads only, no migration, no DB change. Suggested split: (1) table + note, (2) chart.

## 5. Open questions for you

1. **Seeded rows dominate (60 of 67 completed).** For the panel, do you want the seed shown as-is (it is the demo), clearly **labelled "demo data"** in the portal (e.g. a badge for `demo.patientNN@example.com` patients), or hidden? Chapter 3 should quote real-device sessions only (7 completed, 3 patients), if any numbers are quoted at all.
2. **"100 when no ROM target."** Show it as-is with a "no ROM target" marker (my recommendation), show a dash instead, or fix the scorer first (Android change, separate task)? This decides the wording of the measurement note.
3. **Prescribed reps = what?** The plan has sets and reps (e.g. 3 x 10). The app logged 27 reps on a 3 x 10 plan; the portal today compares against the per-set number (10), which gives 270% (capped to 100). Should "prescribed" be `sets x reps` (30) or `reps` (10)? I need the intended meaning before showing "27 / 30" or "27 / 10".
4. **After reassignment** the old therapist loses the patient's whole history immediately. Confirm that is the wanted behaviour (my reading of the panel text: yes).
5. **Not finished rows**: show every `in_progress` and `paused` row, or only those older than one day (to avoid today's developer test starts reading as "not finished")? Live: 6 in_progress rows, 4 from `test.patient` today.
6. **ROM peak noise** (one frame sets the session's ROM, 169 degrees seen). Show the value as stored with the note saying "largest movement seen", or flag values above a plausible limit (needs a clinical limit from you)?
7. **Scope split.** One task (table + chart + note) or two (table + note first)?
8. **Vault.** I could not read it. If you add `D:\Projects\Nathan's Brain` as an allowed directory (`/add-dir`), I will read the five vault files and amend this report with any locked decision or L-003 detail that changes the options above, before you decide.

## Not touched

STREAM (Android, including its uncommitted demo-placement work), the database, every portal source file, and the other uncommitted portal edits (`PatientProfileView.vue`, `types/index.ts`, `reportStore.ts`, and the rest). This report is the only file written (new, untracked).

Waiting for your decision.
