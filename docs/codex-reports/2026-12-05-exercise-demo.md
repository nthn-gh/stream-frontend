# Task 3: exercise demo GIF (Elbow Flexion only)

Date: 2026-12-05. Follows `2026-12-05-audit-exercise-demo.md` and your locked decisions (session demo in the control panel; null `demo_url` shows nothing on the session screen and "Demo coming soon" on the details screen; one-time online Gradle sync; dashboard upload; pause via Animatable).

**Status after review (2026-12-05):** the migration was applied to v2 by Claude (chat) and live-verified; remote version `20261205031423` (the local file was renamed to match). Nathan uploaded the GIF and the public URL loads. Nathan ran the phone tests; **the pause result (holds the frame / jumps to frame 1) was not reported** (the field was left as a placeholder), so it is recorded as not yet known. The three deviations are accepted. The 5 snapshot failures are proven pre-existing (see below). Commits follow `approved: commit`.

Original state when this report was first written: nothing committed, nothing staged, migration not applied, nothing uploaded.

## STOP status: clean

- No session-related table changed (`sessions`, `session_logs` untouched). The only table change is `exercises.demo_url` (nullable).
- The migration rewrites no rows: `ADD COLUMN` nullable (metadata only) plus one `UPDATE` on the Elbow Flexion row, NULL -> value.
- Files outside the two named screens were all within your approvals (ViewModel, `build.gradle.kts`, `types/index.ts`, `PatientProfileView.vue`) or are the data-path files from audit A2 (model, mapping, store select). Full list below.
- `video_url` and `thumbnail_url`: untouched (no column, query, UI or text change; the three existing "Demo video available" notices are unchanged).

## Changes by file

### Database (applied to v2 as 20261205031423, live-verified)
| File | Change |
|---|---|
| `stream-frontend/supabase/supabase/migrations/20261205031423_exercise_demo_url.sql` (new) | `exercises.demo_url text` nullable; public bucket `exercise-demos` (1 MB cap, `image/gif` only) with **no** `storage.objects` policy, so no client can write; sets `demo_url` for `lower(name) = 'elbow flexion'` only when it is NULL. Six verification SELECTs at the bottom. |

### Android (`STREAM`)
| File | Change |
|---|---|
| `app/build.gradle.kts` | `+ io.coil-kt:coil-gif:2.7.0` (same version as `coil-compose`). |
| `data/model/Exercise.kt`, `ExerciseAssignment.kt` | `demoUrl` (`demo_url`), default null. |
| `data/repository/PatientRepository.kt`, `data/supabase/TherapistRepository.kt` | One line each: copy `demoUrl` into `AssignedExercise`. (The `exercises` select has no column list, so the new column arrives with no query change.) |
| `viewmodel/ExerciseSessionViewModel.kt` | `demoUrl` in `ExerciseSessionUiState`, set from the assigned exercise at session start (trimmed, blank = null). No other logic touched. |
| `ui/components/ExerciseDemoMedia.kt` (new) | App-wide `ImageLoader` (ImageDecoder on API 28+, GifDecoder on 26-27); `ExerciseDemoMedia` (animated, pause that holds the frame, still frame, loading block, failure block, screen-reader description); `DemoIconButton` (52 dp). |
| `ui/screens/session/ExerciseDemoSections.kt` (new) | `DetailDemoContent` (card body), `SessionDemoRow` / `SessionDemoPane` (demo beside the rep counter; hide/show; pause/play), `exerciseDemoDescription`. |
| `ui/screens/session/ExerciseDetailScreen.kt` | One new `DetailCard("Demo")` after the difficulty chip, before ROM. Nothing else changed. |
| `ui/screens/ExerciseSessionScreen.kt` | The existing rep-counter / untracked-target block is wrapped in `SessionDemoRow { ... }` (content moved right by one level, otherwise identical). No change to the camera, skeleton overlay, form pill, info card, Pause or Finish. |
| `res/values/strings.xml`, `res/values-fil/strings.xml` | 9 keys each: `detail_demo_gif_title`, `demo_coming_soon`, `demo_unavailable`, `demo_desc_elbow_flexion`, `demo_desc_generic`, `demo_pause`, `demo_play`, `demo_hide`, `demo_show`. |
| `app/src/testDebug/.../session/ExerciseDemoTest.kt` (new) | 7 tests (details with / without / blank address, pause toggle, description wording, session panel with / without demo, hide/show, 48 dp rule, "camera overlays file never mentions the demo"). |
| `app/src/test/snapshots/roborazzi/exercise_detail_full@1.0x.png`, `exercise_detail_sparse@1.0x.png` | Re-recorded (the new Demo card shows "Demo coming soon" in both fixtures). Nothing else re-recorded. |

