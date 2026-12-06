# UI polish audit, 2026-10-22

Phase A of the UI polish brief. Read-only: nothing in `src/` was changed. This file is the only thing written.

Skills used: `design:design-critique` (hierarchy, density, stat-card and Quick Actions proposal), `design:accessibility-review` (contrast, focus, touch targets, labels), `design:design-system` (icon set, tokens, component consistency), `impeccable` and `ui-ux-pro-max` (checked for conflicts with the locked tokens; nothing new proposed).

Verification: source reading, a live DOM harness on the login page, and (after you gave me a test login) the real authenticated pages on the local dev server. 50 before-screenshots are in `docs/ui-polish/before/` (section 4). Not covered: states that need data the test account does not have (alerts, messages, sessions); see section 4.

---

## 1. Baseline (nothing may regress against this)

| Check | Result |
|---|---|
| `npm run type-check` | pass, 0 errors |
| `npm run check:css` | pass: 25 CSS blocks in 25 files, vite build exit 0, 0 CSS warning lines |
| `npm run build-only` | pass, 1 warning: chunk >500 kB (`ReportsView` 599.60 kB, jspdf/html2canvas). Pre-existing, not CSS |
| `./gradlew testDebugUnitTest assembleDebug` (STREAM) | BUILD SUCCESSFUL, exit 0. All 44 tasks reported UP-TO-DATE, so Gradle re-used the last green result rather than re-running; compiler warning count is therefore not re-measured. I will force `--rerun-tasks` once before the first Android commit to get a real warning count |

Working trees: stream-frontend has only the known untracked files (`.claude/`, `PRODUCT.md`, `design/stream-patient-app.html`, `supabase/.temp/`). STREAM has `.idea/*` and `gradle.properties` modified. None of these will be touched.

---

## 2. Blast radius (git grep numbers)

### 2.1 Selects
- 12 native selects use `.sl-select` (`.sl-select-sm` x4: Admin, Dashboard, Patients; `.sl-select-md` x3: Assign x3; bare `.sl-select` x5: PatientProfile, Reports x2, Settings x3).
  - AdminView:113, AssignExerciseView:95/106/230, DashboardView:120, PatientProfileView:283, PatientsView:41, ReportsView:22/30, SettingsView:194/203/212.
- Rules: `stream-locked.css:173` (shared base with `.sl-input`/`.sl-textarea`), `:179` (focus), `:183` (chevron), `:184-185` (sm/md), `main.css:175` (`.dark .sl-select`).
- No scoped override of `.sl-select` exists in any `.vue` file.
- One more native select outside this system: `AddPatientModal.vue:540 select.input-field` (own chevron, own rules, not tiled: it sets `background-repeat: no-repeat` itself and has no `background:` shorthand on focus). Not part of the 12.

### 2.2 Cards
- `<StatCard>`: 9 call sites (Dashboard 4, Reports 2, Admin 3). Component renders `.stat-card.sl-card`.
- `<AppCard>`: 24 call sites (Admin 1, Assign 7, Dashboard 4, PatientProfile 11, Patients 1, Settings 5, + 1 in AddTherapistModal). Hard-codes Tailwind `bg-white border-slate-200 shadow-md` (`AppCard.vue:23`).
- `.sl-card` (stream-locked.css:117, `background:#fff`, no dark variant): StatCard (via component), ReportsView filter bar (ReportsView:19, inline), MessagesView shell (`MessagesView.vue:8`), plus 14 `dash-card/sl-card` mentions in Dashboard, 16 in PatientProfile, 8 in Assign, 6 in Settings, 3 in Admin/Patients/Reports.
- AppCard is made theme-aware per view by a scoped `.dash-card { background: var(--bg-card); ... }` override (Dashboard:488, Patients:236, Settings:433, Assign:618, Admin:363, PatientProfile:680). `StatCard`, the Reports filter bar and the Messages shell have no such override. That is the white-on-navy mix.

