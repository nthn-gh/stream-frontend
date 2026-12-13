/**
 * Rows for the patient's session history table and progress charts. Pure functions, no network.
 *
 * Built on sessionRules.ts (what counts as a finished session, which log is the session's log). Decisions
 * (Nathan, 2026-12-05):
 * - Reps come from the session's log (`session_logs.reps_completed`); the app never writes
 *   `sessions.reps_completed`. Prescribed = sets x reps of the plan row (plan_id + exercise_id).
 * - Accuracy is `session_logs.accuracy_score` (0 to 100), shown only when it means something:
 *     not finished           -> no accuracy, "Not finished"
 *     no log saved           -> no accuracy
 *     0 reps counted         -> "No reps counted" (never 0%)
 *     plan row has no ROM target -> "-" and "No ROM target set" (the app scores 100 when there is no target)
 *     plan row not found     -> "-" and "Plan target not found" (cannot tell whether a target existed)
 *   Everything but a real value is left out of the charts. 0 reps is checked before the target.
 * - The ROM target is the plan row's CURRENT target, not a copy from the day of the session.
 * - ROM is shown exactly as recorded (a single-frame peak). Nothing is filtered.
 */
import {
  isCountedSession,
  newestLog,
  sessionDate,
  sessionRom,
  type RuleLog,
  type RuleSession,
} from '@/composables/sessionRules'
import { parseSessionChecks, type SessionChecks } from '@/composables/sessionChecks'

export interface PlanTarget {
  sets: number | null
  reps: number | null
  romMin: number | null
  romMax: number | null
}

export type PlanTargetLookup = (planId: string | null, exerciseId: string | null) => PlanTarget | null

export interface PlanTargetRow {
  plan_id: string
  exercise_id: string
  sets: number | null
  reps: number | null
  rom_min_degrees: number | null
  rom_max_degrees: number | null
  order?: number | null
}

/** The plan row for a (plan, exercise); where a plan lists an exercise twice the first by `order` wins. */
export function buildPlanTargetLookup(rows: PlanTargetRow[]): PlanTargetLookup {
  const sorted = [...rows].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const map = new Map<string, PlanTarget>()
  for (const row of sorted) {
    const key = `${row.plan_id}|${row.exercise_id}`
    if (!map.has(key)) {
      map.set(key, { sets: row.sets, reps: row.reps, romMin: row.rom_min_degrees, romMax: row.rom_max_degrees })
    }
  }
  return (planId, exerciseId) => (planId && exerciseId ? (map.get(`${planId}|${exerciseId}`) ?? null) : null)
}

/** The app's rule (AccuracyScorer): no target when both limits are empty or 0. */
export function hasRomTarget(target: PlanTarget): boolean {
  return (target.romMin ?? 0) > 0 || (target.romMax ?? 0) > 0
}

export type AccuracyCell =
  | { kind: 'value'; percent: number; validation: 'supported' | 'legacy' }
  | { kind: 'validation'; reason: string | null }
  | { kind: 'not_finished' }
  | { kind: 'no_log' }
  | { kind: 'no_reps' }
  | { kind: 'no_rom_target' }
  | { kind: 'target_unknown' }

export interface Prescribed {
  sets: number
  reps: number
  total: number
}

export interface HistoryRow {
  id: string
  /** ISO time the session happened (completed_at, else started_at, else created_at). */
  date: string | null
  exerciseId: string | null
  exerciseName: string
  finished: boolean
  repsDone: number | null
  prescribed: Prescribed | null
  accuracy: AccuracyCell
  rom: number | null
  durationSeconds: number | null
  checks: SessionChecks
}

/** What the portal needs of a session row (SessionWithExercise satisfies it). */
export interface HistorySession extends RuleSession {
  id: string
  duration_seconds: number | null
  exercise?: { name?: string | null } | null
  session_logs?: RuleLog[] | null
}

function accuracyFor(
  session: HistorySession,
  finished: boolean,
  target: PlanTarget | null,
): AccuracyCell {
  if (!finished) return { kind: 'not_finished' }
  const log = newestLog(session)
  if (!log || log.reps_completed === null || log.reps_completed === undefined) return { kind: 'no_log' }
  if (log.reps_completed === 0) return { kind: 'no_reps' }
  if (!target) return { kind: 'target_unknown' }
  if (!hasRomTarget(target)) return { kind: 'no_rom_target' }
  if (log.accuracy_score === null || log.accuracy_score === undefined) return { kind: 'no_log' }
  const status = log.validation_status ?? null
  const reason = log.validation_reason ?? null
  if (status !== null || reason !== null) {
    if (status !== 'supported' || reason !== 'ok') return { kind: 'validation', reason }
  }
  // whole percent, truncated like the patient app, kept inside 0..100
  return {
    kind: 'value',
    percent: Math.trunc(Math.min(100, Math.max(0, log.accuracy_score))),
    validation: status === null ? 'legacy' : 'supported',
  }
}