### Portal (`stream-frontend`)
| File | Change |
|---|---|
| `src/components/shared/ExerciseDemoThumb.vue` (new) | Square demo image; placeholder for no address ("Demo coming soon") and for a failed load ("Demo not available right now"); with `prefers-reduced-motion` the first frame is drawn to a canvas and the animated `<img>` is removed. |
| `src/components/modals/AssignPlanExerciseModal.vue` | Preview of the selected exercise's demo under the select (3 lines). |
| `src/views/PatientProfileView.vue` | **3 hunks, all mine**: import, `<ExerciseDemoThumb>` in the plan row, a `.plan-row` flex rule (+ `min-width: 0`). The file's other uncommitted edits are untouched. |
| `src/stores/exerciseStore.ts` | `demo_url` added to the assignable-exercises select and the plan-exercises nested select. |
| `src/types/index.ts` | `'demo_url'` added to `PlanExerciseWithExercise`. 1 hunk; the file's other uncommitted edits are untouched. |
| `src/services/database.types.ts` | `demo_url` in `exercises` Row / Insert / Update (hand-edited to match the migration; regenerate with the Supabase types after applying). |
| `e2e/mockBackend.ts` | Exercise rows may carry `demo_url`; mock answer for `/storage/v1/object/public/exercise-demos/*` (1x1 GIF, or 404 when `state.failDemoImages`). **Mock only.** |
| `e2e/exercise-demo.spec.ts` (new) | 4 tests, see gates. |

## Deviations from the spec (each categorised)

1. **Added (hardening, was my recommendation, not answered):** the bucket has a 1 MB limit and accepts `image/gif` only. Reads are unaffected. Delete the two values in the migration if you do not want them. The dashboard upload must therefore be a real GIF.
2. **Added (small):** a failure state ("Demo unavailable" / "Hindi available ang demo") when the file cannot be loaded, so there is never a broken image. Not in the spec.
3. **Added (accessibility):** a Play/Pause button on the details screen too (moving content must be stoppable), not only on the session screen.
4. **Interpretation:** the screen-reader line "Demo: bend your elbow, then lower it" is chosen by exercise name (`Elbow Flexion`); any other exercise gets "Demo: <name>". Only one exercise has a demo today. Later this should come from the exercise record.
5. **Not touched on purpose:** `src/types/database.ts` is an untracked, unused duplicate of `src/services/database.types.ts` (nothing imports it). I edited it by mistake at first and reverted it; it is back to how I found it.
6. **Test-side fix during the work:** my first version used `labelSmall` for the failure text and `NoSmallTextInSourceTest` failed. Changed to `bodyMedium` (and a shorter message). Fixed before the final test run.
7. **Pause result (your instruction):** see the next section.

## Pause: which path shipped

Both paths are in the code (`ExerciseDemoMedia.kt`); which one runs depends on the phone:

- **API 28+ (primary, as you asked):** the drawable Coil returns in `onSuccess` is cast to `Animatable`. Pause calls `stop()` and checks `isRunning` is false; Play calls `start()`. The request is **not** reloaded, so the frame on screen is kept.
- **Fallback to the first frame** when: API 26-27, the drawable is not `Animatable`, or it is still running after `stop()`. Then a still decode (platform bitmap decoder, separate memory-cache key) is shown, and Play reloads the animation.
- **Reduced motion** (system animations off, animator scale 0): the still first frame is shown from the start, no autoplay; the Play button still lets the patient start it.