### 2.3 Emoji / symbol glyphs in the portal (`src/**/*.vue|ts`)

| File:line | Glyph | Class |
|---|---|---|
| DashboardView:217 | clipboard emoji "Assign Exercise" | icon (replace) |
| DashboardView:220 | bar-chart emoji "Generate Report" | icon (replace) |
| DashboardView:223 | bell emoji "View Alerts" | icon (replace) |
| DashboardView:12 | waving-hand emoji in the heading | decoration (see 3.2; recommend removing: clinical tone, and it is read aloud by screen readers) |
| DashboardView:26, 48, 67, 87 | up-arrow / em-dash in trend strings | text glyph in hard-coded strings (removed with the trends) |

No other emoji exist in the portal. Android has none used as icons (only checkmark/arrow glyphs inside Kotlin comments, e.g. `LoginScreen.kt:31`).

### 2.4 Icon sources, portal
- `lucide-vue-next` ^1.0.0 is already a dependency (installed 1.0.0) and is imported in 11 files with named imports (tree-shakable): AddPatientModal, AddTherapistModal, PageHeader, Admin, Alerts, Assign, Login, Messages, Patients, Register, Reports.
- Hand-built inline `<svg>`: AppSidebar 9, DashboardView 4, AdminView 4, AppHeader 2, AppModal 1, AppButton 1 (spinner, stays), plus 2 CSS data-URI chevrons (`stream-locked.css:183`, `main.css:177`). Verified every inline icon path is a Feather glyph, which Lucide forked, so each has a direct Lucide equivalent. Exception: the sidebar Messages icon (`M4 5h16v11H8l-4 4z`) is custom.
- Mixed stroke widths: inline icons 2px at 16/20/22/24, Admin empty-state 1.5px at 48.

### 2.5 Icon sources, Android
- `androidx.compose.material:material-icons-extended` (app/build.gradle.kts:81). 171 `Icons.*` uses in 25 files, 76 distinct icons (65 `Icons.Default`, 11 `Icons.AutoMirrored.Filled`). Zero `painterResource` icons (only launcher drawables exist in `res/drawable*`), no other icon library.
- Heaviest files: PatientHomeScreen 20, RegisterScreen 20, TherapistHomeScreen 18, PatientDetailScreen 18, ProfileScreen 11.
- Release has `isMinifyEnabled = true` and `isShrinkResources = true`.

### 2.6 Icon meaning x implementation (web / Android) and the shared Lucide name

