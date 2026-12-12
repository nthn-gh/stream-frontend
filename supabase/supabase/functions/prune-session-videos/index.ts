import { createClient } from 'npm:@supabase/supabase-js@2'

const url = Deno.env.get('SUPABASE_URL')
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

Deno.serve(async (request) => {
  if (request.method !== 'POST' || !url || !key) return new Response('Forbidden', { status: 403 })
  const client = createClient(url, key, { auth: { persistSession: false } })
  const candidate = request.headers.get('X-Cleanup-Token') ?? ''
  const check = await client.rpc('session_video_cleanup_token_ok', { candidate })
  if (check.error || check.data !== true) return new Response('Forbidden', { status: 403 })
  const now = new Date().toISOString()
  const { data: expired, error } = await client.from('session_videos')
    .select('session_id, storage_path').lte('expires_at', now).limit(100)
  if (error) return new Response('Could not list expired videos', { status: 500 })

  let removed = 0
  for (const video of expired ?? []) {
    const storage = await client.storage.from('session-videos').remove([video.storage_path])
    if (storage.error) continue
    const result = await client.from('session_videos').delete()
      .eq('session_id', video.session_id).lte('expires_at', now)
    if (!result.error) removed++
  }

  // An upload can succeed while its following metadata INSERT fails. Those objects
  // have no row to expire, so sweep them after one day through the Storage API too.
  let removedOrphans = 0
  const storage = client.storage.from('session-videos')
  for (let folderOffset = 0; ; folderOffset += 100) {
    const folders = await storage.list('', { limit: 100, offset: folderOffset })
    if (folders.error) return new Response('Could not list video folders', { status: 500 })
    for (const folder of folders.data ?? []) {
      if (!/^[0-9a-f-]{36}$/.test(folder.name)) continue
      for (let fileOffset = 0; ; fileOffset += 100) {
        const files = await storage.list(folder.name, { limit: 100, offset: fileOffset })
        if (files.error) return new Response('Could not list video files', { status: 500 })
        for (const file of files.data ?? []) {
          if (!file.name.endsWith('.mp4') || !file.created_at ||
              Date.parse(file.created_at) > Date.now() - 24 * 60 * 60 * 1000) continue
          const path = `${folder.name}/${file.name}`
          const row = await client.from('session_videos').select('session_id')
            .eq('storage_path', path).maybeSingle()
          if (row.error) continue
          if (!row.data && !(await storage.remove([path])).error) removedOrphans++
        }
        if ((files.data?.length ?? 0) < 100) break
      }
    }
    if ((folders.data?.length ?? 0) < 100) break
  }
  return Response.json({ removed, removedOrphans, attempted: expired?.length ?? 0 })
})
