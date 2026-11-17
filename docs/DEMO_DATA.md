# STREAM v2 demo data

The fixture assigns 10 fictional patients to the existing verified, active Dr. Demo Therapist. It adds plans, recent completed sessions, exercise logs, alerts, clinician notes, message threads, notifications, and progress checkpoints. It leaves the therapist, the exercise library, and the separate live-test patient untouched.

## Seed the preview

1. Open the Supabase dashboard for STREAM v2 (`bxunyqjcjpfarjcywmlx`). Verify that `demo.therapist@example.com` has an existing verified, active therapist profile and that the seven exercise IDs from `supabase/supabase/seed.sql` are present. The script stops if either prerequisite is missing.
2. Copy `supabase/seed_demo.sql` into a private editor buffer. In the `v_password` assignment, replace `CHANGE_ME_BEFORE_RUNNING` with a password you choose for this demo. If the password contains a single quote, escape it by doubling the quote in the SQL string. Keep the password private and never commit the edited copy.
3. Paste the edited SQL into the v2 **SQL Editor** and run it as the database owner. The owner bypasses RLS. The inserted rows follow the same therapist assignment, message participant, and notification recipient relationships that the app policies require.
4. Check the result counts and computed patient stats against the values below. The normal session-log trigger calculates the stats. The first run dates the fixture relative to the run time. Running the same seed again preserves the existing dates, read states, and passwords. To refresh the dates, remove the fixture and seed it again.

The account inserts follow the v2 Supabase Auth pattern and use `extensions.crypt` and `extensions.gen_salt` from pgcrypto. If a login email already exists, the seed requires a confirmed patient account and reuses it with its existing password. The seed does not create a duplicate identity or reset the password.

If the SQL Editor displays only the final result, an operator can run the complete script through `psql -v ON_ERROR_STOP=1 -f <private-sql-file>` using an existing owner connection to v2. `psql` prints all result sets, including the cleanup counts before its commit.

## Logins

| Client | Email | Password |
| --- | --- | --- |
| Therapist portal | `demo.therapist@example.com` | Existing therapist password |
| Android, Lourdes Mercado | `demo.patient01@example.com` | Operator-chosen seed password |
| Android, Ramon Villanueva | `demo.patient02@example.com` | Operator-chosen seed password |
| Android, Teresita Bautista | `demo.patient03@example.com` | Operator-chosen seed password |

`demo.patient04@example.com` through `demo.patient10@example.com` start as invitations. Each receives a unique six-character claim code using the portal's alphabet. Their records have no app login on a fresh seed. Lourdes has improving accuracy, Ramon has steady accuracy, and Teresita has declining accuracy with no session in the most recent six days.

## Expected counts on a fresh seed

| Table or group | Rows |
| --- | ---: |
| `patients` | 10 assigned, 3 linked and 7 unlinked |
| `auth.users`, `auth.identities`, `public.users` | 3 each when all logins are new |
| `exercise_plans` | 11 total, 8 active, 2 completed, 1 draft |
| `plan_exercises` | 36 |
| `sessions` | 58 completed, in patient order 14, 10, 6, 6, 4, 2, 5, 3, 0, 8 |
| `session_logs` | 58, one per session |
| `alerts` | 6, 4 unresolved and 2 resolved |
| `session_notes` | 6 across 4 patients |
| `messages` | 13 across 3 threads |
| `notifications` | 8, one unread per linked patient |
| `progress_metrics` | 9, three checkpoints per linked patient |

Alerts have a `resolved` field. Message reads use `read_at`. Notifications have a `read` field. The fixture inserts the intended open low-performance alerts before the session logs so the live trigger can recognize the existing alerts. Progress metrics use the simple v2 table and contain synthetic scores for display.

## Remove the preview

Run `supabase/remove_demo.sql` as the database owner in the same v2 SQL Editor. Its final result should show `0` in every row. It scopes removal to the exact ten emails and reserved demo patient IDs. It also removes later activity attached to those demo profiles, notifications sent to demo-owned accounts, and messages between those accounts and the demo therapist. Pre-existing logins reused by the seed keep their accounts and unrelated communications. The cleanup checks for cross-patient references and rolls back if it encounters a conflicting dependency.

The v2 schema cascades patient-owned records, plan exercises, session logs, and session notes. It sets `sessions.plan_id` to null on plan deletion and keeps references from messages and notifications to `public.users` until those rows are deleted. Cleanup removes the scoped dependents explicitly before deleting the demo-owned Auth identities and accounts. Their `public.users` rows are removed by the Auth foreign key cascade.