export function buildHistoryRows(sessions: HistorySession[], targetFor: PlanTargetLookup): HistoryRow[] {
  const rows = sessions.map((session): HistoryRow => {
    const finished = isCountedSession(session)
    const target = targetFor(session.plan_id, session.exercise_id)
    const log = finished ? newestLog(session) : null
    const sets = target?.sets ?? 0
    const reps = target?.reps ?? 0
    return {
      id: session.id,
      date: sessionDate(session),
      exerciseId: session.exercise_id,
      exerciseName: session.exercise?.name || 'Session',
      finished,
      repsDone: log?.reps_completed ?? null,
      prescribed: sets > 0 && reps > 0 ? { sets, reps, total: sets * reps } : null,
      accuracy: accuracyFor(session, finished, target),
      rom: finished ? sessionRom(session) : null,
      durationSeconds: finished ? (session.duration_seconds ?? null) : null,
      checks: parseSessionChecks(log?.notes),
    }
  })
  return rows.sort((a, b) => time(b.date) - time(a.date) || b.id.localeCompare(a.id))
}

function time(value: string | null): number {
  const t = value ? Date.parse(value) : NaN
  return Number.isNaN(t) ? 0 : t
}

// ---------------------------------------------------------------- display text

export const DASH = '—'

const VALIDATION_REASON_LABELS: Record<string, string> = {
  ok: 'Rule checks passed',
  no_reps: 'No reps counted',
  no_rom_target: 'No ROM target set',
  not_tracked: 'Tracking not available',
  uncalibrated: 'Camera not calibrated',
  form_failed: 'Form rule not met on counted reps',
  form_not_observed: 'Form could not be checked for this exercise',
}

export function validationReasonText(reason: string | null): string {
  return (reason && VALIDATION_REASON_LABELS[reason]) || 'Rule check unavailable'
}

export function accuracyText(cell: AccuracyCell): string {
  switch (cell.kind) {
    case 'value':
      return `${cell.percent}%`
    case 'no_reps':
      return 'No reps counted'
    default:
      return DASH
  }
}

/** The small explanation under a dash, or null when the cell needs none. */
export function accuracyNote(cell: AccuracyCell): string | null {
  switch (cell.kind) {
    case 'value':
      return cell.validation === 'legacy' ? 'Not assessed' : null
    case 'validation':
      return validationReasonText(cell.reason)
    case 'no_rom_target':
      return 'No ROM target set'
    case 'target_unknown':
      return 'Plan target not found'
    case 'no_log':
      return 'No result saved'
    default:
      return null
  }
}

/** "27 / 30 reps (3 × 10)", "27 reps" when the plan figures are not known, a dash when no reps were saved. */
export function repsText(row: Pick<HistoryRow, 'repsDone' | 'prescribed'>): string {
  if (row.repsDone === null) return DASH
  if (!row.prescribed) return `${row.repsDone} ${row.repsDone === 1 ? 'rep' : 'reps'}`
  const { sets, reps, total } = row.prescribed
  return `${row.repsDone} / ${total} reps (${sets} × ${reps})`
}

export function romText(value: number | null): string {
  return value === null ? DASH : `${value.toFixed(1)} deg`
}

export function durationText(totalSeconds: number | null): string {
  if (totalSeconds === null) return DASH
  if (!totalSeconds) return '0 sec'
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (!minutes) return `${seconds} sec`
  if (!seconds) return `${minutes} min`
  return `${minutes} min ${seconds} sec`
}

const MANILA = 'Asia/Manila'

export function dateText(value: string | null): string {
  if (!value) return DASH
  return new Date(value).toLocaleDateString('en-US', { timeZone: MANILA, month: 'short', day: 'numeric', year: 'numeric' })
}

export function dateTimeText(value: string | null): string {
  if (!value) return DASH
  return new Date(value).toLocaleString('en-US', {
    timeZone: MANILA,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function shortDateText(value: string | null): string {
  if (!value) return DASH
  return new Date(value).toLocaleDateString('en-US', { timeZone: MANILA, month: 'short', day: 'numeric' })
}

// ---------------------------------------------------------------- pagination

export const HISTORY_PAGE_SIZE = 25

export function pageCount(total: number, size = HISTORY_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size))
}

/** 1-based page, clamped to the pages that exist. */
export function pageOf<T>(items: T[], page: number, size = HISTORY_PAGE_SIZE) {
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pageCount(items.length, size))
  const from = (current - 1) * size
  return { page: current, pages: pageCount(items.length, size), items: items.slice(from, from + size), from, to: Math.min(items.length, from + size) }
}
