-- STREAM v2 baseline, part 3 of 4: grants and row level security
--
-- Model:
--   * anon has no table access at all.
--   * authenticated gets only the table/column privileges listed here; RLS then limits the rows.
--   * Therapist access follows the CURRENT assignment (patients.therapist_id) and requires the
--     therapist to be verified and active (current_therapist_id()). Reassigning a patient moves access.
--   * Unassigned patients are visible to admins only (through admin RPCs), never to other therapists.
--   * Admins read users / therapist_profiles directly and everything else through audited RPCs (part 4).

-- ---------------------------------------------------------------- RLS on
alter table public.users              enable row level security;
alter table public.therapist_profiles enable row level security;
alter table public.patients           enable row level security;
alter table public.exercises          enable row level security;
alter table public.exercise_plans     enable row level security;
alter table public.plan_exercises     enable row level security;
alter table public.sessions           enable row level security;
alter table public.session_logs       enable row level security;
alter table public.session_notes      enable row level security;
alter table public.progress_metrics   enable row level security;
alter table public.alerts             enable row level security;
alter table public.messages           enable row level security;
alter table public.notifications      enable row level security;

-- ---------------------------------------------------------------- table and column grants
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

grant select on
  public.users, public.therapist_profiles, public.patients, public.exercises,
  public.exercise_plans, public.plan_exercises, public.sessions, public.session_logs,
  public.session_notes, public.progress_metrics, public.alerts, public.messages,
  public.notifications
to authenticated;

-- users: a client can only set its own name; role and email are never client-writable
grant insert (id, email, role, full_name) on public.users to authenticated;
grant update (full_name)                  on public.users to authenticated;

-- therapist_profiles: settings only. license_number, is_active and verification_* are admin-only.
grant update (name, clinic_name, avatar_url, email_alerts, in_app_alerts, weekly_summary,
              date_format, time_format, session_reminders_enabled, updated_at)
  on public.therapist_profiles to authenticated;

-- patients: therapist_id, user_id (after creation), claim_code and the computed stats are never
-- client-writable. Stats are maintained by triggers; assignment is an admin action.
grant insert (user_id, name, email, avatar_url, age, stroke_type, condition, enrolled_date, status,
              therapist_id, claim_code, reminders_enabled, session_summaries_enabled,
              therapist_messages_enabled, weekly_reports_enabled, haptic_feedback_enabled,
              voice_guidance_enabled, high_contrast_enabled, large_text_enabled)
  on public.patients to authenticated;
grant update (name, avatar_url, age, stroke_type, condition, updated_at,
              reminders_enabled, session_summaries_enabled, therapist_messages_enabled,
              weekly_reports_enabled, haptic_feedback_enabled, voice_guidance_enabled,
              high_contrast_enabled, large_text_enabled)
  on public.patients to authenticated;

grant insert, update, delete on public.exercises       to authenticated;   -- admin only via RLS
grant insert, update, delete on public.exercise_plans  to authenticated;   -- therapist via RLS
grant insert, update, delete on public.plan_exercises  to authenticated;
grant insert, update         on public.sessions        to authenticated;
grant insert                 on public.session_logs    to authenticated;
grant insert, update, delete on public.session_notes   to authenticated;
grant update (resolved, resolved_at) on public.alerts  to authenticated;
grant insert (sender_id, receiver_id, content) on public.messages to authenticated;
grant update (read_at)                         on public.messages to authenticated;
grant insert (user_id, title, body, type)      on public.notifications to authenticated;
grant update (read)                            on public.notifications to authenticated;

-- ---------------------------------------------------------------- function grants
grant execute on function public.is_admin()                        to authenticated;
grant execute on function public.current_therapist_id()            to authenticated;
grant execute on function public.can_message_user(uuid)            to authenticated;
grant execute on function public.get_my_therapist()                to authenticated;
grant execute on function public.claim_patient_record(text, text)  to authenticated;

-- ---------------------------------------------------------------- users
create policy users_select on public.users for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy users_insert_self on public.users for insert to authenticated
  with check (id = (select auth.uid()) and role = 'patient');

create policy users_update_self on public.users for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------- therapist_profiles
create policy therapist_profiles_select on public.therapist_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy therapist_profiles_update_self on public.therapist_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- No INSERT or DELETE policy: therapist profiles are created by admin_provision_therapist().

-- ---------------------------------------------------------------- patients
create policy patients_select on public.patients for select to authenticated
  using (
    user_id = (select auth.uid())
    or therapist_id = (select public.current_therapist_id())
  );

