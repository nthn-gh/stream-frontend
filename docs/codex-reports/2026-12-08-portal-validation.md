# Portal rule-check status — 2026-12-08

## Result

Implemented the portal side of Option B on `standardize-reports`. No commit, push, migration, merge, or live read. Evidence for the behavior is [MOCK]; RLS and live database reads are [NOT RUN]. The Android implementation is separate and its commit is pending.

## Changes by file

- `src/stores/patientStore.ts` — selects `validation_status` and `validation_reason` with session logs. If the live schema lacks either column, retries the previous projection for that specific missing-column error; other fetch errors still surface.
- `src/services/database.types.ts` — adds both nullable fields to `session_logs` Row and optional nullable Insert/Update types. Old rows can remain null.
- `src/composables/sessionRules.ts` — exposes the optional fields to the history rule type. `sessionScore` and rep-goal completion are unchanged.
- `src/composables/sessionHistory.ts` — applies the existing D-012 finished/reps/current ROM target/score checks first. A new `supported`/`ok` result retains the numeric score; `limited`, `unavailable`, or an inconsistent saved pair shows a reason instead. Both-null legacy rows retain D-012 numeric behavior with a “Not assessed” note. One reason-label map supplies table and chart explanations.
- `src/composables/progressSeries.ts` — excludes rows without a numeric accuracy value from the accuracy chart and explains rule-check exclusions in its empty state. The raw ROM series is unchanged.
- `src/content/progressMeasurement.ts` — explains that the score compares movement size with the plan ROM target and that rule checks support reading it; neither is clinical form accuracy.
- `e2e/mockBackend.ts` — simulates the old schema’s missing-column response and legacy query result.
- `e2e/patient-history.spec.ts` — covers supported, limited, unavailable, legacy-null, missing-log, missing-target, zero-rep, chart-exclusion, and old-schema fallback behavior.
- `docs/codex-reports/2026-12-08-portal-validation.md` — this report.

## Deviations and scope

- **Contract:** none. D-012 eligibility still runs before the saved-status gate. Overview/report `sessionScore` and rep-goal completion were not changed.
- **Rollout handling:** the store retries its original select only when PostgREST reports one of the two absent validation columns. The mocked backend proves this path [MOCK]; the live schema and RLS remain [NOT RUN]. No SQL or migration file was written or applied.
- **Test infrastructure:** no unit-test suite covers these portal composables; the project's mocked Playwright suite exercises the store, table, and charts end to end.
- **Existing workspace changes:** preflight found modified `docs/codex-reports/2026-12-05-exercise-demo.md` and untracked `stream-v2/docs/`. Neither was touched or included below.

## Verification gates

| Gate | Result |
| --- | --- |
| `npm run type-check` | Passed. |
| `npm run build` | Passed. |
| `npm run lint` | Failed on pre-existing lint debt: two unused imports in `src/composables/useTheme.ts` (Oxlint), then 28 existing ESLint errors across stores and views. A temporary import cleanup was reverted; `useTheme.ts` is clean. No lint failure was introduced in the requested changes. |
| `npm run test:e2e` | Passed on first cold run: 46/46 mocked Chromium tests, including three new cases. The known admin cold-run flake did not appear, so no rerun was needed. [MOCK] |
| `git diff --check` | Passed. Added-line secret scan found no candidate secrets. |
| Construction trace | `patientStore.fetchPatientSessions` selects logs → `PatientProfileView` calls `buildHistoryRows` → `sessionHistory.accuracyFor` applies D-012 checks then status → `SessionHistoryTable` and `PatientProgressCharts` render `accuracyText`/`accuracyNote` → `progressSeries.accuracyPoints` includes only numeric values. `sessionRules.sessionScore` is unchanged. |
| Live DB, RLS, device | [NOT RUN]. Mocked tests do not prove RLS or live reads. |

## STOP conditions

Clean: no requested source outside portal `src`, `e2e`, or `docs` changed; no D-012 eligibility change; no candidate secret in the diff. The baseline lint failure is reported above and was not treated as a change to unrelated files.

## Exact proposed Git stage list

1. `src/stores/patientStore.ts`
2. `src/services/database.types.ts`
3. `src/composables/sessionRules.ts`
4. `src/composables/sessionHistory.ts`
5. `src/composables/progressSeries.ts`
6. `src/content/progressMeasurement.ts`
7. `e2e/mockBackend.ts`
8. `e2e/patient-history.spec.ts`
9. `docs/codex-reports/2026-12-08-portal-validation.md`

Nothing was staged. The pre-existing dirty report and `stream-v2/docs/` are excluded.

## Nathan's manual checks

After Claude applies and live-verifies the additive database change, open an assigned patient's Sessions and Progress tabs with a new supported log, a limited/unavailable log, and an older null-status log. Confirm the score and chart include only supported and legacy eligible values; the older value says “Not assessed”; the limited/unavailable row explains its reason; raw ROM still appears. Check a current plan without a ROM target and a missing log. Claude must separately verify live column access and therapist RLS. Do not merge to `main` as part of this gate.

## Vault notes

- D-012 portal history now uses the saved Option B rule-check fields after its existing eligibility checks; older rows keep their previous score display with “Not assessed.”
- The rollout query has a specific old-schema fallback. Mocked tests passed 46/46; live schema and RLS are pending Claude's verification.
- Lint remains blocked by baseline Oxlint/ESLint errors outside this change; record separately if Nathan wants a lint cleanup.
- No portal commit or deploy occurred. Android commit and the single paired phone test remain pending.
