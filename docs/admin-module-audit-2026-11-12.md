# STREAM portal: Administration module audit against the new backend

Date: 2026-11-12 · Repo: `stream-frontend` · Backend: project `bxunyqjcjpfarjcywmlx`

This supersedes `docs/admin-module-audit-2026-11-11.md`, which audited the OLD project
(`enatklmakcnxqnlhujxi`) before the trust model was moved to the server.

**How this was checked.** Phase 1 was read-only. Frontend claims come from the source at the
line given. Backend claims come from the contract in the task, cross-read against the migration
files in `supabase/supabase/migrations/2026111110*.sql` (column grants, policies, function
bodies) and the deployed `invite-therapist` source. Nothing was run against the live database
as an admin or a therapist: I cannot log in. "Fails with 42501" below therefore means "the
column is not in the grant list / no policy allows it", not "I watched it fail".

Severity: **P0** exploitable exposure or data loss now · **P1** a main flow is broken or
misleading · **P2** functional defect or hardening · **P3** hygiene.

No P0 was found. The server now enforces everything the old client pretended to enforce, so
the remaining problems are broken screens, not open doors.

---

## a) What AdminView does today

`src/views/AdminView.vue` is one page: three stat tiles, a therapist table, an edit modal and
`AddTherapistModal`. All data access is in `src/stores/adminStore.ts`.

| # | Sev | Action | Evidence | Under the new backend | Fix |
|---|---|---|---|---|---|
| A1 | P1 | Create therapist | `adminStore.ts:113-142`: anon-client `auth.signUp`, then `users` upsert with `role:'therapist'`, then `therapist_profiles` insert | **Fails.** `users` allows insert only for your own id with `role='patient'` and update only of `full_name`; `therapist_profiles` has no INSERT grant. The `signUp` succeeds first, so each attempt leaves an orphan patient-role account. | Replace with the `invite-therapist` Edge Function (P6). |
| A2 | P1 | Admin chooses and re-reads the therapist's password | `AddTherapistModal.vue:60, 95, 231` | Wrong model: the admin should never pick a password. | Server-generated temporary password, shown once (P6). |
| A3 | P1 | Deactivate / reactivate | `adminStore.ts:198-201, 221-224`: direct `update({ is_active })` | **Fails with 42501** (`is_active` is not in the UPDATE grant). | `admin_set_therapist_active` (P5). |
| A4 | P1 | Row-action failures are silent | `AdminView.vue:334-341` ignores the store result; `adminStore.error` is never rendered | With A3 failing, clicking Deactivate does nothing and says nothing. | Toast + inline error on every action (P5, P10). |
| A5 | P1 | Edit therapist (name, email, clinic, licence) | `adminStore.ts:161-182` | **Fails**: `license_number` is not grantable; the update policy is self-only; `users.email` is not writable. | No admin function exists for editing these fields. Removed from the UI; see "Database changes" in the summary. |
| A6 | P1 | "Total Patients" tile | `adminStore.ts:95` counts `patients` directly | **Always 0**: admins have no direct read on `patients`. No error is raised, so the tile lies. | `admin_overview()` (P4). |
| A7 | P1 | "Active Sessions" tile | `adminStore.ts:96` counts `sessions` where `status='in_progress'` | **Always 0** for the same reason, and the definition is wrong: an in-progress session is not a health signal. | "Stuck sessions" from `admin_overview().sessions.stuck` (P4). |
| A8 | P2 | Stats errors swallowed | `adminStore.ts:104-106` logs to console only | A failed fetch shows zeros. | Error state per section (P4). |
| A9 | P2 | Therapist list | `adminStore.ts:66-69` reads `therapist_profiles` joined to `users` | **Works** (both are directly readable by admins) but has no verification status, no last sign-in, and `is_active !== false` (`:79`) treats unknown as active. | `admin_list_users()` + a direct `therapist_profiles` read for clinic and licence (P5). |
| A10 | P2 | No patients view, no assignment, no audit log | n/a | The functions exist; the UI does not. | P7, P8. |

Tables touched: reads `therapist_profiles`, `users`, `patients`, `sessions`; writes `users`,
`therapist_profiles`. After this work the admin code reads `therapist_profiles` and
`admin_audit_log` directly and writes nothing directly.

