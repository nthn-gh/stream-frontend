-- LOCAL VALIDATION ONLY. Extends ops/local/stub_supabase.sql with the parts of Supabase Auth that
-- supabase/seed_demo.sql writes to (password hash, token columns, auth.identities) and pgcrypto in the
-- "extensions" schema, where Supabase installs it. Run it after stub_supabase.sql and before the migrations' data.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table auth.users
  add column if not exists instance_id uuid,
  add column if not exists encrypted_password text,
  add column if not exists raw_app_meta_data jsonb,
  add column if not exists confirmation_token text,
  add column if not exists recovery_token text,
  add column if not exists email_change text,
  add column if not exists email_change_token_new text,
  add column if not exists email_change_token_current text,
  add column if not exists phone_change text,
  add column if not exists phone_change_token text,
  add column if not exists reauthentication_token text;

create table if not exists auth.identities (
  id              uuid primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  provider_id     text not null,
  provider        text not null,
  identity_data   jsonb not null,
  last_sign_in_at timestamptz,
  created_at      timestamptz,
  updated_at      timestamptz
);
