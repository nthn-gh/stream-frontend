# Patient record and history (Task 4, Step 2)

Date: 2026-12-05. Panel revision: "Patient records and history: therapists can view a patient's record, session history and progress over time."
Audit and decisions: `2026-12-05-audit-patient-record.md`. Option A for all three parts (locked by Nathan).

**Status: implemented in the working tree, NOT committed.** No migration, no DB change, no Android change. Not looked at by you yet; I looked at desktop renders only (details under Gates).

## What the therapist now sees

On the patient profile (`PatientProfileView.vue`):

**Sessions tab: "Session history" table** (`SessionHistoryTable.vue`, built on `AppTable`)
- Columns: Date, Exercise, Reps done / prescribed, Accuracy, ROM, Duration, Status. Newest first, 25 rows per page, Previous / Next and "Showing 1 to 25 of 60 sessions".
- Every session is listed, not only completed ones. A session that was started but not completed is a **"Not finished"** row with a dash in every measured column. It is never shown as 0%.
- Reps: from `session_logs.reps_completed` (the app never writes `sessions.reps_completed`), against sets x reps of the session's plan row: `27 / 30 reps (3 × 10)`. With no plan row found: `9 reps`.
- **Accuracy** (its own column, separate from the reps-based "Score" that stays on the Overview page):

| Situation | Shown | In the accuracy chart |
|---|---|---|
| Real value | `99%` (cut to a whole number like the app, never rounded up) | yes |
| Not finished | dash | no |
| 0 reps counted | `No reps counted` (never 0%) | no |
| The plan row has no ROM target (both limits empty or 0) | dash + "No ROM target set" | no |
| The plan row cannot be found (plan not loaded) | dash + "Plan target not found" | no |
| Finished but no log saved | dash + "No result saved" | no |

- ROM: exactly as recorded (`168.9 deg`); nothing is filtered.
- The ROM target is the plan's **current** target, not a copy from the day of the session (stated in the note and here).