## b) How the admin role is enforced client-side

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| B1 | P3 | The role comes from `public.users.role`, read at login and session restore | `authStore.ts:49, 59-61, 41` | Fine: the client cannot write `role`, so the value is trustworthy as a display hint. |
| B2 | P3 | `/admin` is gated by a router guard | `router/index.ts:75, 99-101` | Correct. Kept and extended (c). |
| B3 | P3 | Sidebar link is hidden by `v-if` | `AppSidebar.vue:41-47` | This is the ONLY protection for the link, and that is acceptable: every admin read and write is checked again by the database (`is_admin()` in each function and policy). A non-admin who forces the page open gets "Administrator access is required", not data. |
| B4 | P2 | "Deactivated therapists cannot log in" is client-only and now contradicts the backend | `authStore.ts:91-93` throws on `is_active === false` | The server already cuts data access. The client should let them in and explain (e). |

There is no place where UI hiding is the only thing standing between a non-admin and admin
data or an admin write.

## c) Where login lands each role

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| C1 | P1 | Admins land on the therapist dashboard | `LoginView.vue:147` and `router/index.ts:104-106` both hard-code `/dashboard`; `/` redirects there too (`:9`) | Role-aware landing: admin goes to `/admin`. |
| C2 | P2 | Admins can open every therapist page; all are empty for them and are fed `therapistId=''` | `DashboardView.vue:6`, `PatientsView.vue:6`, sidebar `AppSidebar.vue:12-39` shows the therapist menu to admins | Admins are redirected from therapist routes to `/admin`; the sidebar shows only Administration and Settings to admins. |
| C3 | ok | Non-admin opening `/admin` by link or URL | `router/index.ts:99-101` runs on every navigation including a cold load (the guard awaits `checkAuth()` at `:87`) | Confirmed by reading; redirected to `/dashboard`. Kept. |
| C4 | ok | Admin reaching `/admin` | same guard, `isAdmin` true | Confirmed by reading. |
| C5 | P2 | Patients who sign in are logged out with only a console message | `router/index.ts:93-97`, `authStore.ts:59-61` | The login form already shows the store's "Access denied" text; unchanged. |

## d) Code paths broken by the new backend

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| D1 | P1 | Therapist self-registration is still reachable and now half-works in the worst way | Route `router/index.ts:17-22`; `RegisterView.vue:213`; `authStore.register` `:263-332`; "Sign up" link `LoginView.vue:72-75` | `signUp` creates a real auth user (a patient-role account), then the `users` upsert with `role:'therapist'` and the profile upsert both fail. The visitor sees an error and an orphan account exists. **Remove** the view, the store method and the link; `/register` redirects to `/login`. |
| D2 | P1 | Settings cannot save the profile at all | `SettingsView.vue:304-307` sends `license_number`; `authStore.ts:16` allows it in the type; `:189-191` writes it | 42501 on every save, reported as a native `alert('Failed to update profile')`. Drop `license_number` from the allow-list and the payload. |
| D3 | P1 | The licence number shown in Settings is hard-coded demo data | `SettingsView.vue:257, 419`: `license: 'PT-12345'` | Every therapist sees `PT-12345`, and before D2 broke saving, Save wrote it over the real value. Show the real `therapistProfile.license_number`, read-only, with a note. |
| D4 | P1 | Add Patient fails for every therapist | `AddPatientModal.vue:145-160` inserts `adherence_rate`, `total_sessions`, `avg_accuracy`, `current_streak` | Those four columns are not in the INSERT grant, so the whole insert is rejected. `therapist_id` itself is right when the profile is loaded (`:135`). Remove the four columns; take `therapist_id` only from the caller's own profile. |
| D5 | P2 | Add Patient trusts a prop for `therapist_id` | `AddPatientModal.vue:135`: `props.therapistId \|\| authStore.therapistProfile?.id` | The server rejects anything but the caller's own id, so this is correctness, not security. Use the store value only. |
| D6 | P1 | Assigning an exercise plan fails | `exerciseStore.ts:133-143` updates `patients.therapist_id` before creating the plan and throws on error | Therapists cannot UPDATE patient rows (and `therapist_id` is never client-writable). Remove the update: assignment is an admin action, and the plan insert policy already requires the patient to be the caller's. |
| D7 | P3 | Dead writers to `patients` | `patientStore.ts:242-272` `updatePatientStatus` (updates `status`), `:274-320` `createPatient` (no `therapist_id`, stats columns) | Both would fail; neither is called anywhere. Left in place (not in scope), listed for deletion. |
| D8 | ok | `users.role_claimed` | grep: only in the generated types | Not read anywhere. |
| D9 | ok | Direct `users.update({ role })` | grep | None. The only role writes were the two upserts in A1 and D1, both removed. |
| D10 | P2 | `authStore.updateProfile` writes `users.full_name` first, then the profile | `authStore.ts:176-198` | Allowed, but if the second write fails the two names diverge. Reordered: profile first. |
| D11 | P3 | Settings shows an editable Email field that is never saved | `SettingsView.vue:60-61` | Email is not client-writable. Made read-only. |
| D12 | P3 | Two throwaway anon clients exist only for `signUp` | `authStore.ts:23-31`, `adminStore.ts:46-54` | Removed with D1 and A1. |

