# STREAM demo data (interface preview)

`supabase/seed_demo.sql` fills the v2 database with one therapist's worth of realistic, **fictional** data so the
therapist portal and the patient Android app have something to show. `supabase/remove_demo.sql` takes it all out again.

## What it creates

One therapist (the existing **Dr. Demo Therapist**, `demo.therapist@example.com`) and 10 patients assigned to her.
Emails use the reserved `example.com` domain: `demo.patient01@example.com` to `demo.patient10@example.com`.

| # | Name | Age | Stroke | Focus | App login | Status | Sessions |
|---|---|---|---|---|---|---|---|
| 1 | Lourdes Mercado | 67 | ischemic | Right-sided weakness, arm | yes | active | 14, accuracy rising 62 to 91 |
| 2 | Ramon Villanueva | 58 | ischemic | Left arm weakness | yes | active | 10, steady 75 to 88 |
| 3 | Teresita Bautista | 72 | hemorrhagic | Balance and walking | yes | needs_attention | 6, falling 78 to 52, none for 7 days |
| 4 | Eduardo Ramirez | 63 | ischemic | Left hemiparesis | no | active | 7 |
| 5 | Marites Santiago | 54 | ischemic | Shoulder stiffness | no | active | 5 |
| 6 | Rodolfo Castillo | 70 | hemorrhagic | Right hand weakness | no | needs_attention | 2, none for 17 days |
| 7 | Gloria Navarro | 61 | ischemic | Knee control | no | active | 8 |
| 8 | Benedicto Salazar | 59 | ischemic | Elbow and wrist | no | active | 6 |
| 9 | Ligaya Domingo | 76 | hemorrhagic | Balance, early recovery | no | inactive | none, draft plan only |
| 10 | Felipe Gonzales | 49 | ischemic | Young-onset, full-arm | no | active | 4 |

Patients 1 to 3 have a real login, so the Android app can sign in as them, and they have the richest data (messages,
notifications, progress checkpoints). Patients 4 to 10 are "invited, not yet signed up": no login, a 6-character claim
code. The plan wizard does not let a therapist save a plan for them until they have signed up, which is the intended
behaviour.

Expected totals on a fresh run: 12 plans (9 active, 2 completed, 1 draft), 34 plan exercises, 62 completed sessions
with 62 session logs, 7 alerts, 6 clinician notes, 13 messages, 8 notifications, 9 progress checkpoints.

## How to run it

1. Open `supabase/seed_demo.sql` and change `v_password` near the top to a password of your choice (at least 12
   characters). It becomes the password of the three demo patient logins. **Do not commit it.** The script refuses to
   run while the placeholder is still there.
2. Paste the whole file into the Supabase SQL editor and run it. It is one transaction: if anything fails, nothing is
   written. Running it twice is safe; existing rows are skipped.
3. Sign in as `demo.patient01@example.com` (or 02, 03) in the Android app, or as the therapist in the portal.

## How to remove it

Run `supabase/remove_demo.sql`. It deletes only rows tied to `demo.patientNN@example.com`. Dr. Demo Therapist, Test
Patient and every other patient are left alone. The last query lists what is left; every line should read 0.

## Things to know

- **Not audited.** The seed runs as the database owner and writes rows directly, so none of it appears in
  `admin_audit_log`, and it ignores row-level security while it runs. The data itself follows the access rules:
  each demo patient sees only their own rows and Test Patient sees none of it (checked with simulated roles).
- **Statistics are computed, not typed in.** Totals, average accuracy, streak, last session and adherence come from
  the database triggers. The adherence figure uses the old formula (sessions divided by days since enrolment), so it is
  not a clinical adherence rate. Streaks count UTC days and only run up to today.
- **Two alerts are raised by the database.** Low-accuracy sessions for patients 3 and 6 make the trigger create
  `low_performance` alerts; the seed adds the rest.
- **Patients can read their clinician notes** (existing access rule), so the notes are written to be read by them.
- **Times are relative to the moment you run it.** Everything is in the past; run it again after removal to refresh.
- **Live tests.** `e2e-live` was written for a database with one patient. Run `remove_demo.sql` before rerunning it.
- **Not for real patient data.** Use it on a database that holds only test accounts.

## Local test (how it was checked)

`ops/local/stub_supabase.sql`, `ops/local/stub_auth_demo.sql`, the migrations in `supabase/supabase/migrations/` and
`supabase/supabase/seed.sql` on a throwaway Postgres 16, plus a verified and active Dr. Demo Therapist and Test Patient. Results: the first run gives the
counts above; a second run changes nothing; no null status or accuracy, nothing in the future, patient statistics match
the real data; a failure after four patients were inserted leaves zero rows; removal leaves exactly the therapist and
Test Patient; reseeding after removal works.

## Which scripts are the real ones

`supabase/seed_demo.sql` and `supabase/remove_demo.sql` are the scripts that produced the rows now in v2 (ids are
`md5('stream-demo:...')`). An older seed and remove script that used a different id scheme was replaced by these on 2026-12-06 and
never ran against v2. The remove script is scoped to `demo.patientNN@example.com`; on 2026-12-06 a read-only count showed it would
touch exactly the 10 demo patients and their rows, including 5 extra sessions the Android app logged for `demo.patient01`, and none of
Test Patient's data. It was not run.