**Progress tab: "Progress over time"** (`PatientProgressCharts.vue`)
- Exercise selector (default: the exercise with the most drawable sessions) and Period selector (All sessions, Last 7, 30, 90 days).
- Two **separate** Chart.js line charts: Accuracy (0 to 100) and Range of motion (degrees, from 0). One point per completed session, straight lines (no smoothing), x axis in session order (titled "one point per session, evenly spaced").
- A **table of the same sessions** under the charts (date, reps, accuracy, ROM; 0-rep and no-target sessions included with their reason), oldest first, as the accessible alternative.
- Chart accessibility: each chart's canvas carries a text description ("Accuracy line chart, 3 sessions: first 62% on Oct 26, 2026, latest 99% ...") and points to the table; axis titles carry the meaning (colour is not the only cue); tooltips show full date and reps.
- States: no completed sessions (no charts, one message); nothing in the chosen period (says so and suggests a longer one); one point ("Only one session with an accuracy so far: 99% on Dec 2, 2026. A trend needs at least two."); chart with nothing to draw (says why, with counts: "1 session had no ROM target set"); error (the page's existing "Unable to load this patient" with Retry).

**"How progress is measured"**: a collapsed note under both tabs (`ProgressMeasureNote.vue`). The wording lives in one file, **`src/content/progressMeasurement.ts`**, for Chapter 3 to quote. It covers Reps, Accuracy, ROM (the largest single movement seen in the session, one peak not an average, can include tracking spikes, shown as saved), the Overview "Score", and "Not finished". It claims only what the app measures (checked against `AccuracyScorer.kt` and `completeSession`).

## Files

New: `src/composables/sessionHistory.ts` (row building, rules, display text, pagination), `src/composables/progressSeries.ts` (exercise options, period filter, chart series, exclusion counts), `src/content/progressMeasurement.ts`, `src/components/history/{SessionHistoryTable,PatientProgressCharts,ProgressMeasureNote}.vue`, `e2e/patient-history.spec.ts`.
Edited: `src/views/PatientProfileView.vue` (the Sessions and Progress tab bodies replaced by the new components, one computed `historyRows`, imports; removed `romText`, `newestLog`, `scoreBand`, `sessionReps`, `STAT_UNKNOWN` which became unused), `src/stores/patientStore.ts` (one line: `created_at` added to the `session_logs` select so the newest log can be chosen), `e2e/mockBackend.ts` (a `sessions` / `sessionLogs` store and a GET handler that returns rows only to a verified, active therapist for their own patient).

## What I chose on the open questions (where you said use my recommendation)

| # | Question | Choice |
|---|---|---|
| 1 | Seed data | shown as-is, no labelling (your call 1) |
| 2 | 100 with no ROM target | dash + "No ROM target set", excluded from the chart (your call 2) |
| 3 | Prescribed reps | sets x reps (your call 3) |
| 4 | Reassignment | no portal logic; access follows `patients.therapist_id` through RLS, as audited |
| 5 | Not-finished rows | **all** non-completed rows are listed (in_progress, paused, or "completed" with no `completed_at`); no age cutoff. Today's developer test starts of `test.patient` will show as "Not finished" |
| 6 | ROM spikes | as recorded; the note says it can include tracking spikes (your call 4) |
| 7 | One task or two | one task |

Other choices of mine, so you can overrule them:
- **0 reps is checked before the ROM target** (a 0-rep session with no target shows "No reps counted").
- **0-rep sessions are left out of the ROM chart as well**, not only the accuracy chart. I read "exclude from charts" literally; their ROM is still in the tables. Say if you want the ROM point kept.
- Accuracy is cut to a whole percent (the app's rule), not rounded: 99.6 shows 99%.
- Times use Asia/Manila; the page says so. Page size 25, client-side (73 rows live).
- The table has no "Score" column: Reps done / prescribed covers it, and "Score" stays on Overview, defined in the note.
- Two extra accuracy states you did not name ("Plan target not found", "No result saved") so a missing plan row or log is never shown as a value.

## What the live data would show (read-only SQL mirror of the rules, not the portal) [LIVE]

73 sessions in v2: 34 would have an accuracy value and be charted (30 seeded + 4 app), **32 would show "No ROM target set" (30 seeded + 2 app)**, 6 "Not finished", 1 "No reps counted". So **half of the seeded sessions have no accuracy** because their plan rows carry no ROM window. For the demo, that means half the seeded accuracy history is not charted; the table explains why on every such row. If the panel needs to see accuracy for all of them, the fix is data (ROM targets on those plan rows), a separate decision. I did not run the portal against the live project.

## Gates (exact)

| Gate | Result | Label |
|---|---|---|
| `npm run build` (vue-tsc type-check + vite build) | passed (the existing >500 kB chunk warning is unchanged) | built |
| `npm run check:css` | passed | built |
| eslint, no `--fix`, on the changed and new files | **my files: 0 problems.** 9 `no-explicit-any` errors remain, all on lines I did not write (`patientStore.ts` x7, `PatientProfileView.vue` lines 706 and 733). `oxlint` reports 2 unused imports in `useTheme.ts`, also not mine | construction-verified |
| Playwright, mocked, whole suite | **43 passed** (8 new in `patient-history.spec.ts`, 35 existing) | [MOCK] |
| What the 8 new tests check | each accuracy case above, "Not finished" row with dashes, reps from the log with sets x reps, ROM as recorded, columns and no "Score" column, pagination (60 rows: 25 / 25 / 10, newest first, Previous disabled on page 1 and Next on the last), one session, empty history and an unfinished-only patient, exercise and period selectors, one-point and nothing-in-period states with their messages, chart descriptions and canvases, the table beside the charts, the collapsed note on both tabs, the error state with Retry | [MOCK] |
| Real browser look | desktop 1366 px renders of Sessions and Progress viewed in Chromium (scratch images, not in the repo) | looked at, not click-through-verified by you |
| Mobile width (390 px) | **not usable**: the portal shell (fixed sidebar) squeezes all content at phone width; the page was already desktop-only. My components switch to one column at 1080 px but the shell is outside this task | known limit |
| Real RLS, real data, loading skeleton, screen reader, keyboard walk-through, dark mode | not run | [NOT RUN] |
| Live (`test:live`) | not run | [NOT RUN] |

A real bug was found by the tests and fixed before this report: the Exercise select showed blank until the first choice (its model started empty).

Not proven by the mock: that the real policy returns these rows to the right therapist only ([LIVE] policy text was read in the audit; no second-therapist query was run).

## Commit notes (when you approve)

1. **A dependency on uncommitted work.** The new files import `src/composables/sessionRules.ts`, which is **untracked** (part of the older uncommitted work, with `patientStats.ts` changes, `types/index.ts` and the Sessions/Progress rewrite in `PatientProfileView.vue`). Task 4 cannot be committed alone and still build: that older work must be committed first, or together.
2. **`PatientProfileView.vue` cannot be split cleanly.** The two tab blocks I replaced were already rewritten by the older work, so against HEAD those hunks mix both. My own hunks are the import lines, the `historyRows` computed, the two tab bodies, and the removed unused symbols.
3. Cleanly mine (no one else's edits in them): `e2e/mockBackend.ts` (was clean before), `src/stores/patientStore.ts` (was clean before), and all the new files.
4. This report and the audit are untracked/new; `2026-12-05-exercise-demo.md` has the earlier uncommitted follow-up edit and is not part of this task.

## Android follow-ups (out of scope here; for the Week 3 accuracy-validation revision)

1. `AccuracyScorer` returns 100 when the plan has no ROM target.
2. A session with 0 counted reps is written with `accuracy_score = 0.0` (`averageAccuracy` starts at 0.0 and the column is non-null).
3. `range_of_motion` is one single-frame peak (`maxOf` over all frames), so tracking noise sets it (169 deg seen live).
4. `sessions.reps_completed` is never written (stays 0); `completeSession` updates only status, duration and `completed_at`.
5. (Found while tracing, not requested) `completeSession` is two writes, not one transaction: if the log insert fails after the session update, the session is `completed` with no log (the portal shows "No result saved").
6. (Still open from the demo task) the duplicate "Get into your starting position" text, `ExerciseSessionViewModel.kt:267`.

## Proposed vault entries (not written; waiting for your approval)

**D-012 · 2026-12-05 · Patient history and progress read only what the app saved, with explicit "no result" states**
- Decision: The patient profile shows a paginated session-history table (every session, "Not finished" for unfinished ones) and two separate per-exercise line charts (accuracy, range of motion) with an exercise selector, a period filter and a data table. Reps come from `session_logs.reps_completed` and are shown against sets x reps of the plan row. Accuracy is `session_logs.accuracy_score` and is shown only for a finished session with at least one counted rep and a plan ROM target; otherwise the cell says why ("No reps counted", "No ROM target set") and the session is left out of the charts. ROM is shown as recorded. Target figures are the plan's current values, not a snapshot. The explanation is a collapsed "How progress is measured" note whose wording lives in `src/content/progressMeasurement.ts`.
- Why: The panel asked for records, history and progress over time. The app writes 100 when there is no ROM target, 0.0 when no rep was counted, and one single-frame ROM peak, so a bare number would mislead a clinician. Showing the reason is honest and keeps the rule that no screen implies accuracy it does not have.
- Rejected: one dual-axis chart (misleading); mixing exercises on one line; showing 100 or 0% as-is; filtering ROM peaks silently; server-side pagination (73 rows).
- Status: implemented, uncommitted, mocked-test and build verified; not seen by Nathan on a device or against live data. Depends on the uncommitted `sessionRules.ts`.

**L-012 · Seeded vs real rows can be separated by recomputing the seed's id formula**
- Symptom: Live `sessions` mixed 60 seeded rows with 7 app rows and nothing marked which was which; one seed file's formula did not match, the other's did.
- Root cause: Seeds build ids as `md5('stream-demo:session:<n>:<i>')::uuid`; two seed files in the repo use different prefixes.
- Fix: Recompute each seed's formula over the live ids (`count(*) filter (where id = md5(...)::uuid)`); 60 of 60 matched `stream-v2/supabase/seed_demo.sql`.
- Rule: Before quoting any number from a demo database, identify seeded rows by their id formula (L-003), and say how many rows are real.

**L-013 · vue-chartjs already puts `role="img"` on the canvas**
- Symptom: A wrapper `role="img"` plus the canvas's own made two images for one chart.
- Fix: Pass `:aria-label` straight to the `<Line>` component; no wrapper role.
- Rule: Give each chart a text description and a table of the same numbers.

**L-014 · A task that imports an untracked file cannot be committed alone**
- Symptom: Task 4's new files import `composables/sessionRules.ts`, which is untracked (older uncommitted work).
- Rule: Before starting on top of uncommitted work, note which files depend on it and commit the older work first (or together), so each commit builds.

STOP: waiting for your review and for `approved: commit`. Nothing was committed or staged.