create policy patients_insert on public.patients for insert to authenticated
  with check (
    -- a patient creating their own record: unassigned, no claim code
    (user_id = (select auth.uid()) and therapist_id is null and claim_code is null)
    -- a verified therapist creating a record for one of their own patients
    or (user_id is null and therapist_id is not null
        and therapist_id = (select public.current_therapist_id()))
  );

create policy patients_update_self on public.patients for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- No DELETE policy.

-- ---------------------------------------------------------------- exercises
create policy exercises_select on public.exercises for select to authenticated
  using (true);

create policy exercises_insert_admin on public.exercises for insert to authenticated
  with check ((select public.is_admin()));
create policy exercises_update_admin on public.exercises for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy exercises_delete_admin on public.exercises for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------- exercise_plans / plan_exercises
-- The inner select on patients is itself filtered by patients_select, so
-- "patient_id in (select id from patients)" means: my own record, or a patient currently assigned to me.
create policy exercise_plans_select on public.exercise_plans for select to authenticated
  using (patient_id in (select p.id from public.patients p));

create policy exercise_plans_insert on public.exercise_plans for insert to authenticated
  with check (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );

create policy exercise_plans_update on public.exercise_plans for update to authenticated
  using (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  )
  with check (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );

create policy exercise_plans_delete on public.exercise_plans for delete to authenticated
  using (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );

create policy plan_exercises_select on public.plan_exercises for select to authenticated
  using (plan_id in (select ep.id from public.exercise_plans ep));

create policy plan_exercises_insert on public.plan_exercises for insert to authenticated
  with check (
    plan_id in (
      select ep.id from public.exercise_plans ep
      where ep.therapist_id = (select public.current_therapist_id())
    )
  );
create policy plan_exercises_update on public.plan_exercises for update to authenticated
  using (
    plan_id in (
      select ep.id from public.exercise_plans ep
      where ep.therapist_id = (select public.current_therapist_id())
    )
  )
  with check (
    plan_id in (
      select ep.id from public.exercise_plans ep
      where ep.therapist_id = (select public.current_therapist_id())
    )
  );
create policy plan_exercises_delete on public.plan_exercises for delete to authenticated
  using (
    plan_id in (
      select ep.id from public.exercise_plans ep
      where ep.therapist_id = (select public.current_therapist_id())
    )
  );

-- ---------------------------------------------------------------- sessions / session_logs
create policy sessions_select on public.sessions for select to authenticated
  using (patient_id in (select p.id from public.patients p));

create policy sessions_insert on public.sessions for insert to authenticated
  with check (
    patient_id in (select p.id from public.patients p where p.user_id = (select auth.uid()))
    or patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );

create policy sessions_update_patient on public.sessions for update to authenticated
  using (patient_id in (select p.id from public.patients p where p.user_id = (select auth.uid())))
  with check (patient_id in (select p.id from public.patients p where p.user_id = (select auth.uid())));

create policy session_logs_select on public.session_logs for select to authenticated
  using (session_id in (select s.id from public.sessions s));

create policy session_logs_insert_patient on public.session_logs for insert to authenticated
  with check (
    session_id in (
      select s.id
      from public.sessions s
      join public.patients p on p.id = s.patient_id
      where p.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------- session_notes
create policy session_notes_select on public.session_notes for select to authenticated
  using (patient_id in (select p.id from public.patients p));

create policy session_notes_insert on public.session_notes for insert to authenticated
  with check (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );
create policy session_notes_update on public.session_notes for update to authenticated
  using (
    therapist_id = (select public.current_therapist_id())
    and patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  )
  with check (therapist_id = (select public.current_therapist_id()));
create policy session_notes_delete on public.session_notes for delete to authenticated
  using (therapist_id = (select public.current_therapist_id()));

-- ---------------------------------------------------------------- progress_metrics / alerts
create policy progress_metrics_select on public.progress_metrics for select to authenticated
  using (patient_id in (select p.id from public.patients p));

create policy alerts_select_therapist on public.alerts for select to authenticated
  using (
    patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );
create policy alerts_update_therapist on public.alerts for update to authenticated
  using (
    patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  )
  with check (
    patient_id in (
      select p.id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
    )
  );

-- ---------------------------------------------------------------- messages (fixes H-21)
create policy messages_select on public.messages for select to authenticated
  using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));

create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select public.can_message_user(receiver_id))
  );

-- the receiver may mark a message read; read_at is the only updatable column
create policy messages_update_receiver on public.messages for update to authenticated
  using (receiver_id = (select auth.uid()))
  with check (receiver_id = (select auth.uid()));

-- ---------------------------------------------------------------- notifications
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy notifications_insert_therapist on public.notifications for insert to authenticated
  with check (
    user_id in (
      select p.user_id from public.patients p
      where p.therapist_id = (select public.current_therapist_id())
        and p.user_id is not null
    )
  );
