# Portal rule-check validation and sampled replay — 2026-12-10

## Result and preflight

[TEST] Finished the replay implementation on top of the intentionally uncommitted Option B validation work. No commit, push, stash, reset, migration, Supabase command, or database query was made.

- [TEST] Branch: `standardize-reports` — passed.
- [TEST] The migration file history includes `0af7943` — passed.
- [TEST] Initial `git status --porcelain` contained only the permitted paths — passed. The previous copy of this report was read before changes; its path audit was reused.
- [TEST] The existing validation display, accuracy gate, progress exclusion text, Overview rep-goal score, and `patientStore.ts` old-schema fallback were left as found.

## Replay changes made in this run

| Path | Replay change |
| --- | --- |
| `src/components/history/SessionHistoryTable.vue` | Replay-only hunk: uses shared replay copy for the column/action and the no-replay cell; preserves validation cells. |
| `src/views/PatientProfileView.vue` | Replay-only hunks: uses shared copy for modal/list retry, and closes the modal on patient-route change; preserves all validation and Overview behavior. |
| `src/services/database.types.ts` | Replay-only hunk: documents the existing hand-written `session_replays` type until the live schema can regenerate types; leaves `session_logs` validation fields intact. |
| `src/components/history/SessionReplayPlayer.vue` | Completed the existing partial player: 3:4 SVG, stored coordinate orientation, eight joints/eight bones, low-confidence styling, interpolated time playback, 0.5×/1×/2×, Play/Pause, restart, sample steps, scrubber, expiry, summary, reduced-motion cue, and distinct states. |
| `src/services/sessionReplay.ts` | Completed the existing partial queries: IDs only in the list, one `session_id` payload query with `maybeSingle` on open, typed outcome states, schema-cache handling, and decoder use. |
| `src/composables/sessionReplayFrames.ts` | New pure decoder, bounds checks, `LOW_VISIBILITY = 128`, time-to-sample lookup, and linear interpolation. |
| `src/content/sessionReplay.ts` | New single source for replay UI wording, including required disclosure, clinical caveat, state text, controls, expiry, legend, and summary. |
| `e2e/patient-history.spec.ts` | Replay-only fixture/test hunks: corrected metadata, replaced the two partial replay tests, added no-row, unreadable, retry, PGRST205, keyboard, reduced-motion, phone-width, and CSS 200% zoom cases. The validation tests were not changed. |
| `tests/sessionReplayFrames.test.ts` | New decoder, threshold, interpolation, and time mapping unit tests. |
| `docs/codex-reports/2026-12-08-replay-portal.md` | Overwritten with this single final report. |

`e2e/mockBackend.ts` already contained the replay route and validation simulation before this run; it was used unchanged. The other validation-only paths and `docs/codex-reports/2026-12-08-portal-validation.md` were also used unchanged. They belong in the combined commit below.

## Decisions and contract check

- [TEST] The history list reads only `session_id`; it never selects `payload`. Opening the modal makes one `session_id`/`maybeSingle` payload query. Closing the modal unmounts the player, cancels animation, and clears its in-memory replay. No replay URL parameter, persistent storage, payload logging, or export control was added.
- [TEST] The pure decoder rejects a non-array frame payload, wrong frame length/count, non-integers, out-of-range coordinates/visibility/time, decreasing time, excess duration, and excess bytes. It returns no partial frames on error.
- [TEST] The Android `SessionReplayRecorder.kt`, its `SessionReplayRecorderTest.kt`, and the save call were read. They confirm 25 integers per frame, joint order 11/12/13/14/15/16/23/24, 0..1000 coordinates, 0..255 visibility, 300 frames, 60 seconds, and 64 KiB. **Shape mismatch:** Android serializes the database payload as `{ "frames": [...] }`, while the task describes a top-level array. The fetch boundary accepts only a top-level array or that exact one-key Android wrapper, then passes the array to the strict pure decoder. This lets the portal read the app's actual saved shape without weakening the decoder's non-array test.
- [TEST] `PGRST205` and `42P01` produce a quiet empty replay-ID list and the player's “Replay isn't available yet.” state. A genuinely absent row produces no error. Other request failures offer Retry.
- [TEST] AppModal supplies focus trapping, Escape, and focus return. The replay controls use 44px targets and existing focus tokens. The visible copy uses `--text-secondary` on the card background: calculated light contrast 10.31:1 and dark contrast 9.85:1. The SVG uses coordinates as stored, with no mirror transform.
- [TEST] The portal says “Visible until {date}”; it makes no unverified purge claim.

