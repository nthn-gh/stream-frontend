/** Pure validation and timing for the sampled skeleton format. Indices follow MediaPipe 11, 12, 13, 14, 15, 16, 23, 24. */
export const LOW_VISIBILITY = 128
export const REPLAY_JOINT_COUNT = 8

export interface ReplayJoint { x: number; y: number; visibility: number }
export interface ReplayFrame { relativeMs: number; joints: ReplayJoint[] }
export interface DecodedReplay { frames: ReplayFrame[]; frameCount: number; durationMs: number; lowConfidenceJoints: number }
export type DecodeResult = { ok: true; value: DecodedReplay } | { ok: false; reason: string }

const invalid = (reason: string): DecodeResult => ({ ok: false, reason })

export function decodeReplayFrames(payload: unknown, frameCount: unknown, durationMs: unknown): DecodeResult {
  if (!Array.isArray(payload)) return invalid('payload is not an array')
  if (!Number.isInteger(frameCount) || (frameCount as number) < 1 || (frameCount as number) > 300 || payload.length !== frameCount) return invalid('frame count is invalid')
  if (!Number.isInteger(durationMs) || (durationMs as number) < 0 || (durationMs as number) > 60_000) return invalid('duration is invalid')
  try {
    if (new TextEncoder().encode(JSON.stringify(payload)).length > 65_536) return invalid('payload exceeds 64 KiB')
  } catch { return invalid('payload cannot be encoded') }

  const frames: ReplayFrame[] = []
  let previous = -1
  let lowConfidenceJoints = 0
  for (const raw of payload) {
    if (!Array.isArray(raw) || raw.length !== 25 || !raw.every(Number.isInteger)) return invalid('frame shape is invalid')
    const relativeMs = raw[0] as number
    if (relativeMs < 0 || relativeMs < previous || relativeMs > (durationMs as number)) return invalid('frame time is invalid')
    const joints: ReplayJoint[] = []
    for (let i = 0; i < REPLAY_JOINT_COUNT; i++) {
      const x = raw[1 + i * 3] as number
      const y = raw[2 + i * 3] as number
      const visibility = raw[3 + i * 3] as number
      if (x < 0 || x > 1000 || y < 0 || y > 1000 || visibility < 0 || visibility > 255) return invalid('joint value is invalid')
      if (visibility < LOW_VISIBILITY) lowConfidenceJoints++
      joints.push({ x, y, visibility })
    }
    frames.push({ relativeMs, joints })
    previous = relativeMs
  }
  return { ok: true, value: { frames, frameCount: frameCount as number, durationMs: durationMs as number, lowConfidenceJoints } }
}

/** Latest sample at or before time; duplicate timestamps resolve to the last sample. */
export function frameIndexAtTime(frames: readonly ReplayFrame[], timeMs: number): number {
  if (!frames.length) return -1
  let lo = 0
  let hi = frames.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (frames[mid]!.relativeMs <= timeMs) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}

export function interpolatedFrameAtTime(frames: readonly ReplayFrame[], timeMs: number): ReplayFrame | null {
  const index = frameIndexAtTime(frames, timeMs)
  if (index < 0) return null
  const first = frames[index]!
  const next = frames[index + 1]
  if (!next || timeMs <= first.relativeMs || next.relativeMs === first.relativeMs) return first
  const fraction = Math.min(1, Math.max(0, (timeMs - first.relativeMs) / (next.relativeMs - first.relativeMs)))
  return {
    relativeMs: timeMs,
    joints: first.joints.map((joint, i) => {
      const other = next.joints[i]!
      return {
        x: joint.x + (other.x - joint.x) * fraction,
        y: joint.y + (other.y - joint.y) * fraction,
        visibility: joint.visibility + (other.visibility - joint.visibility) * fraction,
      }
    }),
  }
}