| Meaning | Web today | Android today (Material) | Lucide name (shared) |
|---|---|---|---|
| dashboard / home | inline grid svg | `Home`, `Dashboard` | `layout-dashboard` (staff nav), `house` (patient home) |
| patients / people | inline users svg, Lucide `Users` | `People`, `SupervisedUserCircle` | `users` |
| single person / profile | none | `Person` (10) | `user` |
| add patient | Lucide `UserPlus`, text "+" | `PersonAdd` | `user-plus` |
| add / new | Lucide `Plus` | `Add` | `plus` |
| exercise / assign | inline clipboard-check, emoji | `FitnessCenter` (12), `AssignmentTurnedIn`, `Assignment` | `dumbbell` (exercise), `clipboard-check` (assign) |
| sessions / activity | inline activity svg | `PlayArrow`, `MonitorHeart` | `activity` (stat), `play` |
| alerts / notifications | inline bell + emoji | `Notifications`, `NotificationImportant` | `bell`, `bell-ring` |
| message | inline bubble (custom) | `Message`, `Email`, `MarkEmailRead` | `message-square`, `mail`, `mail-check` |
| send | Lucide `Send` | `Send` | `send` |
| search | inline + Lucide `Search` | none | `search` |
| settings | inline gear | `Settings` | `settings` |
| logout | inline log-out | `Logout`, `ExitToApp` (8) | `log-out` |
| back / forward | Lucide `ArrowLeft` | `ArrowBack`, `ArrowForward`, `NavigateNext` | `arrow-left`, `arrow-right`, `chevron-right` |
| close | Lucide `X`, inline x in AppModal | none | `x` |
| check / success | Lucide `Check`, `CheckCircle` | `Check`, `CheckCircle` | `check`, `circle-check` |
| warning | Lucide `AlertTriangle` | `Warning` (8) | `triangle-alert` |
| error | Lucide `AlertCircle` | none | `circle-alert` |
| info | Lucide `Info` | `Info` | `info` |
| help | none | `Help` | `circle-help` |
| password show/hide | Lucide `Eye`, `EyeOff` | `Visibility`, `VisibilityOff` | `eye`, `eye-off` |
| lock / key | none | `Lock`, `VpnKey` | `lock`, `key-round` |
| expand / collapse | none | `ExpandMore`, `ExpandLess`, `ArrowDropDown` | `chevron-down`, `chevron-up` |
| report | inline file-text + emoji | `BarChart` | `file-text` (report), `chart-column` (progress chart) |
| trend | none (text arrows) | `TrendingUp`, `TrendingDown` | `trending-up`, `trending-down` |
| calendar / clock / timer | none | `CalendarToday`, `EventBusy`, `AccessTime`, `Alarm`, `Timer` | `calendar`, `calendar-x`, `clock`, `alarm-clock`, `timer` |
| admin / shield | inline shield-check | `Shield` | `shield-check` |
| camera / video | none | `CameraAlt`, `SmartDisplay` | `camera`, `circle-play` |
| session controls | none | `Stop`, `Pause`, `Repeat`, `Refresh` | `square`, `pause`, `repeat`, `refresh-cw` |
| clinical / body | none | `LocalHospital`, `MedicalServices`, `MedicalInformation`, `Accessibility`, `Chair`, `Cake`, `Badge`, `Favorite`, `Whatshot`, `EmojiEvents`, `TipsAndUpdates`, `TrackChanges`, `Psychology`, `Call`, `SpaceBar`, `Circle` | `hospital`, `stethoscope`, `file-heart`, `accessibility`, `armchair`, `cake`, `id-card`, `heart`, `flame`, `trophy`, `lightbulb`, `target`, `brain`, `phone`, `space` (verify), `circle` |
| add note | none | `NoteAdd` | `file-plus` |

All web names above were checked to exist in the installed `lucide-vue-next` 1.0.0 (only the legacy name `Dashboard` does not; `LayoutDashboard` does). Android names must be re-verified against the chosen package in B6; any with no match is listed, not invented.

---

## 3. Findings and root causes

### 3.1 Tiled dropdown chevrons. REPRODUCED, root cause is NOT the hypothesis.

**The hypothesis (a later `background:` shorthand in the dark override resets repeat) is wrong.** `.dark .sl-select` (`main.css:175`) sets only `background-color` and `background-image`. No view overrides it.

**Actual cause: `.sl-select:focus`.** `stream-locked.css:179-182`:

```css
.sl-input:focus,.sl-select:focus,.sl-textarea:focus{ ... background:#fff; ... }
```

- `background:#fff` is a **shorthand**. It resets `background-image`, `background-repeat`, `background-position`, `background-size` to initial (`none`, `repeat`, `0% 0%`, `auto`).
- Its specificity is (0,2,0). The chevron's `no-repeat` / `right 14px center` live in `.sl-select` at (0,1,0) (`stream-locked.css:183`), so on focus they lose.
- `.dark .sl-select` (0,2,0, later in the cascade) wins the tie with `:focus` and puts the dark colour and the chevron *image* back, but it never restores repeat or position. Result: the chevron image repeats from 0 0 across the whole select = the "two rows of arrows over the text".

**Reproduced** in the dev server (login page, injected `<select class="sl-select">` under `.dark`, real mouse click to focus):

| State | repeat | position | image |
|---|---|---|---|
| dark, unfocused | `no-repeat` | `calc(100% - 14px) 50%` | chevron |
| dark, focused | **`repeat`** | **`0% 0%`** | chevron (tiled) |