## e) What a pending, rejected or deactivated therapist sees today

| # | Sev | State | Today | Evidence |
|---|---|---|---|---|
| E1 | P1 | Deactivated | Cannot get in: "Account deactivated. Please contact your administrator." on the login form, and the session is discarded on reload. Contradicts the backend, where login works. | `authStore.ts:91-93` |
| E2 | P1 | Pending | Logs in to a normal-looking dashboard with zero patients, "No patients yet" and working "Add Patient" / "Assign Exercise" buttons that fail on submit with raw database text in a native alert. Nothing says why. | no read of `verification_status` anywhere in `src/` |
| E3 | P1 | Rejected | Same as pending. | same |

**Proposed and built (P3):** `authStore` derives one access state from the therapist's own
profile row, which they can always read: `deactivated` if `is_active` is false, else `rejected`
or `pending` from `verification_status`, else `active`. Any state but `active` routes every
therapist page to `/account-status`, which says exactly what is true:

- pending: "Your account is awaiting verification by an administrator."
- rejected: "Your account was not verified." (ask the administrator; no reason is exposed to the client)
- deactivated: "Your account has been deactivated."

Each explains that patient data is unavailable until an administrator changes it, and offers
"Check again" (re-reads the profile row) and "Sign out". Settings stays reachable so a new
therapist can change the temporary password while waiting.

## f) UI conformance (existing admin screen)

| # | Sev | Finding | Evidence |
|---|---|---|---|
| F1 | ok | One `<h1>`, from `PageHeader` | `AdminView.vue:49` |
| F2 | P3 | Section heading is an `h3` directly under the `h1` | `AdminView.vue:94` |
| F3 | ok | 1160px column comes from the shell | `App.vue:57-59` |
| F4 | P2 | Off-grid sizes: avatar 34px, search 36px high and 240px wide, `gap: 6px`, radius 10px | `AdminView.vue:404, 418, 500-501, 620, 670` |
| F5 | P2 | Hand-rolled table, avatar, spinner; per-view button CSS that re-implements `AppButton` | `AdminView.vue:125, 139, 114, 530-598, 676-698` (`AppTable`, `AppAvatar`, `AppSkeleton`, `AppTabs` exist and are unused) |
| F6 | P2 | Hard-coded colours | `AdminView.vue:504, 579, 668-669, 703`; patients tile uses `--purple` (`:73`) |
| F7 | P1 | Native `confirm()` for deactivation; 8 native `alert()` calls in the portal | `AdminView.vue:335`; `SettingsView.vue:316-409`; `AddPatientModal.vue:449` |
| F8 | P2 | No toast component | none in `src/components/shared/` |
| F9 | P1 | `AppModal` has no focus trap, no Esc, no initial focus, no focus return; it is hard-coded white (`bg-white`, `text-slate-900`) so dark mode needs per-view overrides | `AppModal.vue:6-36`; override at `AdminView.vue:362-370` |
| F10 | P2 | Search field has a placeholder but no label; row buttons are "Edit", "Deactivate" with no therapist name; table has no caption or `scope` | `AdminView.vue:98-102, 155-173, 125-134` |
| F11 | P2 | Search input removes the focus outline and only changes the border colour | `AdminView.vue:425, 429-431` |
| F12 | P2 | Contrast, light mode, 14px semibold on white: `--primary` 2.77:1, `--error` 3.76:1, `--success` 2.54:1, used as the text colour of Edit / Deactivate / Reactivate | `AdminView.vue:538, 556, 573` (ratios from the previous audit, tokens unchanged in `main.css:18, 33, 35`) |
| F13 | P2 | Loading is a spinner in a 300px blank block; one empty message for "no data" and "no match"; errors never shown | `AdminView.vue:113-121` |
| F14 | P2 | Table has no horizontal scroll; header controls do not wrap | `AdminView.vue:390-405, 458-461` |
| F15 | P2 | The shell itself is desktop-only: fixed 224px sidebar and matching content margin with no breakpoint, so at 375px the content column is about 150px wide | `AppSidebar.vue:120-123`, `App.vue:50`, `main.css:99-100` ("deferred to the responsive-layout pass") |

