# Audit: exercise demo GIF (Task 3, Elbow Flexion only)

Date: 2026-12-05. Step 1 of Task 3. Read-only: no code, migration or DB change was made. This file is the only thing written.

Read first: vault `CLAUDE.md`/`AGENTS.md`, `stream/_index.md`, `rules.md`, `decisions.md` (D-001..D-009), `lessons.md` (L-001..L-010), `00-Meta/Workflow.md`, `_Skill-Router.md`. Skills applied: `token-efficiency`, `audit-first`. `ui-ux-design` and `accessibility-engineering` are loaded at Step 2.

Evidence labels: **[LIVE]** = read-only `SELECT` against v2 (`bxunyqjcjpfarjcywmlx`), **[CODE]** = read in source, nothing run.

## 1. Findings

### Database and storage
| # | Finding | Evidence |
|---|---|---|
| D1 | `exercises` has **no `demo_url`**. It already has `thumbnail_url` and `video_url`; both are NULL on all 9 live rows. | [LIVE] `information_schema.columns`, row query |
| D2 | **No storage buckets exist** and **no policies in the `storage` schema**. | [LIVE] `storage.buckets` = `[]`, `pg_policies` for `storage` = none |
| D3 | `exercises` RLS: SELECT for any `authenticated`; INSERT/UPDATE/DELETE admin only. Anonymous users cannot read the table, so a public bucket URL is the only unauthenticated path. | [LIVE] `pg_policies`; [CODE] `baseline_security.sql:119-128` |
| D4 | Elbow Flexion exists once (`upper_body`, target joint `elbow`). The migration can match it by `lower(name)` (unique index `exercises_name_lower_key`). | [LIVE] |

A public bucket serves objects at `/storage/v1/object/public/...` without any `storage.objects` policy. "Read-only to everyone, no client writes" therefore means: `public = true` and **no** INSERT/UPDATE/DELETE policy on `storage.objects` (default deny under RLS). Uploads then need the dashboard or the service-role key.

### Android (`STREAM\app`)
| # | Finding | Evidence |
|---|---|---|
| A1 | `video_url` already travels `Exercise.videoUrl` → `AssignedExercise.videoUrl` (`PatientRepository.kt:152`). Three screens show a *text-only* "Demo video available" notice when it is set (`ExerciseDetailScreen.kt:215`, `ExercisesScreen.kt:283`, `PatientHomeScreen.kt:585`). `B7SourceRulesTest` forbids rendering the URL itself as text. | [CODE] |
| A2 | The exercise model loads through `getExercisesByIds` → `supabase.from("exercises").select{ filter }.decodeList<Exercise>()` (`PatientRepository.kt:262`): **no column list, so a new column arrives automatically.** Only `Exercise` (add `@SerialName("demo_url") demoUrl: String? = null`), `AssignedExercise` and the mapping at `:139-160` need the new field. The therapist-side mapper `TherapistRepository.kt:144` is the same shape. | [CODE] |
| A3 | **Coil**: `io.coil-kt:coil-compose:2.7.0` is declared (`build.gradle.kts:114`) but **used nowhere** (no `AsyncImage`, `ImageLoader`, `rememberAsyncImagePainter`). **`coil-gif` is not declared and is not in the Gradle cache** (cache holds only `coil`, `coil-base`, `coil-compose`, `coil-compose-base`). Consequence: `.\gradlew.bat --offline` cannot resolve `coil-gif:2.7.0` until one online sync. | [CODE] + file listing of `~/.gradle/caches/modules-2/files-2.1/io.coil-kt` |
| A4 | `minSdk = 26`. Coil's `ImageDecoderDecoder` needs API 28+, so both `ImageDecoderDecoder` (28+) and `GifDecoder` (26-27) must be registered in one app-level `ImageLoader`. INTERNET permission is already declared. | [CODE] |
| A5 | **`ExerciseDetailScreen`**: header → `StatCardRow` (sets/reps/time) → difficulty chip → `DetailCard`s (ROM, joints, side, instructions, therapist, demo-video notice, tips) inside a scrolling column, with Start + emergency notice pinned below. A demo card fits right after the difficulty chip (before ROM) so it is seen before Start. No overlap risk; scrolls at any font scale. | [CODE] `ExerciseDetailScreen.kt:124-292` |
| A6 | **`ExerciseSessionScreen`** layout: camera area (`weight(1f)`, always ≥ 40%) holds `PreviewView` (fill), `PoseOverlayCanvas` (**`fillMaxSize()`, so the skeleton can be drawn anywhere**), then overlays: Back `TopStart`, timer `TopEnd`, banners `TopCenter` from 72 dp, calibration prompt `TopCenter`, error `Center`, **form pill + info card `BottomCenter`** (≤ 50% of camera). Below the camera: the dark control panel (≤ 60% of screen) with emergency strip, rep counter, Pause/Finish. | [CODE] `ExerciseSessionScreen.kt:510-541`, `SessionCameraOverlays.kt:97-168` |
| A7 | There is **no spot over the camera that the skeleton can never reach**. A corner card is only "never blocking" if it is small and the patient can hide it. Placing the demo **in the control panel** (beside the rep counter) cannot cover the camera, skeleton or pill by construction. | [CODE] |
| A8 | The session UI state has `exerciseId` and `exerciseName` only (`ExerciseSessionViewModel.kt:39-40`, built from `AssignedExercise` at `:123-130`). Showing the demo during the session needs a `demoUrl` field there. **That ViewModel is outside the two screen files**, so it is a scope question (see Q4). No table or session write changes. | [CODE] |
| A9 | Reduced motion: the only existing pattern is `Settings.Global.ANIMATOR_DURATION_SCALE == 0f` (`StartupLoaderScreen.kt:123`, `motionReduced(context)`). Reuse it. | [CODE] |
| A10 | Coil 2 has **no pause API** for GIFs in Compose. Pause/reduced-motion is done by swapping the request: animated (GIF decoder) ↔ still (no GIF decoder, so the first frame is decoded as a bitmap). **Pause therefore shows frame 1, not the frame it stopped on.** I will disclose this in the report rather than hide it. | design note |
| A11 | Strings live in `values/` and `values-fil/` (existing keys `detail_demo_title`, `detail_demo_message`, `exercise_demo_available`). Roborazzi: `exercise_detail_full@1.0x`, `exercise_detail_sparse@1.0x`, and `session_panel_*` at 1.0/1.3/2.0x. **If a placeholder is shown whenever `demo_url` is null, it changes every session-panel snapshot and both detail snapshots**; with the placeholder only on Detail, only the two detail snapshots change. | [CODE] snapshot list |