Zoomed screenshot of the focused one shows the tiled row of chevrons over "Light"; the unfocused one beside it is correct.

**Why two look right and three look wrong:** only the select that currently has keyboard/mouse focus is broken. Time Format and Date range were simply not the focused element in your screenshots. This also means **all 12 selects** have the bug, on every page, in dark theme.

**Confirmed on the real Settings > Preferences page** (dark, 1440): clicking Theme then Date Format, the computed styles read Theme `no-repeat` / `calc(100% - 14px) 50%` (not focused), **Date Format `repeat` / `0% 0%` (focused)**, Time Format `no-repeat` (not focused). Screenshot: `docs/ui-polish/before/settings-preferences-FOCUSED-dark-1440.jpg`. It shows the two rows of arrows over "MM/DD/YYYY", exactly as in your screenshot.

**What I could not reproduce:** two selects tiled at the same moment. Only one element can hold focus, and every unfocused select rendered correctly. Your Settings screenshot most likely caught Theme and Date Format at different moments (or was assembled from two shots). If you see two broken at once on the live site, tell me the exact steps and I will look again; the fix below handles one-at-a-time focus only.

**Related, same rule:**
- **Light theme:** on focus the shorthand sets `background-image: none`, so the chevron *disappears* on every focused select (no tiling, just missing arrow). Same root cause.
- **Dark `.sl-input` / `.sl-textarea`:** there is no dark override for them at all (`main.css` only has `.dark .sl-select`), so inputs stay `#F3F3F5` and turn `#fff` on focus on a navy page. Pre-existing; recorded, not fixed under issue 1.

**Smallest scoped fix (B1):** edit **`main.css` only** (not the locked spec file) and add chevron longhands to the focus states of `.sl-select`:
- `.sl-select:focus` restores `background-image` (slate chevron), `background-repeat:no-repeat`, `background-position:right 14px center`.
- `.dark .sl-select, .dark .sl-select:focus` additionally set `background-repeat:no-repeat; background-position:right 14px center` and keep the dark colour on focus.

Alternative to approve or reject: change the one focus declaration in `stream-locked.css` from `background:#fff` to `background-color:#fff`. That fixes selects, inputs and textareas in both themes with a one-token edit, but it edits a file the repo treats as a verbatim spec copy and has a wider blast radius (every `.sl-input`/`.sl-textarea`). I recommend the `main.css` route.

Selects verified in B1: all 12, both themes, 3 widths, closed and open, focused and unfocused.

### 3.2 Dashboard stat cards

- **White on navy.** `StatCard.vue:2` renders `.sl-card` (`background:#fff`, `stream-locked.css:117`). The dashboard's other cards are `AppCard.dash-card`, which `DashboardView.vue:488` re-themes to `var(--bg-card)`. StatCard has no dark variant (the locked spec is light-only by design; the portal's dark mode is the portal's own addition). Same white card appears in Reports (2) and Admin (3).
- **Dead space.** `StatCard` is `flex-direction: column; gap:16px; min-width:200px` with a 40px icon on its own row, so the icon sits alone on top and the card grows tall for one number and one label. The "empty area to the right of a small icon" is that row.
- **Trend lines are all hard-coded** (`DashboardView.vue`):

| Line | String | Source |
|---|---|---|
| 26 | "↑ 2 this month" (Total Patients) | literal, no data |
| 48 | "— No change" (Sessions Today) | literal |
| 67 | "↑ 1 this week" (Pending Reviews, `positive:false` so red) | literal |
| 87 | "— No change" (Unread Alerts) | literal |

  The red up-arrow beside a 0 and the "↑ 2" beside 6 patients are fiction. They violate the no-static-data rule. **Remove all four** (`trend` prop is optional, so removal needs no contract change). Real month/week deltas would need new queries, which is out of scope ("style and layout only"). If you want real deltas later that is a separate store change.
