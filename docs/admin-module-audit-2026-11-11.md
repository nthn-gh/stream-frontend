# STREAM: Administration module audit (read-only)

Date: 2026-11-11 · Project: `nthn-gh-STREAM` (`enatklmakcnxqnlhujxi`, ap-northeast-1) · Repo: `stream-frontend`

**Scope of this pass.** No code, migration or schema change was made. The live database was read through catalog queries. Behavioural claims were checked with simulated roles inside one transaction that always ends in an exception (so nothing can commit). After the run I confirmed 0 `sim-*` auth users, 0 `SIM*` patients, and unchanged counts (16 auth users, 2 public users, 1 patient, 1 therapist profile). The service-role key was not used and does not appear in `src/`, `.env` or `.env.example` (only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`).

Legend: **[C]** confirmed against current code or live DB · **[S]** confirmed by simulated-role run (appendix A) · **[I]** inference, not proven.

---

## 0. Headline

1. **The Admin Panel only half works, and its server-side protection is thin.** The admin has RLS branches on exactly two tables, `users` and `therapist_profiles` [C]. On everything else (patients, sessions, alerts, messages, exercises) an admin JWT is just an ordinary user who sees nothing [S]. "Total Patients" and "Active Sessions" on the panel are always 0 under a real admin login (owner sees 3 patients and 11 sessions in the simulation; admin sees 0 and 0).
2. **"Deactivate" is cosmetic.** It sets `therapist_profiles.is_active=false`. The only check is in the browser (`authStore.ts:91`). A deactivated therapist still reads patient data and can flip `is_active` back to true themselves [S].
3. **Anyone who signs up can become a therapist.** A fresh user can set their own role to `therapist`, insert a therapist profile with a made-up license number, and then read every unassigned patient [S]. `license_number` is never verified.
4. **Both P1s the admin module depends on are still open on the live DB.** The repo contains the fix migrations (`20261026`, `20261027`), but the live catalog shows they were never applied [C][S]. Live `list_migrations` is also empty, so there is no applied-migration ledger at all.
5. **No admin user exists** (0 rows with `role='admin'`, confirmed today). The first admin has to be created by the DB owner, because the guard trigger blocks self-assignment.

---

## 1. Part 1: Frontend inventory

### 1.1 Everything admin-related (file:line)

| Concern | Location |
|---|---|
| Role type | `src/types/index.ts:11` `UserRole = 'therapist' \| 'patient' \| 'admin'` |
| `isAdmin` computed | `src/stores/authStore.ts:41` (`user.role === 'admin'`) |
| Role gate at login/session restore | `authStore.ts:59-61` (only therapist/admin allowed in) |
| Deactivation check (client only) | `authStore.ts:89-94` (throws if `profile.is_active === false`; skipped for admins) |
| Self-registration as therapist | `authStore.ts:263-332`: `signUp` with `role:'therapist'` metadata, then upserts `users.role='therapist'` (`:297-304`) and `therapist_profiles` (`:311-319`) |
| Route | `src/router/index.ts:71-76` `/admin`, `meta.requiresAdmin` |
| Guard | `router/index.ts:80-109`; admin check `:99`; login redirect `:104-106` always to `/dashboard` |
| Sidebar link | `AppSidebar.vue:41-48` (`v-if user.role === 'admin'`); label `:60-61` |
| Page | `src/views/AdminView.vue` (the only admin view) |
| Store | `src/stores/adminStore.ts`: `fetchTherapists :62-89`, `fetchStats :91-107`, `createTherapist :109-152`, `updateTherapist :154-192`, `deactivateTherapist :194-215`, `reactivateTherapist :217-238` |
| Create-therapist modal | `src/components/modals/AddTherapistModal.vue` (calls store `:225`, shows the typed password back at `:95`) |
| DB helper in types | `src/services/database.types.ts:711` `is_admin` |
| Second anon-key client | `adminStore.ts:46-54` and `authStore.ts:23-31` (`createIsolatedSupabaseClient`, used only for `signUp`) |

Supabase calls made by the admin code:

| Action | Tables | Statement |
|---|---|---|
| List therapists | `therapist_profiles` join `users` | `select *, users!user_id(...)` |
| Stats | `therapist_profiles`, `patients`, `sessions` | three `count` heads |
| Create | `auth.signUp` (anon client) → `users` → `therapist_profiles` | upsert, then insert; three non-atomic steps |
| Edit | `therapist_profiles` then `users` | updates `full_name` and **`users.email` only** |
| (De)activate | `therapist_profiles.is_active` | update |

No admin code touches `messages`, `exercises`, `patients` writes, storage or any RPC.

### 1.2 Client-side vs server-side enforcement

| Control | Client | Server | Verdict |
|---|---|---|---|
| Reaching `/admin` | router guard `:99`, sidebar `v-if` | none beyond RLS on the tables it reads | UI hiding is the only protection for the *page*. Harmless, because the data calls are RLS-gated, so a non-admin sees an empty table (`users`/`therapist_profiles` admin branches are `is_admin()`). |
| Reading therapist list | n/a | `Admins can select therapist_profiles` / `... users` (`is_admin()`) | Server enforced [C][S] |
| Create/edit/deactivate writes | n/a | `Admins can insert/update ...` (`is_admin()`) | Server enforced [S] |
| **"Deactivated therapists cannot log in"** | `authStore.ts:91` only | **nothing** | **UI-only protection.** [S] inactive therapist still reads patients (`t1_inactive_reads_patients = 2`) and `t1_inactive_self_reactivate = rows=1`. Auth session is not revoked or banned. |
| "Role is admin" | `authStore.isAdmin` from `public.users.role` | `guard_users_privileged_columns` blocks self-assignment of `admin` (`p2_self_assign_admin_role → 42501`) | Good [S] |
| License verification | none | none | Missing |

### 1.3 Each current admin action vs RLS, under an admin JWT

Simulated with `request.jwt.claims.sub` = a temporary admin, role `authenticated` (appendix A):

| Action | Policy that permits it | Works as admin JWT? |
|---|---|---|
| List users / therapists | `Admins can select users`, `Admins can select therapist_profiles` | Yes (9 of 9 users, 3 of 3 profiles visible) |
| Create therapist: `users` upsert | `Admins can insert users` + `Admins can update users` (upsert = insert … on conflict update) | Yes, `rows=1` |
| Create therapist: profile insert | `Admins can insert therapist_profiles` | Yes, `rows=1` |
| Edit name/clinic/license | `Admins can update therapist_profiles/users` | Yes, `rows=1` |
| Edit email | same policies, but only `public.users.email` changes | Runs, but is functionally wrong (A-08) |
| Deactivate / reactivate | `Admins can update therapist_profiles` | Yes, `rows=1`, but ineffective (A-01) |
| Stats: patient count | **no admin policy on `patients`** | **No: returns 0** (owner 3) |
| Stats: active sessions | **no admin policy on `sessions`** | **No: returns 0** (owner 11) |
| Reassign a patient | **no UPDATE policy for admin on `patients`** | **No: `rows=0`** |
| Edit/delete exercises | **no write policy for anyone** | **No: `rows=0`** |
| Read messages / alerts | none for admin | 0 rows (by design for messages) |

One caveat on the `createTherapist` flow: the `signUp` happens from an anon client. With email confirmation on (the 14 orphan auth users are all unconfirmed, see 2e), the new therapist cannot log in until they confirm. The admin sees a "success" screen with a password they typed.

### 1.4 UI conformance (AdminView.vue and its modals)

Tokens verified in `src/main.css`: `--primary #0EA5E9`, `--teal #14B8A6`, `--navy #030213`, DM Sans (`main.css:208`).

| Area | Finding | Where |
|---|---|---|
| Headings | One `h1` via `PageHeader` (good). Section title is an `h3.h4` with no `h2` above it: skipped level. | `AdminView.vue:49, 94` |
| Shared components | Uses PageHeader, AppCard, AppBadge, AppButton, AppModal, StatCard, AppIcon. **Does not use** `AppTable` (hand-rolled `.data-table`), `AppAvatar` (hand-rolled `.therapist-avatar`), `AppTabs`, `AppDropdown` (native `<select class="sl-select">`), `AppSkeleton` (custom spinner). Toast: no `AppToast` component exists. | `:104, 125, 139, 113` |
| Native dialogs | `confirm()` for deactivation, the only `confirm()` in `src/` | `:335` |
| Error state | `adminStore.error` is **never rendered**. A failed fetch shows "No therapists found". Edit modal shows its own error; row actions (deactivate/reactivate) swallow failures silently. | `:118-121, 334-341` |
| Loading | Spinner, 300px blank block; no skeleton. Row buttons disable only via the global `isLoading`. | `:113-115` |
| Empty state | One generic string for both "no data" and "filter matches nothing". | `:118-121` |
| Colour tokens | Hard-coded colours: `rgba(16,185,129,.08)`, `rgba(239,68,68,.08/.3)`, `white`, `rgba(255,255,255,.4)`. Stat gradient for patients uses `--purple`, which is outside the Sky/Teal/Navy palette. | `:579, 668-669, 504, 703, 73` |
| 8px grid / sizes | Off-grid or hard-coded: avatar 34px, input 36px, buttons 32/44/48px, `gap: 6px`, `radius: 10px/12px`, search width 240px, form `gap: 16px` literal. | `:405, 420, 500, 583, 619, 635, 671` |
| Duplicated button CSS | `.btn-ghost/.btn-danger/.btn-reactivate/.btn-secondary` redefine `AppButton` look per view. | `:530-598, 676-698` |
| Contrast (computed) | Light mode, 14px/600 text on card: `--primary` 2.77:1, `--error` 3.76:1, `--success` 2.54:1 → **fail WCAG AA 4.5:1** for Edit / Deactivate / Reactivate labels. `--text-muted` on `--bg-hover` 5.03:1 passes. Dark mode: all pass (4.81 – 7.61). | `:530-580` |
| Keyboard / focus | Search input has only a placeholder (no `<label>`/`aria-label`). Table has no caption/`scope`. Row actions have no accessible name carrying the therapist's name ("Edit", "Deactivate" ×N). Search input uses `outline:none` and swaps only the border colour. | `:96-102, 125-135, 154-173, 424` |
| Tablet / mobile | Stats grid collapses at 900/600px. **Table does not**: no horizontal scroll wrapper, five columns with action buttons, so it overflows at phone width. Header controls (`240px` search + select) don't wrap. | `:384-388, 458-480, 710-724` |
| Landing / nav | Admin login always lands on `/dashboard` (`router:104`, `LoginView.vue:147`) which is the therapist dashboard and feeds `therapistId=''` into patient components because admin has no profile (`DashboardView.vue:6`, `PatientsView.vue:6`). Sidebar shows therapist nav to admins; every one of those pages is empty for them under RLS. | `AppSidebar.vue:15-39` |

---

## 2. Part 2: Database scan (live, read-only)

### 2a. Tables, RLS, row counts

| Table | RLS | Rows | Admin policy? |
|---|---|---|---|
| alerts | on | 0 | no |
| exercise_plans | on | 5 | no |
| exercise_repoint_backup_20261021 | on, **no policies** | 2 | no (backup, no PK) |
| exercises | on | 7 | no (and no write policy for anyone) |
| exercises_dedupe_backup_20261021 | on, **no policies** | 4 | no (backup, no PK) |
| messages | on | 0 | no |
| notifications | on | 4 | no |
| patients | on | 1 | **no** |
| plan_exercises | on | 5 | no |
| progress_metrics | on | 0 | no |
| session_logs | on | 3 | no |
| session_notes | on | 0 | no |
| sessions | on | 11 | **no** |
| therapist_profiles | on | 1 | yes (all 4 commands) |
| users | on | 2 | yes (all 4 commands) |

None are `FORCE`d. Admin count today: **0**. Therapists: 1. Patients (users): 1.

### 2b. Policies (pg_policies)

Admin branches exist **only** on `users` and `therapist_profiles`: eight policies `Admins can {select,insert,update,delete} ...`, all `TO public` using `is_admin()`.

Duplicate permissive policies (same command, same intent, OR-ed together; the looser one wins):

| Table | Command | Duplicates |
|---|---|---|
| exercises | SELECT | `Anyone can view exercises`, `Therapists can read all exercises` (both `public`, `auth.role()='authenticated'`), `exercises_read_all` (`true`) |
| messages | INSERT | `Users can send messages` (public) + `messages_insert`: **both `sender_id = auth.uid()` only** |
| messages | SELECT | `Users can read their own messages` (public) + `messages_select` |
| notifications | SELECT / UPDATE | `Users can read/update their own notifications` (public, convoluted subselect) + `notifications_select/_update` |
| patients | SELECT | `Patient can read own profile` + `patients_self_select` + `patients_self_link_r` |
| patients | UPDATE | `Patient can update own profile` (public) + `patients_self_update` + `patients_self_link_u` |
| patients | INSERT | `Patient can insert own profile` (public, any `therapist_id`) + `patients_therapist_insert` |
| therapist_profiles | SELECT/INSERT/UPDATE | `*_own` (public) overlapped by `Admins ...` |
| users | SELECT/INSERT/UPDATE | `users_*_own` overlapped by `Admins ...` |

The full policy dump is reproducible with the query in appendix B.

### 2c. Functions

| Function | SECURITY DEFINER | search_path | EXECUTE |
|---|---|---|---|
| `is_admin()` | yes | `public` | PUBLIC, anon, authenticated, service_role |
| `stored_role()`, `role_unclaimed()` | yes | `public` | PUBLIC/anon/authenticated |
| `handle_new_user()` (auth trigger) | yes | `public` | PUBLIC/anon/authenticated (advisor flags it as callable via RPC) |
| `claim_patient_record(email, code)` | yes | `public` | PUBLIC/anon/authenticated (checks JWT email internally) |
| `get_my_therapist()` | yes | `public` | authenticated, service_role |
| `trg_fn_after_session_log_insert()`, `trg_fn_after_session_status_update()` | yes | `public` | PUBLIC/anon/authenticated |
| `recalculate_patient_stats`, `create_low_accuracy_alert`, `create_missed_session_alerts` | yes | `public` | **service_role only** (migration `20261014` is live) |
| `guard_users_privileged_columns()` (trigger) | no (invoker) | `public` | PUBLIC… |
| `mark_role_claimed()` (trigger) | no | **mutable** (advisor WARN) | PUBLIC… |
| `claim_unassigned_patient`, `can_message_user` | **do not exist** | | |

### 2d. Triggers, FKs, indexes, column grants

- Triggers (public): `trg_after_session_log_insert`, `trg_after_session_status_update`, `a_guard_users_privileged_columns` (BEFORE INSERT/UPDATE), `before_users_role_change`. `auth.users`: only `on_auth_user_created` (AFTER **INSERT**). **No UPDATE trigger**, so nothing syncs an email change into `auth.users`. **No triggers on `patients`, `therapist_profiles`, `messages`.** No audit triggers anywhere.
- FKs that matter for removal: `patients.therapist_id → therapist_profiles ON DELETE SET NULL`; `patients.user_id → users ON DELETE CASCADE`; `therapist_profiles.user_id → users ON DELETE CASCADE`; `users.id → auth.users ON DELETE CASCADE`. **No-action FKs (block deletion):** `messages.sender_id/receiver_id → users`, `notifications.user_id → users`, `exercise_plans.therapist_id`, `session_notes.therapist_id → therapist_profiles`, `session_logs.exercise_id`, `sessions.exercise_id`.
- Checks: `users_role_check` (`therapist|patient|admin`), `patients_status_check`, `sessions_status_check` (`in_progress|completed|paused|cancelled`), etc.
- Indexes: only PKs, uniques, `idx_patients_therapist_id`, three on `session_logs`, and `exercises_name_lower_key`. 15 FKs have no covering index (2f).
- **Column-level grants:** none. `anon` and `authenticated` hold **table-wide INSERT and UPDATE on every column** of `patients` (27 cols incl. `therapist_id`, `claim_code`, stats), `users` (6 cols incl. `role`, `role_claimed`), `therapist_profiles` (15 cols incl. `is_active`, `license_number`), `messages` (6 cols). Both roles also hold DELETE, TRUNCATE, TRIGGER, REFERENCES on every public table (Supabase default; RLS does not govern TRUNCATE, though PostgREST does not expose it).

### 2e. auth.users vs public tables

| Check | Result |
|---|---|
| auth.users / public.users | 16 / 2 |
| auth users without a `public.users` row | **14** (created 2026-03-30 to 2026-10-22; **all 14 unconfirmed**; metadata role: 5 patient, 4 therapist, 5 none) |
| public.users without auth row | 0 |
| therapist users without profile / profiles without user | 0 / 0 |
| patient users without patients row; unclaimed; unassigned | 0 / 0 / 0 |
| Admins | 0 |

[I] The 14 orphans are most likely sign-ups never confirmed, or rows removed from `public.users` by the cleanup scripts in the repo root. The live trigger would create the row on insert, so I could not prove which. They are inert (unconfirmed) but invisible to any admin directory built on `public.users`.

### 2f. Storage

No buckets, no `storage.objects`, no storage policies. `therapist_profiles.avatar_url` and `patients.avatar_url` columns exist with no upload path. [C]

### 2g. Advisors

- **Security (WARN):** 7 SECURITY DEFINER functions executable by `anon` and 8 by `authenticated` (`claim_patient_record`, `handle_new_user`, `is_admin`, `role_unclaimed`, `stored_role`, both `trg_fn_*`, plus `get_my_therapist` for authenticated); `mark_role_claimed` mutable search_path; leaked-password protection disabled. **INFO:** the two backup tables have RLS and no policies.
- **Performance:** 46 `auth_rls_initplan` (`auth.uid()` not wrapped in `(select …)`), 56 `multiple_permissive_policies` (`users` 18, `therapist_profiles` 18, `exercises` 6), 15 unindexed FKs, 2 unused indexes (`patients`, `session_logs`), 2 tables without PK. Immaterial at current row counts; relevant once admin policies are added on top.

### 2h. Migration drift (live vs `supabase/migrations/`)

`list_migrations` returns `[]` and there is no `supabase_migrations` schema, so migrations were applied by hand (SQL editor / `db query`), not tracked. Status below is from catalog evidence:

| Repo migration | Live evidence |
|---|---|
| 20260813 users RLS recursion / rls_cleanup / 20260813b role escalation | present (`is_admin`, `guard_users_privileged_columns`, `users_update_own` with `stored_role()` check, `patients_therapist_unassigned_r`) |
| 20260905 role check regression | present (`users_role_check` allows admin) |
| 20260906 claim code, 20260906b therapist insert policies, 20260906c drop exercise_sessions | present |
| 20260915b therapist prefs, 20260923 patient settings | present |
| 20260924 realtime messages | present (`supabase_realtime` publishes `public.messages`) |
| 20261006 get_my_therapist, 20261014 revoke EXECUTE on stats/alerts, 20261021 dedupe | present (backups + `exercises_name_lower_key`) |
| 20260915 drop sessions legacy cols, 20260924b backfill target joints | not checked in this pass |
| **20261026 claim_unassigned_patient** | **NOT applied** (function absent) |
| **20261027 lock patients columns + tighten messages** | **NOT applied** (no `can_message_user`; patients/messages still have full column grants; both loose `messages` INSERT policies still present) |

The repo header of `20261027` says the pre-flight "expects" the old state, and that is exactly what the live DB shows. Also note `schema-snapshot.sql` is dated 2026-10-14, before `20261021`, `20261026`, `20261027`; it is stale.

---

## 3. Part 3: Gap analysis

| Capability | Status | What exists | DB support needed | Risk |
|---|---|---|---|---|
| User directory (therapists, patients, admins) + activate/deactivate | **PARTIAL** | Therapist list/search/filter/paginate (client-side, all rows loaded); activate/deactivate is cosmetic (A-01). No patient or admin listing; no `users.status`. Directory built on `public.users` would miss the 14 auth orphans. | Admin list RPC (or admin SELECT on patients), `users.status`/`deactivated_at`, real enforcement in RLS + auth ban via Edge Function | High: deactivation gives false assurance |
| Role changes and therapist verification (`license_number`) | **PARTIAL / MISSING** | Admin can update `users.role` and edit license (`rows=1`), but no verification state; therapists can self-edit license (`rows=1`); self-promotion open (A-02). | `verification_status/verified_at/verified_by`, column grants, gate in RLS, closing self-promotion | High |
| Patient–therapist assignment/reassignment (admin-only; closes H-20) | **MISSING** | Admin `UPDATE patients` = `rows=0`. Current assignment paths are the patient's own UPDATE (the bug) and `claim_unassigned_patient` (unapplied, therapist-initiated). | `admin_assign_patient()` RPC + audit; column lock of `therapist_id`; INSERT-path fix | High: PHI routing |
| Exercise library management | **MISSING** | `exercises` is read-only for all API roles [S]. No `archived_at`; 7 rows; case-insensitive unique name. | Admin write policy or RPC, soft delete, audit | Low-Med |
| Audit log of admin actions | **MISSING** | Nothing: no table, no triggers. | `audit_log` (append-only), written only by definer RPCs | High (accountability under DPA) |
| System overview (counts, sync health, failed sessions) | **PARTIAL** | 3 tiles, 2 of them always 0 for admin (A-05). `sessions.status` has no `failed` value, only `in_progress/completed/paused/cancelled`. | `admin_overview()` RPC (aggregates only, no PHI): counts, sessions stuck `in_progress` > N h, last session timestamp, alert counts; decide what "failed" means | Medium |
| Data export / deletion requests (RA 10173) | **MISSING** | No request table, no export, no deletion path. Deletion is hard: no-action FKs on `messages`, `notifications`, `exercise_plans`, `session_notes`; deleting a therapist profile silently un-assigns their patients (A-07); Auth user deletion requires service role. | `data_requests` table + status workflow, export RPC, anonymise-or-delete RPC, Edge Function for `auth.admin.deleteUser` | High (legal) |
| Admin messaging oversight | **MISSING** (and mostly should stay so) | Admin has no `messages` policy. Message content is PHI-adjacent. | Prefer metadata-only (counts, unread/age, reported messages). If content access is ever needed, "break-glass" RPC with mandatory reason, audit entry, and time-box | High if done carelessly |

---

## 4. Part 4: Findings

Severity: P0 = exploitable data exposure/loss now; P1 = security or integrity gap the admin module cannot ship on top of; P2 = functional defect or hardening; P3 = hygiene. No P0 found: the live DB holds 1 patient and 0 messages today, which limits current exposure, but the P1s below are real design holes.

| ID | Sev | Evidence | Impact | Fix | Effort |
|---|---|---|---|---|---|
| A-01 | P1 | `authStore.ts:91` is the only is_active check. [S] inactive therapist: `reads_patients=2`, `self_reactivate rows=1`, `self_set_license rows=1`. `therapist_profiles` UPDATE grant covers `is_active`, `license_number`, `user_id`. No RLS references `is_active`. Auth session not revoked. | A deactivated or terminated therapist keeps full access to their patients' data via REST/Android and can undo their own deactivation. | `is_active_therapist()` helper used by every therapist policy; revoke self-UPDATE on `is_active/verification_*`; `admin_set_therapist_active()` RPC that audits; Edge Function bans the auth user (`ban_duration`) and signs out sessions. | M |
| A-02 | P1 | [S] `nn_self_promote_to_therapist rows=1`, `nn_insert_therapist_profile rows=1`, `nn_reads_unassigned_patients=1`. Policies `users_update_own` (allows role change while `role_claimed=false`), `therapist_profiles_insert_own`, `patients_therapist_unassigned_r`. Email confirmation (on live) raises the bar but does not verify identity or licence. | Any confirmed sign-up becomes a therapist and sees all unassigned patients (name, email, condition, etc.). `license_number` is decorative. | Pending-verification state (`verification_status`), therapist policies require `verified`; remove self-promotion (admin-invite via Edge Function, or `register_therapist()` RPC that creates a *pending* profile); scope the unassigned pool to verified therapists. | M-L |
| A-03 | P1 | [S] `p1_self_reassign_therapist_H20 rows=1`, `p1_tamper_stats rows=1`, `p1_set_..._email rows=1`; `t2_can_now_see_p1_patient=1`. Live column grants are table-wide; `20261027` not applied. **New:** the INSERT half is also open: `p2_insert_patient_row_with_arbitrary_therapist_and_stats rows=1`, and `20261027` only revokes UPDATE. | A patient can choose their therapist (granting that therapist PHI access), forge stats, or create a row pointing at any therapist. Admin "assignment" would be meaningless. | Apply `20261026` + `20261027` (after the Android `ignoreDuplicates` change the header requires); add an INSERT lock (M4 below). | S (apply) + M (INSERT, Android coordination) |
| A-04 | P1 | [S] `p1_msg_to_unrelated_user rows=1`; `nn_rewrites_received_msg_content_and_sender rows=1` (receiver rewrote `content` **and** `sender_id`). Two loose INSERT policies live; `can_message_user` absent. | Spam/impersonation channel to any user; message integrity is not guaranteed, so admin oversight/audit of messages would be unreliable. | Apply `20261027` (drops both INSERT policies, adds `can_message_user`, limits UPDATE to `read_at`). Admin branch uses `is_admin()` as the proposal already does. | S |
| A-05 | P2 | [S] admin `count(*)`: patients 0 (owner 3), sessions 0 (owner 11), messages 0, alerts 0. `adminStore.ts:91-107` swallows the error/zero. | Dashboard tiles lie (show 0). | `admin_overview()` SECURITY DEFINER RPC returning aggregates only; do **not** grant admin blanket SELECT on PHI tables. | S |
| A-06 | P1 | `list_migrations` = `[]`; no `supabase_migrations` schema; `20261026/27` absent (2h). Repo `schema-snapshot.sql` is dated 2026-10-14. | Repo docs say H-20/H-21 are fixed; live DB says otherwise. New admin migrations have no baseline or ordering guarantee. | Baseline: run the repo migrations' pre-flights, `supabase migration repair`/adopt tracking, regenerate the snapshot, then build on it. | S-M |
| A-07 | P2 | [S] after deleting a therapist profile, `unassigned` 1→2 and a different therapist sees both (`nn_now_sees_unassigned=2`). FK `patients_therapist_id_fkey ON DELETE SET NULL` [C]; no-action FKs on messages/notifications/plans/notes [C]. (My attempt to exercise the user-delete FK block was invalid because the test message's `sender_id` had been rewritten; the FK defs are catalog-confirmed, the behaviour is not exercised.) | Removing/deactivating a therapist dumps their patients into the pool visible to every therapist. Hard deletion of a user with messages/plans will fail with 23503. | Reassign-before-remove workflow in the admin RPC; block delete when patients are assigned; soft-delete/anonymise strategy. | M |
| A-08 | P2 | `adminStore.ts:173-182` updates `public.users.email` only; no UPDATE trigger on `auth.users` (2d). `claim_patient_record` and `patients_self_link_*` compare to the JWT email. | Login email and portal email diverge; a typo locks the therapist out or breaks patient claim matching. | Do email changes through an Edge Function (`auth.admin.updateUserById`) and sync `public.users`; hide the field until then. | S |
| A-09 | P2 | `createTherapist` (`adminStore.ts:109-152`): anon-client `signUp`, then `users` upsert, then profile insert, three round-trips; admin chooses and sees the password (`AddTherapistModal.vue:95`). [I] linked to the 14 orphan auth users. | Partial failures leave auth users without profiles; admin holds therapists' passwords. | Edge Function `admin-invite-therapist` (service-role key only in Edge Function secrets, never in the bundle): `inviteUserByEmail`, then the RPC creates profile as `pending`, writes audit row. | M |
| A-10 | P2 | No audit table or triggers anywhere (2d). | Cannot answer "who deactivated/reassigned/verified whom" (RA 10173 accountability). | `audit_log` + audited RPCs (M2). | M |
| A-11 | P2 | UI findings in 1.4: error never shown, native `confirm()`, no toast, hand-rolled table/avatar/select, non-responsive table, WCAG AA contrast fails (2.54–3.76:1), unlabeled search, admin lands on therapist dashboard. | Poor failure visibility; inaccessible on tablet/phone; design drift. | Build on shared components; add `AppToast` + `ConfirmDialog`; admin route shell with its own nav and landing. | M |
| A-12 | P2 | Advisor + 2c: SECURITY DEFINER helpers executable by `anon`/PUBLIC; `mark_role_claimed` mutable search_path. | Wider attack surface (RPC callable). | Revoke EXECUTE from PUBLIC/anon on `claim_patient_record`, `stored_role`, `role_unclaimed`; from all API roles on `handle_new_user`, `trg_fn_*`; pin `mark_role_claimed` search_path. **Caveat:** policies on `public` role call `is_admin()`/`stored_role()` for anon requests too, so test anon requests after revoking. | S |
| A-13 | P2 | 46 initplan, 56 duplicate-policy, 15 unindexed FK findings. | Cost grows with data; admin policies add to the pile. | Consolidate policies and use `(select auth.uid())` as each table is touched; add FK indexes. | M |
| A-14 | P3 | anon and authenticated hold ALL privileges on all public tables incl. TRUNCATE/TRIGGER/REFERENCES. | Defence-in-depth gap (RLS-only protection). | Revoke from `anon` wholesale; revoke TRUNCATE/TRIGGER/REFERENCES from `authenticated`; column-level UPDATE grants. | S |
| A-15 | P3 | Two `*_backup_20261021` tables, RLS on, no policies, no PK (advisor). | Clutter; retained data. | Drop after sign-off (exercise data, not PHI). | S |
| A-16 | P3 | Advisor: leaked-password protection off. | Weak-password acceptance. | Enable in Auth settings. | S |
| A-17 | P3 | No storage buckets; avatar columns unused. | Not a risk today; a decision for any upload feature. | Create buckets with owner-scoped policies when needed. | S |
| A-18 | P3 | `AuthStore.register` is reachable at `/register` for anyone. | Same root as A-02. | Resolve with A-02. | |

---

## 5. Recommended module scope, in build order

Principle: **no blanket admin access to PHI tables.** Every admin write goes through a `SECURITY DEFINER` RPC that checks `is_admin()` (`raise 42501` otherwise), writes the audit row, and is revoked from PUBLIC/anon. Admin reads of patient data are limited to aggregates. This keeps the existing RLS surface small and testable.

| # | Step | Contents | Depends on |
|---|---|---|---|
| 0 | **Baseline and open P1s** | Adopt migration tracking; refresh snapshot; Android `ignoreDuplicates` change; apply `20261026` then `20261027`; one-time owner-run first-admin bootstrap (documented, not a migration). Closes A-03 (UPDATE), A-04, A-06. | none |
| 1 | **Server-side trust model** | `verification_status`, `is_active_therapist()`, column-grant lock on `therapist_profiles`, close self-promotion, INSERT lock on `patients`. Closes A-01, A-02, rest of A-03. | 0 |
| 2 | **Audit log + admin RPC layer** | `audit_log` (append-only), `admin_set_therapist_active`, `admin_verify_therapist`, `admin_assign_patient`, `admin_overview`, `admin_list_users`. | 1 |
| 3 | **Edge Functions** | `admin-invite-therapist`, `admin-set-user-ban`, `admin-update-email`, later `admin-delete-user`. Service-role key only in function secrets. | 2 |
| 4 | **Admin shell (frontend)** | `/admin` with tabs via `AppTabs`: Overview, Users, Verification, Assignments, Exercises, Audit. Admin landing + admin-only nav; `AppToast`, `ConfirmDialog`; replace hand-rolled table/avatar/select; fix contrast, labels, responsive table, error states. | 2 (3 for invite/ban) |
| 5 | **User directory + verification queue + activation** | Server-side pagination; deactivation that actually blocks (A-01 verified). | 1–4 |
| 6 | **Assignment / reassignment** | Replaces the patient's ability to pick a therapist; reassign-before-remove guard (A-07). | 1–2 |
| 7 | **System overview** | Aggregates and "stuck in_progress" sync health. Define "failed session" first. | 2 |
| 8 | **Exercise library** | Admin write path + `archived_at`; audit. | 2 |
| 9 | **Privacy requests (RA 10173)** | `data_requests` workflow, export, anonymise/delete. | 2–3 |
| 10 | **Messaging oversight** | Metadata only (counts, unread age, flagged). No content browsing unless legal sign-off; then break-glass with reason. | 0 (A-04) |

### Migration proposals (NOT applied; sketches for review)

```sql
-- M1 20261028_admin_foundation.sql
ALTER TABLE public.therapist_profiles
  ADD COLUMN verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','verified','rejected')),
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN verified_by uuid REFERENCES public.users(id);
UPDATE public.therapist_profiles SET verification_status='verified', verified_at=now();  -- grandfather the 1 live profile (decide with owner)

CREATE FUNCTION public.is_active_therapist() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.therapist_profiles
                 WHERE user_id = (select auth.uid()) AND is_active AND verification_status='verified');
$$;
REVOKE ALL ON FUNCTION public.is_active_therapist() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_therapist() TO authenticated;

-- therapists may not touch trust columns on their own row
REVOKE UPDATE ON public.therapist_profiles FROM authenticated, anon;
GRANT UPDATE (name, clinic_name, avatar_url, date_format, time_format, email_alerts, in_app_alerts,
              session_reminders_enabled, weekly_summary, updated_at) ON public.therapist_profiles TO authenticated;
-- license_number is edited via admin RPC only (or a trigger that resets status to 'pending' on change)

-- gate every therapist-side policy, e.g.:
--   patients_therapist_r, patients_therapist_unassigned_r, patients_therapist_insert,
--   alerts_therapist_*, sessions_therapist_*, session_logs_therapist_select, session_notes_therapist_w,
--   exercise_plans_therapist_w, plan_exercises_therapist_w, progress_metrics_therapist_r,
--   notifications_therapist_insert  ->  add: AND public.is_active_therapist()
-- and make can_message_user() (from 20261027) require is_active_therapist() on the therapist side.

CREATE TABLE public.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL REFERENCES public.users(id),
  action text NOT NULL, target_type text NOT NULL, target_id uuid,
  before jsonb, after jsonb, reason text
);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_log_admin_select ON public.audit_log FOR SELECT TO authenticated USING ((select public.is_admin()));
REVOKE ALL ON public.audit_log FROM anon, authenticated; GRANT SELECT ON public.audit_log TO authenticated;
-- + BEFORE UPDATE OR DELETE trigger raising an exception (append-only)

-- M2 20261029_admin_rpcs.sql  (pattern; each also revoked from PUBLIC/anon, granted to authenticated)
CREATE FUNCTION public.admin_assign_patient(p_patient uuid, p_therapist uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old uuid;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM therapist_profiles WHERE id=p_therapist AND is_active AND verification_status='verified') THEN
    RAISE EXCEPTION 'therapist not eligible' USING ERRCODE='22023'; END IF;
  SELECT therapist_id INTO v_old FROM patients WHERE id=p_patient FOR UPDATE;
  UPDATE patients SET therapist_id=p_therapist WHERE id=p_patient;
  INSERT INTO audit_log(actor_id,action,target_type,target_id,before,after,reason)
  VALUES (auth.uid(),'patient.assign','patient',p_patient,jsonb_build_object('therapist_id',v_old),jsonb_build_object('therapist_id',p_therapist),p_reason);
END $$;
-- also: admin_set_therapist_active, admin_verify_therapist, admin_overview (aggregates only), admin_list_users

-- M3 20261030_close_self_promotion_and_patient_insert.sql
-- users_update_own: WITH CHECK ... role = stored_role() OR is_admin()  (drop the role_unclaimed() branch for 'therapist');
--   therapist creation moves to the invite function / pending-profile RPC.
-- patients: drop "Patient can insert own profile"; recreate as INSERT TO authenticated
--   WITH CHECK (user_id = auth.uid() AND therapist_id IS NULL AND status = 'active'), and restrict INSERT columns
--   with column grants. COORDINATE WITH ANDROID (it upserts ON CONFLICT (user_id)).

-- M4 20261031_exercises_admin_and_privacy.sql
-- exercises.archived_at; admin_* RPCs for exercises; data_requests(id, subject_user_id, kind, status, requested_at, resolved_at, resolved_by, note)
--   with RLS (subject can insert/select own; admin select/update via RPC) and export/anonymise RPCs.

-- M5 20261101_hygiene.sql
-- Drop duplicate policies listed in 2b; wrap auth.uid() in (select auth.uid()); index the 15 FKs;
-- revoke EXECUTE per A-12; revoke anon table grants (A-14); drop *_backup_20261021 after sign-off.
```

Open decisions for you: (a) grandfather the one existing therapist as `verified`; (b) invite-only vs pending self-registration for therapists; (c) whether Android can ship `ignoreDuplicates` before M3; (d) what "failed session" means; (e) whether any admin access to message content is legally acceptable.

---

## 6. Verification plan (simulated roles, always rolled back)

Pattern (used in this audit; harness in appendix A): one transaction, a `pg_temp.run_as(uid, role, sql)` helper that sets `request.jwt.claims` and `SET LOCAL ROLE`, throwaway users inserted into `auth.users` (the `handle_new_user` trigger makes the `public.users` rows), and a final `RAISE EXCEPTION` carrying the results so nothing can commit. Afterwards run the leak check (`select count(*) from auth.users where email like 'sim-%@example.invalid'` must be 0).

Temporary admin: `insert into auth.users(...)`, then as owner `update public.users set role='admin' where id=<temp>` (the guard trigger allows it because `current_user` is not `anon/authenticated`). Never promote a real user.

Expected results after each build step (pre-fix values were observed today):

| Check | Pre-fix (observed) | Required after |
|---|---|---|
| Admin `count(*)` patients / sessions via tables | 0 / 0 | still 0 (admin uses `admin_overview()`; assert it returns the owner's totals) |
| Admin `admin_assign_patient` on eligible therapist | n/a | success + 1 `audit_log` row |
| Admin `UPDATE patients` directly | `rows=0` | `rows=0` |
| Non-admin calls any `admin_*` RPC | n/a | `42501` |
| Anon calls `admin_*`, `is_admin`, `stored_role` | executable | permission denied (A-12) |
| Inactive therapist reads patients | 2 | 0 |
| Inactive therapist `UPDATE is_active=true` | `rows=1` | `42501` / `rows=0` |
| Therapist `UPDATE license_number` | `rows=1` | denied (or resets to `pending`) |
| New user self-promotes to therapist | `rows=1` | denied |
| Pending/unverified therapist reads unassigned patients | allowed | 0 rows |
| Patient `UPDATE therapist_id` / stats / email | `rows=1` | `42501` |
| Patient `INSERT` own row with a therapist_id or stats | `rows=1` | denied |
| Message to unrelated user; receiver edits `content`/`sender_id` | `rows=1` / `rows=1` | `42501` / `42501` |
| `UPDATE messages SET read_at` by receiver | `rows=1` | `rows=1` (no regression) |
| Delete therapist profile with assigned patients (via RPC) | patients fall into shared pool | refused until reassigned |
| Audit rows are append-only | n/a | `UPDATE/DELETE audit_log` raises |
| Existing happy paths: therapist reads own caseload, patient reads own data, `get_my_therapist`, `claim_patient_record`, realtime messages | (works) | unchanged |

Run `supabase/tests/lock_patients_and_messages_test.sql` and `claim_unassigned_patient_test.sql` after step 0, and add an `admin_module_test.sql` in the same style for steps 1-2. Frontend: Playwright/manual pass as admin (tablet 768 and phone 375, light and dark, keyboard-only), plus `npm run build` (type check) and eslint on the touched files.

---

## 7. Confirmed facts vs inferences

**Confirmed (code or catalog):** everything in 1.1, 1.2, 1.4 (including computed contrast); no service-role key in the frontend; tables/RLS/counts, policies, functions, grants, triggers, FKs, indexes, storage, advisors; 0 admins; migration tracking empty; `20261026/27` not applied; no `UPDATE` trigger on `auth.users`.

**Confirmed by simulated-role run (appendix A):** admin sees 0 patients/sessions; admin can upsert users, insert/update profiles and deactivate; admin cannot reassign patients or write exercises; inactive therapist retains read access and can self-reactivate and self-edit license; H-20 (`therapist_id`, stats, email) and the new patients-INSERT variant; H-21 (message to anyone, receiver rewriting content and sender); self-promotion to therapist and profile creation; unassigned-patient visibility to a new therapist; therapist deletion pushes patients to the shared pool; `admin` role cannot be self-assigned; role cannot be flipped after claim.

**Inferences (not proven):** why 14 auth users have no `public.users` row; that deletion of a user with messages fails with 23503 (FKs are no-action by catalog; my test of it was invalid); claim-code exposure through the unassigned policy (the test row had no `claim_code`, so `val=0` proves nothing either way); that email confirmation is the only thing slowing A-02 (Auth settings are not readable through the MCP; inferred from 14 unconfirmed users); `20260915` and `20260924b` migration status; Android-side behaviour (not inspected in this pass beyond what the migration headers state).

---

## Appendix A: simulation harness (rolled back)

Helper and shape of the run (full run executed against the live project; results were returned inside the exception text):

```sql
begin;
create function pg_temp.run_as(p_uid uuid, p_role text, p_sql text) returns text language plpgsql as $f$
declare n bigint; v text;
begin
  if p_role is not null then
    perform set_config('request.jwt.claims', json_build_object('sub',p_uid,'role',p_role,
            'email','sim-'||p_uid||'@example.invalid')::text, true);
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    execute format('set local role %I', p_role);
  end if;
  begin
    if lower(left(ltrim(p_sql),6)) = 'select' then execute p_sql into v; v := 'val='||coalesce(v,'null');
    else execute p_sql; get diagnostics n = row_count; v := 'rows='||n; end if;
  exception when others then v := 'ERR '||sqlstate||' '||left(sqlerrm,90);
  end;
  if p_role is not null then reset role; end if;
  return v;
end $f$;
-- do $do$ ... insert throwaway auth.users (admin, 2 therapists, 3 patients/users) ...
--   r := r || jsonb_build_object('key', pg_temp.run_as(uid,'authenticated', $sql$ ... $sql$)); ...
--   raise exception 'SIMREPORT %', jsonb_pretty(r);
-- end $do$;
rollback;
```

Raw results (keys → outcome): `admin_count_patients val=0` (owner 3), `admin_count_sessions val=0` (owner 11), `admin_count_users val=9`, `admin_deactivate_t1 rows=1`, `admin_reassign_patient rows=0`, `admin_update_exercises rows=0`, `admin_delete_exercises rows=0`, `admin_read_auth_users_direct ERR 42501`, `t1_inactive_reads_patients val=2`, `t1_inactive_self_reactivate rows=1`, `t1_is_active_after_self_update val=true`, `t1_self_set_license rows=1`, `p1_self_reassign_therapist_H20 rows=1`, `p1_tamper_stats rows=1`, `t2_can_now_see_p1_patient val=1`, `p1_msg_to_unrelated_user rows=1`, `nn_rewrites_received_msg_content_and_sender rows=1`, `p2_insert_patient_row_with_arbitrary_therapist_and_stats rows=1`, `p2_self_assign_admin_role ERR 42501`, `nn_self_promote_to_therapist rows=1`, `nn_insert_therapist_profile rows=1`, `nn_second_role_flip_after_claim ERR 42501`, `nn_reads_unassigned_patients val=1`, `unassigned_before/after_tp_delete 1 → 2`, `nn_now_sees_unassigned val=2`.

## Appendix B: queries used (read-only)

Table/RLS/row counts: `pg_tables` + `query_to_xml('select count(*) …')`. Policies: `select … from pg_policies where schemaname in ('public')`. Functions: `pg_proc` + `aclexplode(proacl)`. Triggers/FKs/indexes: `pg_trigger`, `pg_constraint`, `pg_indexes`. Column grants: `information_schema.column_privileges`. Orphans: anti-joins between `auth.users`, `public.users`, `therapist_profiles`, `patients` (counts only). Storage: `storage.buckets`, `storage.objects` (count), `pg_policies where schemaname='storage'`. Advisors: `get_advisors` security and performance.
