-- STREAM v2 baseline, part 1 of 4: schema
-- Rebuilt from the live schema of nthn-gh-STREAM (audited 2026-11-11) with the audit fixes folded in.
-- Differences from the old project are marked "CHANGED" or "NEW".

-- Objects created from now on start with no client access. Grants are explicit (part 3).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- ---------------------------------------------------------------- users
create table public.users (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null unique,
  role         text not null default 'patient'
               check (role in ('therapist', 'patient', 'admin')),   -- CHANGED: default 'patient'
  full_name    text,
  role_claimed boolean not null default false,                      -- legacy, unused; kept so old clients don't error
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- therapist_profiles
create table public.therapist_profiles (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid not null unique references public.users (id) on delete cascade,
  name                      text not null,
  clinic_name               text,
  license_number            text,
  avatar_url                text,
  email_alerts              boolean not null default true,
  in_app_alerts             boolean not null default true,
  weekly_summary            boolean not null default true,
  date_format               text not null default 'MM/DD/YYYY',
  time_format               text not null default '12h',
  session_reminders_enabled boolean not null default true,
  is_active                 boolean not null default true,
  -- NEW: therapists are invited by an admin and must be verified before they can see patient data
  verification_status       text not null default 'pending'
                            check (verification_status in ('pending', 'verified', 'rejected')),
  verified_at               timestamptz,
  verified_by               uuid references public.users (id) on delete set null,
  deactivated_at            timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- ---------------------------------------------------------------- patients
create table public.patients (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid unique references public.users (id) on delete cascade,
  name                       text not null,
  email                      text not null,
  avatar_url                 text,
  age                        integer,
  stroke_type                text,
  condition                  text,
  enrolled_date              date default current_date,
  status                     text default 'active'
                             check (status in ('active', 'needs_attention', 'inactive')),
  last_session               date,
  adherence_rate             integer default 0,
  total_sessions             integer default 0,
  avg_accuracy               numeric(5, 2) default 0,
  current_streak             integer default 0,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  -- A removed therapist leaves the patient unassigned. Unassigned patients are visible to admins only.
  therapist_id               uuid references public.therapist_profiles (id) on delete set null,
  claim_code                 text unique,
  reminders_enabled          boolean not null default true,
  session_summaries_enabled  boolean not null default true,
  therapist_messages_enabled boolean not null default true,
  weekly_reports_enabled     boolean not null default false,
  haptic_feedback_enabled    boolean not null default true,
  voice_guidance_enabled     boolean not null default false,
  high_contrast_enabled      boolean not null default false,
  large_text_enabled         boolean not null default false
);

-- ---------------------------------------------------------------- exercise library
create table public.exercises (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text,
  category         text not null
                   check (category in ('upper_body', 'lower_body', 'balance', 'flexibility')),
  difficulty       text not null check (difficulty in ('easy', 'medium', 'hard')),
  thumbnail_url    text,
  instructions     text,
  duration_minutes integer default 10,   -- legacy; duration_seconds is authoritative
  created_at       timestamptz not null default now(),
  target_joints    text[],
  video_url        text,
  duration_seconds integer default 0
);
create unique index exercises_name_lower_key on public.exercises (lower(name));

-- ---------------------------------------------------------------- plans
create table public.exercise_plans (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id) on delete cascade,
  therapist_id uuid not null references public.therapist_profiles (id),   -- author of the plan
  name         text not null,
  start_date   date not null,
  end_date     date not null,
  status       text default 'active' check (status in ('active', 'completed', 'draft')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.plan_exercises (
  id                   uuid primary key default gen_random_uuid(),
  plan_id              uuid not null references public.exercise_plans (id) on delete cascade,
  exercise_id          uuid not null references public.exercises (id) on delete cascade,
  sets                 integer default 3,
  reps                 integer default 10,
  duration_minutes     integer default 10,   -- legacy; duration_seconds is authoritative
  difficulty           text check (difficulty in ('easy', 'medium', 'hard')),
  special_instructions text,
  "order"              integer default 0,
  rom_min_degrees      integer,
  rom_max_degrees      integer,
  duration_seconds     integer default 0
);

-- ---------------------------------------------------------------- sessions
create table public.sessions (
  id               uuid primary key default gen_random_uuid(),
  patient_id       uuid not null references public.patients (id) on delete cascade,
  exercise_id      uuid references public.exercises (id),   -- legacy single-exercise sessions
  reps_completed   integer default 0,                       -- session_logs is authoritative
  notes            text,
  created_at       timestamptz not null default now(),
  plan_id          uuid references public.exercise_plans (id) on delete set null,
  started_at       timestamptz,
  completed_at     timestamptz,
  status           text not null default 'in_progress'      -- CHANGED: was nullable, no default
                   check (status in ('in_progress', 'completed', 'paused', 'cancelled')),
  duration_seconds integer default 0
);

create table public.session_logs (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.sessions (id) on delete cascade,
  exercise_id     uuid not null references public.exercises (id),
  reps_completed  integer default 0,
  accuracy_score  numeric default 0,
  range_of_motion numeric default 0,
  notes           text,
  created_at      timestamptz not null default now()
);

create table public.session_notes (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id) on delete cascade,
  therapist_id uuid not null references public.therapist_profiles (id),   -- author
  session_id   uuid references public.sessions (id) on delete cascade,
  note         text not null,
  created_at   timestamptz not null default now()
);

create table public.progress_metrics (
  id                uuid primary key default gen_random_uuid(),
  patient_id        uuid not null references public.patients (id) on delete cascade,
  date              date not null default current_date,
  rom_degrees       integer default 0,
  strength_score    integer default 0,
  balance_score     integer default 0,
  adherence_percent integer default 0,
  created_at        timestamptz not null default now()
);

create table public.alerts (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id) on delete cascade,
  type        text not null check (type in ('missed_session', 'low_performance', 'technical_issue')),
  priority    text not null check (priority in ('high', 'moderate', 'low')),
  message     text not null,
  resolved    boolean default false,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

-- ---------------------------------------------------------------- communication
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid not null references public.users (id),
  receiver_id uuid not null references public.users (id),
  content     text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id),
  title      text not null,
  body       text not null,
  type       text not null
             check (type in ('session_reminder', 'therapist_message', 'plan_updated', 'achievement')),
  read       boolean default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- indexes
-- NEW: an index for every foreign key (the old project had 15 unindexed ones).
create index idx_therapist_profiles_verified_by on public.therapist_profiles (verified_by);
create index idx_patients_therapist_id          on public.patients (therapist_id);
create index idx_exercise_plans_patient_id      on public.exercise_plans (patient_id);
create index idx_exercise_plans_therapist_id    on public.exercise_plans (therapist_id);
create index idx_plan_exercises_plan_id         on public.plan_exercises (plan_id);
create index idx_plan_exercises_exercise_id     on public.plan_exercises (exercise_id);
create index idx_sessions_patient_id            on public.sessions (patient_id);
create index idx_sessions_plan_id               on public.sessions (plan_id);
create index idx_sessions_exercise_id           on public.sessions (exercise_id);
create index idx_sessions_stuck                 on public.sessions (started_at) where status = 'in_progress';
create index idx_session_logs_session_exercise  on public.session_logs (session_id, exercise_id);
create index idx_session_logs_exercise_id       on public.session_logs (exercise_id);
create index idx_session_notes_patient_id       on public.session_notes (patient_id);
create index idx_session_notes_therapist_id     on public.session_notes (therapist_id);
create index idx_session_notes_session_id       on public.session_notes (session_id);
create index idx_progress_metrics_patient_date  on public.progress_metrics (patient_id, date);
create index idx_alerts_patient_open            on public.alerts (patient_id) where resolved = false;
create index idx_messages_sender_id             on public.messages (sender_id);
create index idx_messages_receiver_created      on public.messages (receiver_id, created_at desc);
create index idx_notifications_user_id          on public.notifications (user_id);

-- ---------------------------------------------------------------- realtime
alter publication supabase_realtime add table public.messages;
