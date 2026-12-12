import { supabase } from '@/services/supabase'
import { isReplayTableUnavailable } from '@/services/sessionReplay'

export type VideoFetchResult =
  | { kind: 'available'; url: string }
  | { kind: 'missing' | 'expired' | 'unavailable' }

/** History reads IDs only. A signed URL is created only after the Video tab opens. */
export async function fetchVideoIds(sessionIds: string[]): Promise<Set<string>> {
  if (!sessionIds.length) return new Set()
  const { data, error } = await supabase.from('session_videos')
    .select('session_id').in('session_id', sessionIds)
    .gt('expires_at', new Date().toISOString())
  if (isReplayTableUnavailable(error)) return new Set()
  if (error) throw error
  return new Set((data ?? []).map((row) => row.session_id))
}

export async function fetchSessionVideo(sessionId: string, wasListed: boolean): Promise<VideoFetchResult> {
  if (!wasListed) return { kind: 'missing' }
  const { data, error } = await supabase.from('session_videos')
    .select('storage_path').eq('session_id', sessionId)
    .gt('expires_at', new Date().toISOString()).maybeSingle()
  if (isReplayTableUnavailable(error)) return { kind: 'unavailable' }
  if (error) throw error
  if (!data) return { kind: 'expired' }
  const signed = await supabase.storage.from('session-videos').createSignedUrl(data.storage_path, 300)
  if (signed.error) throw signed.error
  return { kind: 'available', url: signed.data.signedUrl }
}
