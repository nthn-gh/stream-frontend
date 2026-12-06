# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vue 3 + Vite, Pinia (state), Vue Router, Tailwind CSS v4, Supabase JS client, Chart.js/vue-chartjs, Lucide icons, axios, jsPDF/html2canvas (PDF report export). Shares one Supabase backend (Postgres, Auth, Storage, Realtime, RLS) with the companion Android patient app (see `STREAM/PRODUCT.md`). Existing, partially-built codebase — not greenfield.

## Users

Rehabilitation therapists and clinic staff at healthcare MSMEs in the Philippines, monitoring stroke patients remotely. This is a professional clinical tool used during work hours in a clinic/office setting, not a consumer-facing surface.

## Product Purpose

Lets a therapist monitor assigned patients' home rehabilitation progress, assign and adjust exercise plans, review per-session accuracy/form data captured by the patient's Android app, get alerted to missed sessions or low performance, and generate reports — without requiring the patient to be physically present. Exists to make remote supervision of home stroke rehab practical for clinics that can't staff in-person sessions for every patient.

## Positioning

The only view into AI-scored, camera-captured exercise form/accuracy data (produced by the companion Android app's on-device MediaPipe tracking) for a stroke-rehab population specifically, priced and packaged for the Filipino healthcare MSME market — not a generic patient-portal or telehealth-scheduling tool repurposed for rehab.

## Operating Context

- Used by therapists during clinic work, likely across a caseload of multiple patients at once — dashboard/table-first workflows (patient list, alerts, reports) matter more than any single-patient deep dive.
- Reads `sessions`/`exercise_plans`/`patients` tables written in part by the companion Android app; must stay aware that the Android app currently writes to a structurally different `exercise_sessions` table (see Known Constraint below) — this is a real, unresolved data-integrity gap, not solved plumbing.
- An Admin Panel has been added to the portal (scope/purpose not yet detailed here — treat as existing surface to preserve, not redesign speculatively).
- Business context: built simultaneously for investor pitching (seed round) and real clinic deployment — the portal needs to read as a credible clinical tool to both a therapist and an investor evaluating the pitch.

## Capabilities and Constraints

- **No hardcoded/static data**: all patient, exercise, session, and alert data must come from live Supabase queries — this system explicitly forbids mocked/placeholder data in shipped screens.
- **Schema mismatch history:** the original split between the portal's `sessions` table and Android's `exercise_sessions` table is being actively resolved, not just documented — Android has already dropped `exercise_sessions`, and this codebase has in-progress (uncommitted, as of this session) changes to `patientStore.ts`/`reportStore.ts` migrating to a new `session_logs` table (per-set/rep accuracy detail, replacing the legacy `sessions.accuracy_percent` column), a `started_at` timestamp column, and `therapist_id` on patients. Treat this WIP as the current real baseline to build on, not something to revert or design around as unresolved.
- Known/deferred issues carried into this codebase: unreliable real-time alert filtering, some empty Vue component stubs, unpersisted settings fields, missing per-set accuracy data in the portal. These are pre-existing gaps, not new scope, unless the user asks to fix them.
- Core surfaces (per prior spec, some already built, some stubbed): Therapist Login, Patient Monitoring Dashboard (stat cards + patient table), Individual Patient Profile (Profile/Progress/Activity tabs), Exercise Assignment Form, Alerts Panel, Reports (PDF export), Admin Panel.
- Terminology: "patient" for the person being monitored, "therapist" for the primary portal user, "session" for one completed exercise/tracking instance, "plan" for an assigned set of exercises.

## Brand Commitments

- Color palette is locked: Primary Blue `#0EA5E9`, Teal Accent `#14B8A6`, Deep Navy `#030213`, plus a full neutral/status/accent token set from the prior design spec (not yet formalized as this project's DESIGN.md).
- Typography: DM Sans is the actual production typeface for this Vue portal (supersedes an older spec that assumed system-UI fonts).
- Icon system: Lucide (`lucide-vue-next`), per the shared cross-platform design spec.
- Logo is final: a half neural-network / half ECG brain mark. Masters and variants (colour, white-mono, favicon glyph, Android layers) live in the shared `stream-brand/` folder next to the repos; the portal uses `src/assets/brand/` (colour and white-mono marks, imported in components) and `public/` (favicon.svg, favicon.ico, apple-touch-icon.png).
- A prior full component/token spec (buttons, cards, inputs, badges, nav, modals, tables, charts, etc.) exists, written against a React/Tailwind reference build rather than this Vue codebase — useful as design intent to reconcile against actual implementation, not as implemented truth.

## Evidence on Hand

- Prior full design-system spec (colors, type scale, spacing, radii, shadows, full component specs, screen-by-screen layout specs for both mobile and this web dashboard) — see project history; not yet captured as this repo's DESIGN.md.
- No real patient/therapist testimonials, case studies, or press exist yet; do not fabricate them for the portal or for pitch materials.
- Several `*_FIX.md` / status docs in the repo root document prior bug fixes (dark mode, RLS policies, email confirmation, exercise assignment, layout) — treat as historical record, not current open issues, unless verified against the live code.

## Product Principles

1. Dashboard and table-first workflows for a multi-patient caseload outrank single-record depth; therapists are scanning across patients, not living inside one profile.
2. Never let a screen imply data (sessions, alerts, accuracy) that isn't actually coming from Supabase.
3. Must read as credible to two audiences — a working clinician and a seed investor — without becoming a marketing surface at the expense of clinical usability.
4. In any feature touching session or accuracy data, build against the new `session_logs`/`started_at`/`therapist_id` schema (the active in-progress migration), not the legacy columns it's replacing.
5. Preserve the existing Admin Panel and other already-built surfaces as incumbent authority; this is refinement/extension territory more often than greenfield.

## Accessibility & Inclusion

No confirmed patient-facing accessibility requirement applies here (this portal's users are clinicians, not stroke patients) — standard professional web accessibility practice applies, but no specific standard (e.g. WCAG level) has been confirmed yet.
