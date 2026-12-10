/**
 * What the progress charts draw, from the history rows (composables/sessionHistory.ts). Pure functions.
 * One point per finished session of ONE exercise (different exercises are different movements, so they are
 * never drawn on the same line). Only rows with a real accuracy value are in the accuracy chart; only rows
 * with a recorded range of motion (and at least one counted rep) are in the ROM chart; nothing is smoothed, filtered or filled in.
 */
import { validationReasonText, type HistoryRow } from '@/composables/sessionHistory'

export type RangeKey = '7d' | '30d' | '90d' | 'all'

export const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: 'all', label: 'All sessions' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
]

const DAY_MS = 24 * 60 * 60 * 1000
const RANGE_DAYS: Record<Exclude<RangeKey, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 }

/** A stable key for an exercise (a session with no exercise id is grouped by its name). */
export function exerciseKey(row: Pick<HistoryRow, 'exerciseId' | 'exerciseName'>): string {
  return row.exerciseId ?? `name:${row.exerciseName}`
}

export interface ExerciseOption {
  key: string
  name: string
  /** Finished sessions of this exercise. */
  sessions: number
  /** Of those, how many have an accuracy value or a range of motion to draw. */
  charted: number
}

/** Exercises with at least one finished session, the one with the most drawable sessions first. */
export function exerciseOptions(rows: HistoryRow[]): ExerciseOption[] {
  const byKey = new Map<string, ExerciseOption>()
  for (const row of rows) {
    if (!row.finished) continue
    const key = exerciseKey(row)
    const option = byKey.get(key) ?? { key, name: row.exerciseName, sessions: 0, charted: 0 }
    option.sessions += 1
    if (row.accuracy.kind === 'value' || romDrawn(row)) option.charted += 1
    byKey.set(key, option)
  }
  return [...byKey.values()].sort(
    (a, b) => b.charted - a.charted || b.sessions - a.sessions || a.name.localeCompare(b.name),
  )
}

/** Finished sessions of one exercise inside the range, oldest first. `now` is passed in so tests are exact. */
export function sessionsInRange(rows: HistoryRow[], key: string, range: RangeKey, now: Date): HistoryRow[] {
  const since = range === 'all' ? null : now.getTime() - RANGE_DAYS[range] * DAY_MS
  return rows
    .filter((row) => {
      if (!row.finished || exerciseKey(row) !== key) return false
      if (since === null) return true
      const t = row.date ? Date.parse(row.date) : NaN
      return !Number.isNaN(t) && t >= since
    })
    .sort((a, b) => Date.parse(a.date ?? '') - Date.parse(b.date ?? '') || a.id.localeCompare(b.id))
}

export interface SeriesPoint {
  row: HistoryRow
  value: number
}

export function accuracyPoints(rows: HistoryRow[]): SeriesPoint[] {
  return rows.flatMap((row) => (row.accuracy.kind === 'value' ? [{ row, value: row.accuracy.percent }] : []))
}

/** A range of motion is drawn only when it was recorded in a session that counted reps (decision 2026-12-05). */
function romDrawn(row: HistoryRow): row is HistoryRow & { rom: number } {
  return row.finished && row.rom !== null && row.accuracy.kind !== 'no_reps'
}

export function romPoints(rows: HistoryRow[]): SeriesPoint[] {
  return rows.flatMap((row) => (romDrawn(row) ? [{ row, value: row.rom }] : []))
}

/** Why finished sessions have no accuracy point: counts per reason, for the empty-chart message. */
export function accuracyExclusions(rows: HistoryRow[]) {
  const counts = { noRomTarget: 0, noReps: 0, targetUnknown: 0, noResult: 0, ruleChecks: {} as Record<string, number> }
  for (const row of rows) {
    if (row.accuracy.kind === 'no_rom_target') counts.noRomTarget += 1
    else if (row.accuracy.kind === 'no_reps') counts.noReps += 1
    else if (row.accuracy.kind === 'target_unknown') counts.targetUnknown += 1
    else if (row.accuracy.kind === 'no_log') counts.noResult += 1
    else if (row.accuracy.kind === 'validation') {
      const reason = validationReasonText(row.accuracy.reason)
      counts.ruleChecks[reason] = (counts.ruleChecks[reason] ?? 0) + 1
    }
  }
  return counts
}

export function exclusionText(counts: ReturnType<typeof accuracyExclusions>): string {
  const parts: string[] = []
  const plural = (n: number) => (n === 1 ? '1 session' : `${n} sessions`)
  if (counts.noRomTarget) parts.push(`${plural(counts.noRomTarget)} had no ROM target set`)
  if (counts.noReps) parts.push(`${plural(counts.noReps)} had no reps counted`)
  if (counts.targetUnknown) parts.push(`${plural(counts.targetUnknown)} had no plan target found`)
  if (counts.noResult) parts.push(`${plural(counts.noResult)} had no result saved`)
  for (const [reason, count] of Object.entries(counts.ruleChecks)) {
    parts.push(`${plural(count)}: ${reason}`)
  }
  return parts.join('; ')
}