## Verification gates

| Gate | Evidence and exact result |
| --- | --- |
| Type-check, `npm run type-check` | [TEST] 1 final run passed, 0 errors. |
| Production build, `npm run build` | [TEST] 1 final run passed, 0 errors; Vite emitted an existing large-chunk warning. |
| Unit, `node --test-isolation=none --test tests/sessionReplayFrames.test.ts` | [TEST] 17 passed, 0 failed. Standard Node test isolation could not spawn inside the sandbox (`EPERM`), so the non-spawning mode was used. |
| Full mocked Playwright, `npm run test:e2e` | [MOCK] Final run: 55 passed, 0 failed. This includes all existing validation tests and 9 replay cases. An earlier full run had 54 passed/1 failed because the PGRST205 test assigned its mock error after a request could start; the test was made deterministic and the full suite passed. |
| Read-only lint, Oxlint then ESLint without `--fix` | [TEST] Oxlint: 2 existing errors in `useTheme.ts`. ESLint: 28 existing errors. Touched replay files add **0 new lint errors** versus HEAD; the two `PatientProfileView.vue` `any` errors are also present in its HEAD version. |
| `git diff --check` | [TEST] Passed, 0 whitespace errors. |
| Live database, RLS, expiry/purge behavior | [NOT RUN] 0 checks. The replay migration is not applied to the live database; mocks do not prove RLS. |
| Real phone recording, left/right orientation and camera aspect ratio | [NOT RUN] 0 checks. The SVG uses the stored coordinates in a 3:4 box; compare it with a real recording before treating orientation or proportions as confirmed. |
| Native browser zoom, screen reader, physical phone | [NOT RUN] 0 checks. [MOCK] CSS 200% zoom and 360px modal layout passed. The patient page already had horizontal overflow at 360px before opening replay; replay did not increase it and its modal itself had no horizontal overflow. |

## Nathan's manual checks

After the migration is applied by its owner, check a consented replay with an assigned, verified-active therapist; an expired/missing replay; and a therapist without assignment. Check the real phone's left/right orientation and proportions, native 200% browser zoom, screen reader announcements, and keyboard focus return. These are still [NOT RUN] against real data and devices.

## Exact paths for the one combined portal commit

```text
docs/codex-reports/2026-12-08-portal-validation.md
docs/codex-reports/2026-12-08-replay-portal.md
e2e/mockBackend.ts
e2e/patient-history.spec.ts
src/components/history/SessionHistoryTable.vue
src/components/history/SessionReplayPlayer.vue
src/composables/progressSeries.ts
src/composables/sessionHistory.ts
src/composables/sessionReplayFrames.ts
src/composables/sessionRules.ts
src/content/progressMeasurement.ts
src/content/sessionReplay.ts
src/services/database.types.ts
src/services/sessionReplay.ts
src/stores/patientStore.ts
src/views/PatientProfileView.vue
tests/sessionReplayFrames.test.ts
```

Exclude `docs/codex-reports/2026-12-05-exercise-demo.md` and `stream-v2/docs/`. Nothing was staged or committed.

Ready-to-use commit message body:

```text
Portal: show saved rule-check status and consented skeleton replay

Use validation_status and validation_reason to qualify session accuracy, explain limited results, and mark legacy rows Not assessed while preserving the old-schema fallback and D-012 progress rules.

Add on-demand session replay in patient history. Validate bounded skeleton samples, render accessible interpolated playback with confidence cues and plain-language states, and cover the behavior with unit and mocked portal tests. Live replay RLS and real-phone orientation remain to be checked after the database migration is applied.
```

## Vault notes

- Decision: combine the existing uncommitted validation work and completed replay work in one portal commit; no validation behavior was changed in this run.
- Lesson: Android persists `{ "frames": [...] }`; the task's top-level-array description differed. The fetch boundary handles the exact Android wrapper, while the pure decoder stays array-only.
- Test lesson: set a one-shot mock failure before starting the request; the earlier PGRST205 test raced the first payload fetch.
- Status: built and mocked click-through-verified, 55/55 e2e and 17/17 unit; live database and real phone checks remain pending.
- Follow-up: check real orientation/aspect ratio, native zoom, and live assigned-therapist RLS after the migration is applied.