- **Numbers' real sources** (label vs data match):
  - Total Patients = `patients.length` (patientStore): ok.
  - Sessions Today = Supabase count of `sessions` with `started_at >= local midnight` for the therapist's patients (`DashboardView.vue:469-475`): ok.
  - Pending Reviews = patients whose `status === 'needs_attention'`: the label says "reviews", the data is "patients needing attention". Label/data mismatch.
  - Unread Alerts = `alerts.filter(!resolved).length` (alertStore.ts:16): this is "unresolved", not "unread". Label/data mismatch.
  Recommendation: keep the data, correct the two labels ("Needs Attention", "Open Alerts") or leave the labels and tell me. Labels are copy, not logic; I will not change them without your say-so.
- **"Good morning, final".** Real data, odd heuristic. `DashboardView.vue:332-336`: takes `therapistProfile.name`, splits on spaces and shows the **last word**. The profile name ends in "final". If the name is absent it falls back to the hard-coded `'Dr. Test'` (a static-data violation, shown as "Test"). Proposal: greet with the full name from the profile, and with no name show just "Good morning". That is a template/computed change only, no store change. It also removes the 👋.

### 3.3 Quick Actions
- `DashboardView.vue:214-225`: 4 `AppButton variant="secondary"` all overridden by `.quick-action-btn` (`:671`): tinted fill, no border, `height:40px` (below the 44px target), `text-align:left` (has no effect: AppButton is `inline-flex justify-center`, so label content is centred).
- 3 of 4 start with an emoji, the first is text with a "+", so the row's visual weight differs button to button.
- Hover swaps to `--gradient-primary` with white text.
- Focus: no explicit focus style beyond the browser default.

### 3.4 Messages (reproduced in a harness, then confirmed on the real page)
- **Names invisible (dark theme).** `MessagesView.vue:8` shell is `.sl-card` (white), but text inherits `body { color: var(--text-primary) }` = `#F1F5F9` in dark. The name is `<strong class="t-body-sm">` (no colour of its own). Measured: text `rgb(241,245,249)` on `rgb(255,255,255)` = about 1.1:1. Same for incoming bubbles (`.from-them`, slate-100 fill, inherited light text). Preview/time use `.t-caption` slate-400 so they stay visible, which matches "names missing, other text present".
  - Fix: give the shell's text explicit token colours (name and bubbles use the theme-correct token on a theme-correct surface). Surface should follow the same fix as the stat card (one surface token that is right in both themes).
- **Send icon off-centre.** `MessagesView.vue:75` uses `class="sl-btn-icon"` **without `.sl-btn`**. `.sl-btn-icon` only sets size/padding/border, so the button stays `display:inline-block`. Measured: 40x40 button, icon box inset 0px left, 22px right (hugging the left edge), 11px top and bottom. Fix: `inline-flex; align-items:center; justify-content:center` via the shared icon-button.
- Also: 40px button (under 44px), no `@media` in the file so the fixed `320px 1fr` grid is unresponsive at 768, no long-name truncation on `<strong>` (only the preview ellipsises), no `title`.
- **Confirmed on the real page** (dark, 1440, logged in): in the conversation list every patient name is invisible (only the avatar initials and "No messages yet" show); in an open thread the header name is also invisible. In light theme at all three widths the names are visible (`messages-light-*.jpg` vs `messages-dark-*.jpg`, `messages-thread-open-dark-1440.jpg`).
- **Send button, measured on the real page:** it is `display:block` and **37.2 x 40 px** (not even square; the `width:40px` loses to the flex row because the input is `width:100%`), icon inset 0 left / 19.2 right / 11 top / 11 bottom, so the arrow sits against the left edge.
- At 768 the shell keeps a 320px list column, so the "Select a patient to start messaging." pane is squeezed to about 4 short lines (`messages-light-768.jpg`).

