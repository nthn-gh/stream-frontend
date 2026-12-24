import { createPortalDates } from '@/composables/usePortalDates'
import { isStrokeTypeCode, strokeTypeLabels } from '@/components/shared/StrokeTypeFields.vue'
import {
  averageScore,
  buildTargetLookup,
  localDayKey,
  romChange,
  sessionScore,
} from '@/composables/sessionRules'
import {
  accuracyNote,
  accuracyText,
  buildHistoryRows,
  buildPlanTargetLookup,
  durationText,
  hasRomTarget,
  repsText,
} from '@/composables/sessionHistory'
import { sessionCheckBadges } from '@/composables/sessionChecks'
import { percentText } from '@/composables/patientStats'
import type { TherapistProfile } from '@/types'
import { localDate, type Records } from './records'

export type Table = {
  title: string
  description: string
  columns: string[]
  widths: number[]
  rows: string[][]
  empty: string
}

export type Series = {
  title: string
  description: string
  points: { date: string; value: number }[]
  dates: string[]
  labels: string[]
  unit: string
  empty: string
}

const missing = 'Not recorded'
const dash = '—'
const label = (text: string | null) =>
  text ? text.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) : missing
const dateOf = (date: string) => (date.length === 10 ? localDate(date) : new Date(date))
const degrees = (n: number | null) => (n == null ? dash : Number(n.toFixed(2)) + '°')

function weekStart(date: Date) {
  const start = new Date(date)
  start.setDate(start.getDate() - start.getDay())
  return localDayKey(start)
}

function weekly(sessions: Records['sessions'], start: string, end: string) {
  const weeks = new Map<string, number>()
  const cursor = localDate(weekStart(localDate(start)))
  while (localDayKey(cursor) <= end) {
    weeks.set(localDayKey(cursor), 0)
    cursor.setDate(cursor.getDate() + 7)
  }
  for (const session of sessions) {
    const key = weekStart(new Date(session.completed_at!))
    weeks.set(key, (weeks.get(key) ?? 0) + 1)
  }
  return Array.from(weeks, ([key, value]) => ({ date: key < start ? start : key, value }))
}

function planTable(plan: Records['plans'][number], dateText: (date: Date) => string): Table {
  return {
    title: plan.name,
    description: [
      label(plan.status),
      dateText(dateOf(plan.start_date)) + ' to ' + dateText(dateOf(plan.end_date)),
    ].join(' · '),
    columns: ['Exercise', 'Sets × reps', 'Duration', 'ROM target', 'Difficulty', 'Instructions'],
    widths: [20, 13, 15, 14, 12, 26],
    rows: [...plan.plan_exercises]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((entry) => {
        const seconds =
          entry.duration_seconds ??
          (entry.duration_minutes == null ? null : entry.duration_minutes * 60)
        const min = entry.rom_min_degrees
        const max = entry.rom_max_degrees
        return [
          entry.exercise?.name ?? 'Unknown exercise',
          (entry.sets ?? dash) + ' × ' + (entry.reps ?? dash),
          durationText(seconds),
          hasRomTarget({ sets: entry.sets, reps: entry.reps, romMin: min, romMax: max })
            ? degrees(min) + ' to ' + degrees(max)
            : dash,
          label(entry.difficulty ?? entry.exercise?.difficulty ?? null),
          entry.special_instructions || dash,
        ]
      }),
    empty: 'No exercises recorded for this plan.',
  }
}

