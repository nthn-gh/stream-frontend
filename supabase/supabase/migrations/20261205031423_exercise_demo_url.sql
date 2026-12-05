-- Exercise demo GIF (Task 3): exercises.demo_url + public read-only bucket "exercise-demos".
-- Applied to v2 (bxunyqjcjpfarjcywmlx) on 2026-12-05 as remote version 20261205031423 and live-verified.
-- Run the SELECTs at the bottom to re-check.
--
-- What this does
--   1. Adds a nullable text column exercises.demo_url (metadata-only change, no row is rewritten).
--   2. Creates the public bucket "exercise-demos" (objects readable by everyone through the public URL).
--      It adds NO policy on storage.objects, so no client (anon or authenticated) can upload, change or
--      delete objects: RLS denies by default. Uploads go through the dashboard or the service role.
--   3. Sets demo_url for Elbow Flexion only (NULL -> value on one row; nothing else is touched).
--
-- What this does not touch: video_url, thumbnail_url, any other exercise, plans, sessions, RLS on
-- public tables, grants.
--
-- After applying: upload elbow-flexion.gif to the bucket (path elbow-flexion.gif), see the Task 3 report.

begin;

alter table public.exercises
  add column if not exists demo_url text;

comment on column public.exercises.demo_url is
  'Public URL of the animated demo (GIF) shown to patients and therapists. NULL = no demo yet.';

-- 1 MB cap and GIF only, so the bucket cannot be used as general file hosting by whoever uploads later.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-demos', 'exercise-demos', true, 1048576, array['image/gif'])
on conflict (id) do nothing;

-- Only fills an empty value, so a re-run never overwrites a link someone set on purpose.
update public.exercises
set demo_url = 'https://bxunyqjcjpfarjcywmlx.supabase.co/storage/v1/object/public/exercise-demos/elbow-flexion.gif'
where lower(name) = 'elbow flexion'
  and demo_url is null;

commit;

-- ---------------------------------------------------------------- verification (run after applying)

-- Expect one row: demo_url, text, YES.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'exercises' and column_name = 'demo_url';

-- Expect one row: exercise-demos, public = true, 1048576, {image/gif}.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'exercise-demos';

-- Expect ZERO rows: no policy on storage.objects may mention this bucket (and none should allow writes).
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and (coalesce(qual, '') like '%exercise-demos%' or coalesce(with_check, '') like '%exercise-demos%');

-- Expect exactly ONE row with a demo_url (Elbow Flexion); every other exercise has NULL.
select name, demo_url
from public.exercises
where demo_url is not null
order by name;

-- Expect zero: video_url and thumbnail_url must still be NULL everywhere they were NULL before.
select count(*) as unexpected_media_values
from public.exercises
where video_url is not null or thumbnail_url is not null;

-- After the upload, expect one object: bucket exercise-demos, name elbow-flexion.gif, mimetype image/gif.
select bucket_id, name, (metadata ->> 'mimetype') as mimetype, (metadata ->> 'size')::int as bytes
from storage.objects
where bucket_id = 'exercise-demos';
