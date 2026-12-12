-- Optional, patient-consented session video. Skeleton replay policies and format are unchanged.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('session-videos', 'session-videos', false, 5242880, array['video/mp4'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['video/mp4'];

create table public.session_videos (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  storage_path text not null unique,
  duration_ms integer not null check (duration_ms between 1 and 60000),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  width integer not null check (width between 1 and 640),
  height integer not null check (height between 1 and 640),
  consent_version text not null default 'session-video-v1'
    check (consent_version = 'session-video-v1'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  constraint session_videos_360p check (least(width, height) <= 360),
  constraint session_videos_path check
    (storage_path = patient_id::text || '/' || session_id::text || '.mp4')
);
create index session_videos_expires_at_idx on public.session_videos (expires_at);
alter table public.session_videos enable row level security;

revoke all on public.session_videos from anon, authenticated;
grant select on public.session_videos to authenticated;
grant insert (session_id, patient_id, storage_path, duration_ms, size_bytes, width, height)
  on public.session_videos to authenticated;

create policy session_videos_insert_patient on public.session_videos
  for insert to authenticated with check (
    exists (
      select 1 from public.sessions s
      join public.patients p on p.id = s.patient_id
      where s.id = session_id and s.patient_id = session_videos.patient_id
        and p.user_id = (select auth.uid())
    )
  );

create policy session_videos_select_therapist on public.session_videos
  for select to authenticated using (
    expires_at > now()
    and exists (
      select 1 from public.patients p
      where p.id = patient_id
        and p.therapist_id = (select public.current_therapist_id())
    )
  );
-- No UPDATE or client DELETE policy.

create policy session_videos_objects_insert_patient on storage.objects
  for insert to authenticated with check (
    bucket_id = 'session-videos' and exists (
      select 1 from public.sessions s
      join public.patients p on p.id = s.patient_id
      where p.user_id = (select auth.uid())
        and name = s.patient_id::text || '/' || s.id::text || '.mp4'
    )
  );

create policy session_videos_objects_select_therapist on storage.objects
  for select to authenticated using (
    bucket_id = 'session-videos' and exists (
      select 1 from public.session_videos v
      where v.storage_path = name and v.expires_at > now()
        and exists (
          select 1 from public.patients p
          where p.id = v.patient_id
            and p.therapist_id = (select public.current_therapist_id())
        )
    )
  );
-- No storage UPDATE or client DELETE policy.

-- The Edge Function removes objects through the Storage API before deleting metadata.
-- The random token is stored in Vault and checked by session_video_cleanup_token_ok().
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'session_video_cleanup_token')
where not exists (select 1 from vault.decrypted_secrets where name = 'session_video_cleanup_token');
-- The Edge Function checks the header token against Vault through this helper, so no
-- separate Edge secret has to be kept in sync. Only service_role can call it.
create or replace function public.session_video_cleanup_token_ok(candidate text)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select candidate is not null and length(candidate) = 64 and exists (
    select 1 from vault.decrypted_secrets
    where name = 'session_video_cleanup_token' and decrypted_secret = candidate)
$fn$;
revoke all on function public.session_video_cleanup_token_ok(text) from public, anon, authenticated;
grant execute on function public.session_video_cleanup_token_ok(text) to service_role;

select cron.schedule('prune-session-videos', '0 * * * *', $$
  select net.http_post(
    url := 'https://bxunyqjcjpfarjcywmlx.supabase.co/functions/v1/prune-session-videos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cleanup-Token', (select decrypted_secret from vault.decrypted_secrets
                            where name = 'session_video_cleanup_token' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  )
  where exists (select 1 from vault.decrypted_secrets
                where name = 'session_video_cleanup_token');
$$);

commit;