// The page and PDF use the same snapshot, including missing values and measurement caveats.
export function buildReport(records: Records, therapist: TherapistProfile) {
  const { patient, sessions, plans, notes, alerts, startDay, endDay } = records
  const { dateText, timeText, shortDateText } = createPortalDates(therapist)
  const when = (date: string) => dateText(dateOf(date)) + ' · ' + timeText(dateOf(date))
  const tableDate = (date: string) => when(date).replace(' · ', '\n')
  const generated = new Date()
  const targets = plans.flatMap((plan) => plan.plan_exercises)
  const targetFor = buildTargetLookup(targets)
  const scores = new Map(sessions.map((s) => [s.id, sessionScore(s, targetFor)]))
  const history = buildHistoryRows(sessions, buildPlanTargetLookup(targets)).reverse()
  const byId = new Map(history.map((row) => [row.id, row]))
  const exercises = new Map<string, typeof history>()
  const readings = new Map<string, Series['points']>()
  for (const row of history) {
    // Never compare unidentified exercises as though they were the same movement.
    const key = row.exerciseId ?? row.id
    if (!exercises.has(key)) exercises.set(key, [])
    exercises.get(key)!.push(row)
    if (row.rom == null || !row.exerciseId) continue
    if (!readings.has(key)) readings.set(key, [])
    readings.get(key)!.push({ date: row.date!, value: row.rom })
  }
  const primary = [...readings].sort((a, b) => b[1].length - a[1].length)[0]
  const points = primary?.[1] ?? []
  const movement = primary ? exercises.get(primary[0])![0]!.exerciseName : ''
  const change = romChange(points.map((p) => ({ exerciseKey: movement, value: p.value })))
  const known = [...scores.values()].filter((v) => v != null)
  const durations = history.flatMap((r) => (r.durationSeconds == null ? [] : [r.durationSeconds]))
  const stroke = patient.stroke_type_code
  const strokeType =
    stroke === 'other'
      ? patient.stroke_type_other || 'Other'
      : isStrokeTypeCode(stroke)
        ? strokeTypeLabels[stroke]
        : patient.stroke_type || missing
  const fields = (
    [
      ['Age', patient.age == null ? missing : String(patient.age)],
      ['Stroke type', strokeType],
      ['Condition', patient.condition || missing],
      ['Status', label(patient.status)],
      ['Enrolled', patient.enrolled_date ? dateText(dateOf(patient.enrolled_date)) : missing],
      ['Last session in period', history.length ? dateText(dateOf(history.at(-1)!.date!)) : dash],
      ['Email', patient.email || missing],
      ['Patient ID', patient.id],
      ['Therapist', therapist.name],
      ['License number', therapist.license_number || missing],
      ['Clinic', therapist.clinic_name || missing],
      ['Generated', when(generated.toISOString())],
    ] satisfies [string, string][]
  ).map(([label, value]) => ({ label, value }))
  const metrics = [
    {
      label: 'Completed sessions',
      value: String(history.length),
      note: exercises.size + (exercises.size === 1 ? ' exercise' : ' exercises'),
    },
    {
      label: 'Recorded time',
      value: durations.length ? durationText(durations.reduce((a, b) => a + b, 0)) : dash,
      note: durations.length + ' of ' + history.length + ' sessions timed',
    },
    {
      label: 'Average score',
      value: percentText(averageScore(known)),
      note: known.length + ' of ' + history.length + ' sessions scored',
    },
    {
      label: 'ROM change',
      value: (change != null && change > 0 ? '+' : '') + degrees(change),
      note: change == null ? 'Needs two readings' : movement,
    },
  ]
  // Freeze the chart and table labels with the same preferences for screen and PDF.
  const weeks = sessions.length ? weekly(sessions, startDay, endDay) : []
  const charts: Series[] = [
    {
      title: 'Weekly sessions',
      description:
        'Completed sessions by week. Weeks start on Sunday and include only dates in this report.',
      points: weeks,
      dates: weeks.map(({ date }) => dateText(dateOf(date))),
      labels: weeks.map(({ date }) => shortDateText(dateOf(date))),
      unit: '',
      empty: 'No sessions in this period.',
    },
    {
      title: 'Range of motion',
      description: movement
        ? movement + ' · Exercise with the most readings, in degrees.'
        : 'Peak movement recorded during each session.',
      points,
      dates: points.map(({ date }) => when(date)),
      labels: points.map(({ date }) => shortDateText(dateOf(date))),
      unit: '°',
      empty: 'No range of motion recorded for an identified exercise.',
    },
  ]
  const breakdown: Table = {
    title: 'Exercise breakdown',
    description: 'First and last range of motion (ROM) readings for each exercise.',
    columns: ['Exercise', 'Sessions', 'Avg. score', 'First ROM', 'Last ROM', 'Change'],
    widths: [32, 12, 14, 14, 14, 14],
    rows: [...exercises].map(([key, rows]) => {
      const series = readings.get(key) ?? []
      const delta = romChange(series.map((p) => ({ exerciseKey: key, value: p.value })))
      return [
        rows[0]!.exerciseName,
        String(rows.length),
        percentText(averageScore(rows.map((r) => scores.get(r.id) ?? null))),
        degrees(series[0]?.value ?? null),
        degrees(series.at(-1)?.value ?? null),
        degrees(delta),
      ]
    }),
    empty: 'No completed sessions in this period.',
  }
  const sessionTable: Table = {
    title: 'Completed sessions',
    description:
      'STREAM estimates ROM and accuracy from camera tracking. Score compares completed reps with the target per set, or uses recorded accuracy if no target exists. Repetitions show the total across sets. A dash indicates missing data.',
    columns: ['Completed', 'Exercise', 'Repetitions', 'Duration', 'Score', 'ROM', 'Accuracy'],
    widths: [17, 18, 15, 15, 9, 9, 17],
    rows: history.map((row) => [
      tableDate(row.date!),
      row.exerciseName,
      repsText(row).replace(' (', '\n('),
      durationText(row.durationSeconds),
      percentText(scores.get(row.id)),
      degrees(row.rom),
      [accuracyText(row.accuracy), accuracyNote(row.accuracy)].filter(Boolean).join('\n'),
    ]),
    empty: 'No completed sessions in this period.',
  }
  const checks: Table = {
    title: 'Session checks',
    description: 'Tracking and movement checks saved with completed sessions.',
    columns: ['Completed', 'Exercise', 'Recorded checks'],
    widths: [25, 25, 50],
    rows: history.flatMap((row) => {
      const badges = sessionCheckBadges(row.checks)
      return badges.length
        ? [[when(row.date!), row.exerciseName, badges.map((b) => b.title).join('\n')]]
        : []
    }),
    empty: 'No checks recorded.',
  }
  const clinicalNotes: Table = {
    title: 'Clinical notes',
    description: 'Therapist entries written during this reporting period.',
    columns: ['Recorded', 'Therapist', 'Note'],
    widths: [21, 19, 60],
    rows: notes.map((note) => {
      const linked = note.session_id ? byId.get(note.session_id) : null
      return [
        tableDate(note.created_at),
        note.therapist?.name || missing,
        (linked
          ? 'Linked session · ' + linked.exerciseName + ', ' + when(linked.date!) + '\n'
          : '') + note.note,
      ]
    }),
    empty: 'No clinical notes recorded in this period.',
  }
  const events: Table = {
    title: 'Patient alerts',
    description: 'Alerts created in this period, with current resolution status.',
    columns: ['Created', 'Priority', 'Type', 'Message', 'Status'],
    widths: [19, 13, 18, 32, 18],
    rows: alerts.map((a) => [
      tableDate(a.created_at),
      label(a.priority),
      label(a.type),
      a.message,
      a.resolved
        ? 'Resolved' + (a.resolved_at ? '\n' + tableDate(a.resolved_at) : '')
        : 'Unresolved',
    ]),
    empty: 'No alerts recorded in this period.',
  }

  return {
    patient,
    generated,
    therapistId: therapist.id,
    fields,
    metrics,
    charts,
    period: dateText(localDate(startDay)) + ' to ' + dateText(localDate(endDay)),
    zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    reference: crypto
      .getRandomValues(new Uint32Array(1))[0]!
      .toString(16)
      .padStart(8, '0')
      .toUpperCase(),
    tables: [
      breakdown,
      sessionTable,
      ...(checks.rows.length ? [checks] : []),
      clinicalNotes,
      events,
    ],
    plans: plans.map(plan => planTable(plan, dateText)),
    planInfo:
      'Current prescriptions for plans that overlap the period or are linked to completed sessions.',
  }
}

export type ProgressReport = ReturnType<typeof buildReport>