### Portal (`stream-frontend`)
| # | Finding | Evidence |
|---|---|---|
| P1 | The portal renders **no exercise images today** (`thumbnail_url`/`video_url` are typed but never displayed). | [CODE] grep |
| P2 | **Assignment dialog** (`AssignPlanExerciseModal.vue`): a native `<select>` of exercise names fed by `fetchAssignableExercises()` which selects only `id, name` (`exerciseStore.ts:94-103`). `<option>` cannot hold an image, so the thumbnail must be a **preview block under the select** for the selected exercise (needs `demo_url` added to that select). | [CODE] |
| P3 | **Patient's exercise list**: `plan-row` in `PatientProfileView.vue:266-276` (name, sets x reps, ROM, difficulty). Thumbnail goes to the left of that text block. Data comes from `fetchPatientPlans` nested select (`exerciseStore.ts:365-377`, add `demo_url`). | [CODE] |
| P4 | Types to extend: `PlanExerciseWithExercise` Pick (`src/types/index.ts:98-112`) and the two generated copies `src/types/database.ts` / `src/services/database.types.ts`. | [CODE] |
| P5 | **Two files I would need to edit already have uncommitted edits** (git status): `src/views/PatientProfileView.vue` and `src/types/index.ts`. The earlier fix `b0cf288` exists because partial staging broke `PatientProfileView.vue` in `79a6587`. | [CODE] `git status` |
| P6 | No CSP in `index.html`, so a cross-origin `https://<ref>.supabase.co/storage/...` image loads on GitHub Pages. (Checked the HTML only; Pages sets no custom headers.) | [CODE] |
| P7 | The "no GIF/video" rule in `stream-frontend/CLAUDE.md` and `rules.md` covers the **startup loader only**. It does not apply to an exercise demo. | [CODE] |

## 2. Options