### 3.5 Reports filter bar (finding; fix only what issue 1 needs)
`ReportsView.vue:19`: `.sl-card` (white) containing `.sl-select`s that go `var(--bg-input)` (#334155, dark) in dark mode, and a disabled primary button (`.sl-btn-primary:disabled` slate-300 fill / slate-400 text on white, about 1.7:1). Cause is the same missing dark surface on `.sl-card`. Recorded; not fixed beyond the chevron in B1. It will improve incidentally if the card surface is unified in B3, and I will call it out if so.

---

### 3.6 Layout problems seen in the before screenshots (not in your list; recorded, not scheduled)

All seen on the local dev server. None of the scoped views or `AppSidebar` has a single `@media` rule (grep: 0 in `src/views/MessagesView.vue`, `DashboardView.vue`, `src/components/layout`), and the sidebar never collapses.

| Width | Observation | File |
|---|---|---|
| 1024 | Stat cards wrap 3 + 1, leaving the fourth card alone on its row with a large empty area beside it. "Active Patients" title wraps to two lines because the search and select squeeze it | `dashboard-*-1024.jpg` |
| 768 | **Quick Actions card overlaps the Active Patients table** (it covers the Status column); the page gets a horizontal scrollbar. Same horizontal scroll on Patients, where "Patient List" collides with the search box | `dashboard-*-768.jpg`, `patients-*-768.jpg` |
| 768 | Stat cards 2 x 2 is fine; the greeting wraps and the 👋 drops to its own line | `dashboard-*-768.jpg` |
| any | Alerts "Show resolved" label and the severity pills are faint in dark (the card is white, the label is light); Reports report-cards are visibly washed out in dark | `alerts-dark-*.jpg`, `reports-dark-*.jpg` |
| dark | Dashboard greeting reads "Schmidt" for this account ("Nathan Schmidt"): confirms the last-word rule, and it works as coded. Your "final" is the last word of your profile name | `dashboard-*.jpg` |

These are real responsive defects. Issues 1 to 4 do not require fixing them; I propose to leave them out of Phase B unless you want them added (the 768 Quick Actions overlap is the one I would add, because B3 rebuilds that card anyway).

---

## 4. Before screenshots

Captured on the local dev server (`localhost:5173`, Supabase project from `.env`), logged in as the test account you gave me. **50 files** in `docs/ui-polish/before/`:

- 8 screens x 3 widths (1440, 1024, 768) x 2 themes = 48, named `<screen>-<light|dark>-<width>.jpg`: dashboard, settings-preferences, reports, messages, patients, alerts, assign-exercise, patient-profile.
- 2 extras: `settings-preferences-FOCUSED-dark-1440.jpg` (the tiled chevron) and `messages-thread-open-dark-1440.jpg` (invisible names and the send button).

Caveats, so the after set can be compared fairly:
- The browser pane is about 800 px wide, so every shot is downscaled to 800 px (the 1440 shots are 800x500, the 768 dark set is 614 wide at scale 0.8). Layout is real; fine text is small. The after set will use the same method.
- Dark theme was set by adding the `dark` class to `<html>` (the same thing `useTheme` does), not through Settings.
- Data: 5 patients, 0 alerts, 0 sessions, 0 messages. So the Alerts list, an unread badge, long names and message bubbles are not visible in these shots. I will seed nothing (that would write to the database); B4 will check those states with injected DOM or by reading the template, and say so.
- The test account's real Supabase data is on screen. Do not commit these images anywhere public without checking that is fine; they show patient names and emails (example.com style).

---

## 5. Proposal (locked tokens only; no new colours)

### 5.1 Stat card
- One row for icon + label (icon 20px in a 40px tinted tile left, label to its right, 14px slate-600), the **number below it as the dominant 32px/700 element**. Height follows content (no `min-height`).
- Padding 24px (`--spacing-6`, already the `.sl-card` value), gap 8px between rows. Drop the column gap of 16px.
- Surface: **the same token as `.dash-card`** (`var(--bg-card)` / `--border` / `--shadow-card`), so it is correct in both themes. Implemented inside `StatCard.vue` scoped CSS; no prop changes.
- Context line only if real. With the four fakes gone, the card shows number + label only (calm). `trend` prop stays in the contract but unused.
- Status by icon + text, not colour alone (the tile tint is decorative; meaning is in the label text and the icon shape).
- Contrast: label slate-600 on card passes 4.5:1 light; in dark use `--text-secondary` (#CBD5E1 on #1E293B, about 9.5:1). Number slate-900 / `--text-primary`. Icons use the same text colour or `--color-primary` on its tint (>=3:1; will be measured).

### 5.2 Quick Actions
One pattern: a full-width, left-aligned, 44px-min button with a 20px Lucide icon + label, all four identical in shape (`sl-btn sl-btn-secondary` look). The one primary action (**Add New Patient**) is distinguished the same way as everywhere else in the product: the `primary` variant (`--color-primary-solid` fill, white text), the other three stay secondary. Visible `:focus-visible` ring (the existing `0 0 0 3px rgba(14,165,233,.2)` token plus a 2px solid outline so it survives dark). Icons: `user-plus`, `clipboard-check`, `file-text`, `bell`.

### 5.3 Single icon set: Lucide (validated)

| | Web | Android |
|---|---|---|
| Package | `lucide-vue-next` ^1.0.0, **already installed**, ISC licence, named imports tree-shake (already used in 11 files) | see below |
| Recommendation | Keep. Add one wrapper component | `com.composables:icons-lucide-android` **2.2.1** (Maven Central, last published 2025-12-18, MIT; ships Lucide as per-icon vector **drawables**, used as `painterResource`) |
| Why | no new dependency | drawables are plain Android resources: **no Kotlin/Compose version coupling** (project: Kotlin 2.1.10, Compose BOM 2024.12.01, AGP 9.1.0, minSdk 26), and release already has `isShrinkResources = true` so unused icons are stripped. The Kotlin `ImageVector` flavour (`icons-lucide` 1.1.0, Dec 2024) is the other option; it is not newer and adds many generated classes |
| Alternative | | convert only our ~60 icons to VectorDrawables by hand (no dependency, a bit more work) |
| Size impact | negligible after shrink | will be **measured** in B6 (release APK before/after) and reported; if the library's resource naming/min-SDK doesn't fit, I fall back to hand-converted VectorDrawables |

Unverified before B6 (stated, not assumed): exact resource-name pattern (I expect `lucide_ic_<name>`), that every Android name in 2.6 exists, and the real APK delta. The Lucide-version it tracks is not stated on its page.

**Rules (both platforms), to be stored in `docs/icon-set.md` in B2 and mirrored in STREAM in B6:**
- Sizes: 20px in nav and in buttons with text; 24px icon-only; 16px in table cells (Android: 20.dp / 24.dp / 16.dp).
- Stroke: 2px, 24px grid. No filled variants. No emoji as icons anywhere.
- Colour: inherit the text colour (`currentColor` / `LocalContentColor`); semantic colours only for status.
- Accessibility: decorative icons `aria-hidden="true"` (Android `contentDescription = null`); icon-only buttons carry `aria-label` / `contentDescription`; touch target >= 44px / 44dp.
- Mapping table: section 2.6 is the single semantic-name -> Lucide-name mapping both platforms follow.

Web wrapper (B2): `src/components/shared/AppIcon.vue`, props `name` (a Lucide component), `size` (`'sm'|'md'|'lg'` = 16/20/24), optional `label`. `aria-hidden="true"` when no `label`, `role="img" aria-label` when given; colour via `currentColor`; no stores/props contracts touched.

### 5.4 Messages (B4)
- Names: `<strong>` gets `min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap`, plus `title` and an `aria-label` on the row; theme-correct text colours on the shell and bubbles.
- Send: shared icon-button, `inline-flex` centred, 44x44, `AppIcon name=Send size=md`, `aria-label="Send message"` (already present).
- Verify list, thread, empty state, long names, unread badge, light/dark, 1440/1024/768.

---

## 6. Risks
- **Locked spec vs dark mode.** `stream-locked.css` says it is intentionally light-only; the portal nonetheless ships a dark theme. Every `.sl-*` surface (`sl-card`, `sl-input`, `sl-btn-secondary`, `sl-alert-item`, `sl-dropdown__panel`) is white in dark. B3/B4 fix the stat card, quick actions and messages shell only; the rest remains and is listed here, not silently changed.
- `StatCard` is shared (Dashboard 4, Reports 2, Admin 3): the redesign changes 9 cards. I will screenshot all three screens and flag the changes.
- `.sl-card`/`AppCard` are not touched globally; fixes are scoped to the components and views named.
- Removing `trend` text changes the visible Dashboard copy by design.
- Android: replacing 171 usages across 25 files touches Roborazzi baselines (`BaselineSamples`, each at 1.0/1.3/2.0x). ML golden tests and `MlOutputsGoldenTest` are not in scope and will be byte-compared before and after.
- Gradle baseline was a cached green; warning count will be re-measured.

## 7. Deliberately NOT changed
Stores, Supabase calls, props contracts, emits, routes, validation, ViewModels, navigation, golden/ML tests, `.idea/*`, `PRODUCT.md`, `.claude/`, `supabase/.temp/`, the locked spec file `stream-locked.css`, dark-mode inputs, Reports "Apply filters" button, stat-card label wording (pending your decision), real trend/delta data.

---

## 8. Findings added during Phase B (not fixed, for your decision)

1. **Alerts: patient names are invisible in dark mode** (found in B5c with injected sample alerts, `docs/ui-polish/after/B5c/alerts-FAKEDATA-dark-1440-NAMES-INVISIBLE.jpg`). Same root cause as Messages: `.sl-alert-item` is `background:#fff` while its text inherits the theme's light colour. Measured 1.1:1. Real alerts would hit this; the test account has none.
2. **Admin: the "Therapist Management" card is white in dark mode** (seen in the harness mount, `docs/ui-polish/after/B5b/admin-HARNESS-dark-1440.jpg`), with a faint "No therapists found". Not touched by B5; the Admin screen cannot be opened with the test account.
3. **Password show/hide buttons are 28x28 px** (Login, Register, Add Therapist): below the 44px target. They sit inside the input, so enlarging them needs a layout decision. They now have accessible names.
4. **Focus ring on `AppButton`** is white + `--primary` (#0EA5E9), about 2.8:1 against white, slightly under the 3:1 guideline for focus indicators.
5. **Selected-exercise tag remove buttons (Assign)** are about 20px targets.
6. **Responsive layout (3.6)** and the **Reports filter bar in dark** are unchanged apart from the 768px Dashboard fix.
7. **Harness side effect:** mounting `AdminView` inside the running page (B5b verification) invalidated the dev-server session; I had to log in again. No data was written.

## 9. Correction to section 5.3 (Android icon library)

Section 5.3 recommended `com.composables:icons-lucide-android` 2.2.1 as "per-icon vector drawables with no Kotlin/Compose coupling". That was wrong. Its POM shows it is Kotlin code compiled with Kotlin 2.2.21 and depends on Compose foundation 1.9.3; this project is on Kotlin 2.1.10 and Compose BOM 2024.12.01, so it would have forced upgrades. The older `icons-lucide` 1.1.0 depends on JetBrains Compose Multiplatform artifacts. B6 therefore generates the ~70 icons the app uses from the portal's own `lucide-vue-next` data (`tools/gen-stream-icons.mjs` in the Android repo): no dependency, no resources, same glyphs as the web. Release APK size: 61,739,264 bytes before, 61,740,152 after (+888 bytes; `material-icons-extended` was removed, but R8 had already been stripping it).