**Not verified on a device:** I have not seen `stop()` hold the current frame, nor what frame `start()` resumes from (it may restart from frame 1). I cannot say which path a given phone takes until you test it (test 3 below). I will not claim "holds the current frame" until then.

## Verification gates

| Gate | Result | Label |
|---|---|---|
| Android `.\gradlew.bat --offline clean assembleDebug` | BUILD SUCCESSFUL on the final code (14 s: Gradle's build cache is on, so most tasks came from cache after `clean`; the earlier full clean build and the test runs compiled this code too) | built |
| Android `testDebugUnitTest` (offline) | 670 tests, 0 failures, 0 skipped (includes my 7 new tests and the source-rule tests: no literal English, no small text, no video address as text) | [TEST] |
| Roborazzi `verifyRoborazziDebug` (with my change) | 7 comparisons differ: the 2 I changed (re-recorded) and 5 I did not touch and did not re-record: `status_chips` at 1x / 1.3x / 2x and `session_skeleton_pair_colour` / `_greyscale` at 1x. | [TEST] |
| Roborazzi baseline proof | `git worktree add ../stream-verify HEAD` (`bb24e21`, no local changes), `--offline verifyRoborazziDebug`, same JDK 21: **exactly the same 5 fail** (`session_skeleton_pair_colour@1x`, `session_skeleton_pair_greyscale@1x`, `status_chips@1x / 1.3x / 2x`); the two `exercise_detail_*` snapshots pass there (they only differ with my change). So the 5 are **pre-existing**; not re-recorded. Worktree removed (its copied `local.properties` deleted with it). | [TEST] |
| Roborazzi re-record | `exercise_detail_full@1.0x`, `exercise_detail_sparse@1.0x` only (git shows only these two PNGs changed); `exercise_detail_sparse` looked at: Demo card between stats and "How far to move" | [TEST] |
| Portal `npm run build` (type-check + build) | passed | built |
| Portal eslint, no `--fix`, on the 7 changed/new files | 5 errors, all `no-explicit-any` at `exerciseStore.ts` 85 / 296 / 394 and `PatientProfileView.vue` 752 / 779. The committed (HEAD) versions give the same 3 and 2, so none are new. No other findings. | [TEST] |
| Portal Playwright (mocked): `exercise-demo.spec.ts` (4) + `upper-limb-assignment.spec.ts` (3) + `patient-stroke-type.spec.ts` (2) | 9 passed | [MOCK] |
| What the 4 new Playwright tests cover | dialog preview per selected exercise (image `src` equals the URL; placeholder for none; `demo_url` is requested; no storage writes); plan row thumbnail beside Elbow Flexion and a placeholder for Wrist Bend; failed file shows the placeholder and no `<img>`; reduced motion draws a canvas and removes the `<img>` | [MOCK] |
| Migration | applied to v2 by Claude (chat) as remote version `20261205031423`: `demo_url text` nullable; bucket `exercise-demos` public, 1 MB, `image/gif`; 0 `storage.objects` policies; only Elbow Flexion has `demo_url`; `video_url` / `thumbnail_url` untouched. Reported to me, not run by me. | [LIVE] (by Claude chat) |
| Upload and public URL | uploaded by Nathan; the public URL loads (reported, not checked by me) | [LIVE] (by Nathan) |
| Phone tests 1-9 below | done by Nathan (reported). **Pause result not reported** (holds the frame / jumps to frame 1); I do not claim either. | device-verified by Nathan, except pause: unknown |
| Portal against the real bucket / real `demo_url` | not run by me | [NOT RUN] |

Environment notes: `JAVA_HOME` was not set and Android Studio's `jbr` folder has no `java.exe`, so Gradle was run with its own cached JDK 21 (`~\.gradle\jdks\eclipse_adoptium-21-amd64-windows.2`, OpenJDK 21.0.7), set for that command only. The one online sync was the first `assembleDebug` after adding `coil-gif`; `coil-gif` is now in the Gradle cache and every later run used `--offline`.

## Upload steps (you, after Claude applies the migration)

1. (Done) Claude (chat) applied `20261205031423_exercise_demo_url.sql` to **nthn-gh-STREAM-v2** (`bxunyqjcjpfarjcywmlx`), one statement at a time (L-001), and runs the verification SELECTs. The bucket exists only after this.
2. Supabase dashboard -> project **nthn-gh-STREAM-v2** -> **Storage** -> bucket **exercise-demos** (shows as Public).
3. **Upload file** `C:\Users\Ethan\stream\demo-assets\elbow-flexion.gif` into the bucket root. The object name must be exactly `elbow-flexion.gif` (path `exercise-demos/elbow-flexion.gif`, no sub-folder). Do not rename it.
4. `demo_url` for Elbow Flexion must equal exactly:
   `https://bxunyqjcjpfarjcywmlx.supabase.co/storage/v1/object/public/exercise-demos/elbow-flexion.gif`
   (the migration already writes this value; the project URL was confirmed with `get_project_url`).
5. Open that URL in a browser: the GIF should load and loop (104 KB). Then run the last verification SELECT (expect one object, `image/gif`).
6. If the dashboard refuses the file, the cause is the `image/gif` / 1 MB limit: check the file is the real GIF, or remove the limits in the bucket settings.

## Your manual phone tests

1. Sign in as a patient whose active plan includes Elbow Flexion. Open it: **Demo** card appears after the Sets/Reps/Time row and plays. A different exercise shows "Demo coming soon" (no image).
2. Details screen: tap **Pause demo** / **Play demo**. Turn on Android "Remove animations": reopen; it should show a still frame with Play available.
3. Start the session: the demo sits **beside the rep counter** in the dark panel. Tap **Pause demo**: does it hold the frame it was on, or jump to frame 1? Tap Play: does it continue or restart? (Tell me which; this decides the Pause wording in the vault note.)
4. Tap **Hide demo**: the demo goes, a **Show demo** button appears; the counter, Pause and Finish do not move or change. Show it again.
5. Confirm by eye that the camera picture, the skeleton overlay and the form pill are not covered at any point.
6. Switch the phone language to Filipino and set the largest font size: the demo drops **under** the counter, text is not clipped, buttons stay easy to tap.
7. TalkBack: the demo is announced as "Demo: bend your elbow, then lower it"; buttons read "Pause demo", "Hide demo", etc.
8. Airplane mode, then open the details screen: no crash, no broken image (the demo area shows "Demo unavailable" or the loading block).
9. Portal (after the migration + upload): Patient profile -> Assign exercise -> pick Elbow Flexion: the demo previews; Wrist Bend: "Demo coming soon". Exercise Plans tab: thumbnail beside Elbow Flexion.

## Follow-up: demo placement

**Status (revision 3):** implemented in the working tree, **not committed** (waiting for your commit approval). Built and unit-tested [TEST]; **not seen on a device** [NOT RUN]. Android only; the portal is untouched.

**Phone check: not received.** The line you sent was still the empty template (`<shows/hidden, readable?>`, `Pause <holds frame / jumps to frame 1>` ...), so I fixed nothing from it and recorded nothing as a result. The pause result is still **not reported**.

**Files (all in `STREAM`):** `ui/screens/ExerciseSessionScreen.kt`, `ui/screens/session/SessionCameraOverlays.kt`, `ui/screens/session/ExerciseDemoSections.kt`, `ui/components/ExerciseDemoMedia.kt` (icon button removed), `res/values/strings.xml` + `res/values-fil/strings.xml` (one new string, `demo_watch_then_copy`), `ExerciseDemoTest.kt`.

### B: did the panel grow at rep start before Task 3?

**No. The growth came from the demo.** At HEAD before Task 3 (`bb24e21`) the control panel does not depend on the calibration phase: the only place that file reads it in the panel is Pause's enabled flag (`ExerciseSessionScreen.kt:702`), so the content, and the height, are the same in get-ready and in the reps. Measured on the current code **without a demo** (`SessionPanelHeadroomTest`, 360 x 800, 1.0x): camera area 454.7 dp in the `calibrating` fixture and 454.7 dp in the `normal` fixture. The 454 -> 320 dp drop I reported only existed because my reps-phase demo added height. So I applied your first rule.

**What it does now:**
- The panel has the **same height in get-ready and in the reps** (tested at 1.0x, 1.3x, 2.0x: camera 407.7 / 320 / 320 dp in both phases, no change when the reps start).
- The reps-phase demo "uses only the space left": a panel at its get-ready height has **no spare room at all** (it holds the safety card, the counter and Pause / Finish, nothing else), so the demo **starts hidden** (that is under your 96 dp limit). A **Show demo** button sits **beside the counter** (under it at large text), 52 dp, in a row that is reserved in both phases, so showing the button costs no height at the rep start.
- **Show demo is the patient's own choice:** tapping it puts the picture (<= 128 dp) under the counter and the panel grows by it (the camera shrinks then, because the patient asked for it). Hide demo takes it away again. I chose this over making Show a no-op; say if you want it to do nothing when there is no room.
- The get-ready demo and the reps demo are now **separate choices** (the card's state and the panel's state), because the reps one starts hidden and the card's starts shown.
- **Cost:** for exercises with a demo the reserved button row makes the panel ~47 dp taller than for exercises without one (camera 407.7 vs 454.7 dp at 360 x 800, 1.0x). Exercises without a demo are unchanged.

### What the rest of it does (unchanged from revision 2)

- **A.** Info card kept, with the arm to use and the therapist's note. The get-ready card is horizontal: demo on the left ("Watch, then copy" above the picture, Hide demo under it), instruction + hint + countdown on the right. The card only takes the room the info card leaves, so they cannot overlap (tested). *Deviation:* the caption and Hide demo are in the left column, not under the instruction (under the instruction they made the card tall again). The picture is as large as the card allows (200 dp cap; the prompt keeps >= 152 dp of width). **412 x 915: 190 dp.** On **360 x 800** the card has no room (about 131 dp tall with an arm and a note) so the demo **starts hidden** with Show demo in the card (tapping it is respected, with scrolling).
- **C.** Large text (1.3x, 2.0x): the demo starts hidden in the card; Show demo is under the prompt. On a 360 x 800 phone that button is **below the fold** at 1.3x and 2.0x in get-ready (the prompt fills the card; scroll the card) and at 1.3x in the reps panel; at 2.0x in the reps panel it is on screen.
- **D.** Animations off: still frame, no Play in the session. **Session Pause / Resume** drives the demo.
- **No demo address:** nothing demo-related in either phase; the code path is the old one.

### Not changed (checked)

Rep counting, calibration logic and timers, the safety card and Call 911, Pause / Finish behaviour, the camera preview and skeleton overlay, the details screen, the view model, `video_url` / `thumbnail_url`.

### E. Next small task (not done): the get-ready sentence appears twice

"Get into your starting position" is drawn by the get-ready card (`CalibrationOverlay`) **and** by the info card, because `ExerciseSessionViewModel.kt:267` puts the same sentence in `feedbackText`, which the info card shows as its coaching line. Cause read from the source, not reproduced on a device. Fixing it would free ~40 dp in the info card.

### Gates for this follow-up

| Gate | Result | Label |
|---|---|---|
| Android `.\gradlew.bat --offline clean assembleDebug` | BUILD SUCCESSFUL | built |
| Android `testDebugUnitTest` (offline) | 683 tests; the only 5 failures are the pre-existing Roborazzi ones (`status_chips` 1x / 1.3x / 2x, `session_skeleton_pair_colour` / `_greyscale` 1x; proven on HEAD `bb24e21` earlier in this report). `ExerciseDemoTest` 21/21 | [TEST] |
| What `ExerciseDemoTest` covers now | camera height identical in get-ready and reps at 1.0x / 1.3x / 2.0x; reps demo starts hidden with a labelled Show demo beside the counter (>= 48 dp, >= 8 dp from Pause); Show puts the picture (<= 128 dp) under the counter, Hide removes it; no icon-only demo controls; demo left of the instruction and Hide demo under it (412 x 915); arm and therapist note shown with the demo up; the get-ready card never overlaps the info card (412 x 915 and 360 x 800); 360 x 800 starts hidden and Show works; get-ready and reps demos are separate choices; no demo or caption without an address; plays while running, stops while paused; still frame with animations off; Pause / Finish / Call 911 / counter in view and camera >= 40% at 1.0x / 1.3x / 2.0x | [TEST] |
| Roborazzi `verifyRoborazziDebug` | the same 5 pre-existing failures; every session snapshot passes unchanged, **nothing re-recorded**, git shows no PNG changed | [TEST] |
| Baseline snapshots with a demo | not added (the picture comes from the network, so a snapshot depends on loading timing) | [NOT RUN] as baselines |
| On a phone | not run by me | [NOT RUN] |

**Please check on the phone and send the real answers:** (1) get-ready: does the demo show or start hidden on your phone, and is it readable; (2) does the camera still jump when the reps start (it should not); (3) does Pause hold the frame or jump to frame 1; (4) reps: Show demo beside the counter, picture under it; (5) largest text: Show demo reachable.

## Commit notes (when you approve)

Nothing staged. Two files carry other uncommitted work, so stage by hunk:
- `stream-frontend/src/views/PatientProfileView.vue`: only the import line, the `<ExerciseDemoThumb ... />` line, and the `.plan-row` / `.plan-row > :last-child` CSS block.
- `stream-frontend/src/types/index.ts`: only the `| 'demo_url'` line.
- The Android repo has unrelated uncommitted changes (`AuthRepository.kt`, `AppNavigation.kt`, `AuthViewModel.kt`, `B8/B10SourceRulesTest.kt`, `gradle.properties`, `docs/device-test-checklist.md`, `.idea/*`, the loader folders). None are mine; keep them out.
- The GIF is not in either repo (`demo-assets\` is outside both).

## Vault notes (proposed, not written)

**Proposed `decisions.md` entry**

```
## D-010 · 2026-12-05 · Exercise demo is a GIF in a public Supabase bucket, linked by exercises.demo_url
- Decision: Each exercise may have a nullable `exercises.demo_url` pointing to an animated GIF in the public, read-only bucket `exercise-demos` (1 MB, image/gif, no client write policy; uploads by dashboard or service role). Elbow Flexion is the first. `video_url` and `thumbnail_url` stay unchanged and unused. Android shows it on the exercise details screen ("Demo coming soon" when empty) and in the session's control panel beside the rep counter (hideable, pausable, nothing shown when empty), never over the camera; the portal shows a thumbnail in the assignment dialog and the patient's plan rows. Reduced motion shows a still frame on both.
- Why: Patients with motor, cognitive or vision impairment need to see the movement before and during the exercise; the camera area belongs to the skeleton overlay and form pill, so the demo lives in the panel. The GIF stays out of both repos.
- Rejected: reusing `video_url` (it means video and drives three "Demo video available" notices); bundling the GIF in the app (breaks the no-GIF-in-repos rule, does not scale); a corner card over the camera (the skeleton can reach any corner).
- Status: locked. Migration `20261205031423_exercise_demo_url` applied to v2 and live-verified 2026-12-05; GIF uploaded; phone tests done. Pause behaviour on device: not yet recorded.
```

**Proposed `lessons.md` entries**
- L-011 Gradle: a new dependency needs one online build before `--offline` works; `JAVA_HOME` may be unset, and Android Studio's `jbr` here has no `java.exe`: use Gradle's cached JDK 21 (`~\.gradle\jdks\eclipse_adoptium-21-amd64-windows.2`).
- L-012 `NoSmallTextInSourceTest` rejects `labelSmall` for reading text: use `bodyMedium` (or add a `// caption` comment only for a true caption).
- L-013 `src/types/database.ts` (portal) is untracked and unused; the real generated types are `src/services/database.types.ts`.

**For `_index.md` / rules (only if you agree):** the "no GIF/video" rule in `rules.md` and the portal `CLAUDE.md` covers the startup loader only; consider saying so in one line to avoid future confusion.

Waiting for your review. Claude (chat) can review and apply the migration; nothing here changes the database.