| | A. New `demo_url` + public bucket (your spec) | B. Reuse `video_url` | C. Bundle GIF in the app |
|---|---|---|---|
| Schema | 1 nullable column, 1 bucket, 1 row update | none | none |
| Effort | Medium: 1 migration; Android ~7 files + 2 string files; portal 1 new component + ~4 edits + tests | Small | Small |
| Risk | `coil-gif` needs one online Gradle sync; session placement; two portal files with uncommitted edits | `video_url` means "video"; the three existing "Demo video available" notices would then describe a GIF wrongly; blocks a real video later | Breaks your rule (no GIF in repos); does not scale past one exercise |
| Verdict | **Recommended** | Not recommended | Rejected by your constraint |

Migration safety: `ADD COLUMN demo_url text` (nullable, no default) is metadata-only; no rows are rewritten. The only data write is `demo_url` NULL → value on the one Elbow Flexion row. `exercises` is not a session table. No STOP condition is triggered so far.

## 3. Recommendation (A, with these choices)

1. **Android session placement**: demo in the **control panel**, in the row with the rep counter (small thumbnail + Show/Hide + Pause-demo buttons). This guarantees it never covers the camera, skeleton or form pill. A top-right corner card is possible, but the skeleton can reach it. See Q1.
2. **Detail screen**: new `DetailCard` "Demo" after the difficulty chip: square, capped width, `Demo coming soon` placeholder when null. Existing `video_url` notice untouched.
3. **Session screen with null `demo_url`**: show nothing (no placeholder), so the panel and its snapshots stay the same for every other exercise. See Q2.
4. **One app-level `ImageLoader`** with both GIF decoders; reduced motion (`ANIMATOR_DURATION_SCALE == 0`) and Pause both load the still frame.
5. **Portal**: one new `ExerciseDemoThumb.vue` (image + placeholder) used by the dialog preview and the plan row, so `PatientProfileView.vue` and `types/index.ts` each get a single small hunk.
6. Store the **full public URL** in `demo_url` (as specified). Note D-002: the project has been rebuilt once, so the URL would have to be re-written if the project ref changes.
7. Upload **after** the migration is applied (the bucket must exist first). Recommended route: Supabase dashboard → Storage → `exercise-demos` → upload `C:\Users\Ethan\stream\demo-assets\elbow-flexion.gif` as `elbow-flexion.gif`. That keeps the service-role key out of chat. I can write a script instead if you prefer.

What must NOT change (L-006): session/calibration/rep-counting logic, `PoseOverlayCanvas`, form pill and info card, Start/Pause/Finish behaviour and enabled states, emergency strips, plan/assignment write logic (D-009), stroke-type logic (D-008), the startup loader, existing `video_url` notices and their strings/tests, portal assignment validation and RPCs, `assets/logo.svg`. No mock data: the placeholder is shown for NULL, never a fake image.

## 4. Questions for Nathan

1. **Session placement**: control panel (recommended) or top-right corner card over the camera?
2. **Session screen, null `demo_url`**: hide entirely (recommended) or show "Demo coming soon" there too?
3. **Uncommitted files**: may I make single-hunk edits to `PatientProfileView.vue` and `src/types/index.ts` and stage only my hunks (`git add -p`, checked with `git diff --cached`)? Or should I avoid `types/index.ts` and define the extra type in the new component instead?
4. **Scope additions**: OK to edit `ExerciseSessionViewModel.kt` (add `demoUrl` to UI state, copied from `AssignedExercise`), `build.gradle.kts` (+ `coil-gif:2.7.0`), and a new app-level image-loader file? And OK to run **one online Gradle sync** to fetch `coil-gif` (after that, `--offline` works)?
5. **Bucket hardening**: add `file_size_limit` (1 MB) and `allowed_mime_types = image/gif`? (Recommended; no effect on reads.)
6. **Upload**: dashboard (recommended) or a script you run with your service key?
7. **Filipino strings**: I will draft `values-fil/` wording; will you review it?

## 5. Planned verification (Step 2)

- Portal: `npm run build` [built]; `eslint` on changed files without `--fix`; Playwright mocked [MOCK]: placeholder for null, image for set URL (mock data lives in `e2e/` fixtures only, not in shipped code). No RLS or storage claim from mocked runs.
- Android: `.\gradlew.bat --offline clean assembleDebug` after the one-time `coil-gif` sync [built]; unit tests [TEST]; Roborazzi re-record only for changed screens (detail full/sparse) [TEST]. GIF playback, Pause, reduced-motion and TalkBack wording stay **[NOT RUN] until you test on the phone**.
- Migration: written with verification SELECTs at the bottom, **not applied**; storage upload [NOT RUN] until the migration is applied and you approve.

Waiting for your decision.
