-- `name` inside the subquery resolved to patients.name, not storage.objects.name, so every
-- patient upload was refused. Qualify the column explicitly. (Applied live 2026-12-12.)
begin;
drop policy session_videos_objects_insert_patient on storage.objects;
create policy session_videos_objects_insert_patient on storage.objects
  for insert to authenticated with check (
    bucket_id = 'session-videos' and exists (
      select 1 from public.sessions s
      join public.patients p on p.id = s.patient_id
      where p.user_id = (select auth.uid())
        and storage.objects.name = s.patient_id::text || '/' || s.id::text || '.mp4'
    )
  );

drop policy session_videos_objects_select_therapist on storage.objects;
create policy session_videos_objects_select_therapist on storage.objects
  for select to authenticated using (
    bucket_id = 'session-videos' and exists (
      select 1 from public.session_videos v
      where v.storage_path = storage.objects.name and v.expires_at > now()
        and exists (
          select 1 from public.patients p
          where p.id = v.patient_id
            and p.therapist_id = (select public.current_therapist_id())
        )
    )
  );
commit;
