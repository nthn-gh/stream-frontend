/**
 * The one definition of a counted session, its score and its range of motion, for every portal screen
 * that shows patient progress (profile, dashboard, reports). It mirrors the patient app's Progress screen
 * (STREAM: data/model/Session.kt `completionPercent`, data/model/ScoreBand.kt, SessionRepository.buildHistory)
 * with one difference decided on 2026-10-30: only completed sessions count, so an abandoned `in_progress`
 * or `paused` row is not a session.
 *
 * - A session counts when status is `completed` and `completed_at` is set.
 * - Its log is the newest `session_logs` row (a retried completion can leave two).
 * - Its score is the share of the target reps done (log reps / the plan's reps for that exercise),
 *   0..100, truncated to a whole percent like the app. With no target in the plan it falls back to the
 *   log's `accuracy_score`, but a 0 with no range of motion is an exercise the app cannot score, so it is
 *   unknown. No log, or nothing to measure against, is unknown (null, shown as a dash), never 0.
 * - Its range of motion is the log's `range_of_motion` when above 0 (the app stores null when nothing was
 *   measured).
 */

export interface RuleLog {
  reps_completed: number | null
  accuracy_score: number | null
  range_of_motion: number | null
  created_at?: string | null
  notes?: string | null
  validation_status?: string | null
  validation_reason?: string | null
}

export interface RuleSession {
  status: string | null
  completed_at: string | null
  started_at?: string | null
  created_at?: string | null
  plan_id: string | null
  exercise_id: string | null
  session_logs?: RuleLog[] | null
}

export interface TargetRow {
  plan_id: string
  exercise_id: string
  reps: number | null
  order?: number | null
}

export type TargetLookup = (planId: string | null, exerciseId: string | null) => number | null

/** Same four bands, same thresholds as the app (ScoreBand.kt). */
export const SCORE_BANDS = [
  { min: 90, name: 'Excellent', variant: 'success' },
  { min: 70, name: 'Good', variant: 'info' },
  { min: 50, name: 'Fair', variant: 'warning' },
  { min: 0, name: 'Needs Work', variant: 'error' },
] as const

export function scoreBand(percent: number) {
  return SCORE_BANDS.find((band) => percent >= band.min) ?? SCORE_BANDS[SCORE_BANDS.length - 1]!
}

export function isCountedSession(session: Pick<RuleSession, 'status' | 'completed_at'>): boolean {
  return session.status === 'completed' && !!session.completed_at
}

/** Target reps by (plan, exercise); where a plan lists an exercise twice the first by `order` wins, as in the app. */
export function buildTargetLookup(rows: TargetRow[]): TargetLookup {
  const sorted = [...rows].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const map = new Map<string, number | null>()
  for (const row of sorted) {
    const key = `${row.plan_id}|${row.exercise_id}`
    if (!map.has(key)) map.set(key, row.reps)
  }
  return (planId, exerciseId) => (planId && exerciseId ? (map.get(`${planId}|${exerciseId}`) ?? null) : null)
}

export function newestLog(session: Pick<RuleSession, 'session_logs'>): RuleLog | null {
  const logs = session.session_logs ?? []
  if (!logs.length) return null
  return logs.reduce((newest, log) =>
    (log.created_at ?? '') > (newest.created_at ?? '') ? log : newest,
  )
}

/** A log's pose-accuracy score, or null for an exercise that was not scored (null, or 0 with no ROM). */
export function scoredAccuracy(log: RuleLog | null | undefined): number | null {
  if (!log || log.accuracy_score === null || log.accuracy_score === undefined) return null
  if (log.accuracy_score === 0 && (log.range_of_motion === null || log.range_of_motion === undefined)) return null
  return log.accuracy_score
}

/** Reps done in the session (newest log), or null when there is no log. */
export function sessionReps(session: RuleSession): number | null {
  return newestLog(session)?.reps_completed ?? null
}

/** Whole-percent score of a session, or null when it cannot be known. */
export function sessionScore(session: RuleSession, targetFor: TargetLookup): number | null {
  const log = newestLog(session)
  if (!log) return null
  const target = targetFor(session.plan_id, session.exercise_id)
  if (target !== null && target > 0) {
    const reps = log.reps_completed ?? 0
    return Math.trunc(Math.min(100, Math.max(0, (reps / target) * 100)))
  }
  const accuracy = scoredAccuracy(log)
  return accuracy === null ? null : Math.trunc(Math.min(100, Math.max(0, accuracy)))
}

/** Range of motion in degrees for a session, or null when none was measured. */
export function sessionRom(session: RuleSession): number | null {
  const rom = newestLog(session)?.range_of_motion
  return rom !== null && rom !== undefined && rom > 0 ? rom : null
}

/** When the session happened: the app prefers completed_at, so does the portal. */
export function sessionDate(session: RuleSession): string | null {
  return session.completed_at ?? session.started_at ?? session.created_at ?? null
}

/** Mean of the known scores, truncated to a whole percent like the app; null when none is known. */
export function averageScore(scores: Array<number | null>): number | null {
  const known = scores.filter((score): score is number => score !== null)
  if (!known.length) return null
  return Math.trunc(known.reduce((sum, score) => sum + score, 0) / known.length)
}

/**
 * Change in range of motion over time: last minus first reading of the exercise with the most readings
 * (at least two). Readings of different exercises are different movements, so they are never subtracted.
 * null (a dash) when no exercise has two readings.
 */
export function romChange(points: Array<{ exerciseKey: string; value: number }>): number | null {
  const byExercise = new Map<string, number[]>()
  for (const point of points) {
    byExercise.set(point.exerciseKey, [...(byExercise.get(point.exerciseKey) ?? []), point.value])
  }
  let best: number[] = []
  for (const values of byExercise.values()) {
    if (values.length > best.length) best = values
  }
  if (best.length < 2) return null
  return best[best.length - 1]! - best[0]!
}

/** YYYY-MM-DD of the viewer's local calendar day (never the UTC day). */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