F15 is outside this task (it affects every route). The new admin screens are built to fit their
container at any width; they cannot be comfortable on a phone until the shell collapses its
sidebar. Listed under decisions.

## g) Secrets

| # | Sev | Finding | Evidence | Fix |
|---|---|---|---|---|
| G1 | ok | No service-role or secret key in `src/`, `.env` or `.env.example` | grep for `service_role`, `sb_secret`; `.env` variable NAMES only: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_NAME`, `VITE_APP_VERSION` | none |
| G2 | ok | The key in `.env` is a publishable key and the URL is the new project | checked by prefix (`sb_publishable_`) and project ref only; values not printed | none |
| G3 | ok | `.env` is ignored and not tracked | `.gitignore`, `git ls-files .env` empty | none |
| G4 | P2 | `.env` WAS committed once and is still in history | added in `3f3b6a4`, removed in `f16e2ad` ("...newly rotated VITE_SUPABASE_ANON_KEY") | The commit message says the key was rotated, and it belonged to the old project. It was an anon key, public by design. Confirm the rotation happened; no history rewrite needed. I did not open that blob. |
| G5 | P3 | The variable is still called `VITE_SUPABASE_ANON_KEY` though it holds a publishable key | `supabase.ts:7` | Cosmetic. Left alone (renaming needs a matching change in the deploy secrets). |

## h) Is `src/services/database.types.ts` stale?

**Yes (P1 for this work).** It was generated from the old project (`PostgrestVersion "14.5"`,
line 13). It has no `admin_audit_log`, none of the `admin_*` functions, no `verification_status`,
`verified_at`, `verified_by` or `deactivated_at`. A second, newer file `src/types/database.ts`
(untracked, imported by nothing) matches the new project.

Regenerate with:

```bash
npx supabase gen types typescript --project-id bxunyqjcjpfarjcywmlx > src/services/database.types.ts
```

Note for whoever reads the output: the generator marks every column returned by
`admin_list_users()` and `admin_list_patients()` as non-null, but several are null in practice
(`last_sign_in_at`, `therapist_profile_id`, `verification_status`, `is_active`, `therapist_id`,
`therapist_name`, `last_session`). `adminApi.ts` declares its own row types with the real
nullability.

---

## Build order

| Phase | Contents |
|---|---|
| P2 | Regenerate types; `src/services/adminApi.ts` (typed wrappers, one error mapper) |
| P3 | Role-aware guard and landing; remove self-registration; `/account-status` |
| P4 | Overview tab from `admin_overview()` and `admin_message_stats()` |
| P5 | Therapists tab with verify / reject / set pending / deactivate / reactivate |
| P6 | Invite therapist modal, one-time temporary password |
| P7 | Patients tab with assign / reassign / unassign |
| P8 | Audit log tab |
| P9 | Portal fixes D2, D3, D4, D5, D6, D10, D11 |
| P10 | Accessibility and responsive pass; `AppToast` + `useToast`; `AppModal` focus handling |

## Decisions taken so the work could continue (say if you want any reversed)

1. **Self-registration is removed, not hidden.** `/register` redirects to `/login`; the login
   page says accounts are created by an administrator.
2. **"Edit therapist" is removed.** There is no admin function to change a therapist's name,
   clinic, licence number or email, and direct writes are forbidden. If you want it back it
   needs a database function (see the final summary).
3. **Admins do not see the therapist pages.** They land on `/admin`, the sidebar shows
   Administration and Settings only, and therapist routes redirect to `/admin`.
4. **Restricted therapists get one status page** instead of empty screens; Settings stays open.
5. **No design doc for `AppToast` was found** (only a one-line mention in the previous audit and
   a `--z-toast` token in `design/stream-portal.html`). I built the minimal version the task
   describes: `aria-live`, auto-dismiss, sticky errors.
6. **`AppModal` and `AppTable` were extended in place** (focus trap, Esc, focus return, themed
   surface; optional caption and column scope) rather than forked, because the admin module is
   their main consumer and the other callers only gain.

## Decisions I need from you

1. Should admins be able to edit a therapist's licence number or clinic? (Needs a function.)
2. Mobile: is the shell's sidebar collapse (F15) wanted now? Without it no page is usable at phone width.
3. Delete the dead `patientStore.createPatient` / `updatePatientStatus` (D7)?
