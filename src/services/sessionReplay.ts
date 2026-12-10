import { decodeReplayFrames, type DecodedReplay } from '@/composables/sessionReplayFrames'
import { supabase } from '@/services/supabase'

export interface SessionReplay extends DecodedReplay {
  sessionId: string
  expiresAt: string
}

export type ReplayFetchResult =
  | { kind: 'available'; replay: SessionReplay }
  | { kind: 'missing' | 'unreadable' | 'unavailable' }

export function isReplayTableUnavailable(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01'
}

/** Only session IDs are read with history. The movement payload stays out of the list. */
export async function fetchReplayIds(sessionIds: string[]): Promise<Set<string>> {
  if (!sessionIds.length) return new Set()
  const { data, error } = await supabase.from('session_replays')
    .select('session_id').in('session_id', sessionIds)
    .gt('expires_at', new Date().toISOString())
  if (isReplayTableUnavailable(error)) return new Set()
  if (error) throw error
  return new Set((data ?? []).map((row) => row.session_id))
}

/** One payload query after opening the modal. RLS makes missing/expired/unassigned rows indistinguishable. */
export async function fetchSessionReplay(sessionId: string): Promise<ReplayFetchResult> {
  const { data, error } = await supabase.from('session_replays')
    .select('session_id, schema_version, consent_version, frame_count, duration_ms, payload, expires_at')
    .eq('session_id', sessionId).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (isReplayTableUnavailable(error)) return { kind: 'unavailable' }
  if (error) throw error
  if (!data) return { kind: 'missing' }

  // Android currently serializes ReplayPayload as { frames: [...] }. Keep the pure decoder array-only.
  const payload = data.payload
  const frames = Array.isArray(payload) ? payload :
    payload && typeof payload === 'object' && !Array.isArray(payload) && Object.keys(payload).length === 1 && 'frames' in payload
      ? payload.frames : null
  let payloadBytes = 0
  try { payloadBytes = new TextEncoder().encode(JSON.stringify(payload)).length } catch { return { kind: 'unreadable' } }
  if (payloadBytes > 65_536 || data.session_id !== sessionId || !Number.isInteger(data.schema_version) || data.schema_version < 1 ||
      data.consent_version !== 'skeleton-replay-v1' || !Number.isFinite(Date.parse(data.expires_at))) return { kind: 'unreadable' }
  const decoded = decodeReplayFrames(frames, data.frame_count, data.duration_ms)
  if (!decoded.ok) return { kind: 'unreadable' }
  return { kind: 'available', replay: { ...decoded.value, sessionId, expiresAt: data.expires_at } }
}
