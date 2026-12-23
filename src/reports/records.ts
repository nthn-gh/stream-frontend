import { supabase } from '@/services/supabase'
import type { HistorySession } from '@/composables/sessionHistory'
import { isCountedSession } from '@/composables/sessionRules'

// Keep the same local calendar boundaries in the filters, queries and printed dates.
export function localDate(day: string) {
  return new Date(day + 'T00:00:00')
}

type Page<T> = { data: T[] | null; error: { message: string } | null; count: number | null }

// An export must not silently stop at the server's row limit.
async function allRows<T>(request: (offset: number, end: number) => PromiseLike<Page<T>>) {
  const rows: T[] = []
  while (true) {
    const { data, error, count } = await request(rows.length, rows.length + 499)
    if (error) throw error
    rows.push(...(data ?? []))
    if (count == null || rows.length >= count) return rows
    if (!data?.length) throw new Error('The report is incomplete. Please generate it again.')
  }
}

const sessionSelect = `
  id, patient_id, status, completed_at, exercise_id, plan_id, duration_seconds,
  exercise:exercises(name),
  session_logs(reps_completed, accuracy_score, range_of_motion, created_at, notes, validation_status, validation_reason)
`
type RecordedSession = HistorySession & { patient_id: string }

async function sessionsFor(patientId: string, start: string, end: string) {
  const load = (select: string) =>
    allRows<RecordedSession>((first, last) =>
      supabase
        .from('sessions')
        .select(select, { count: 'exact' })
        .eq('patient_id', patientId)
        .eq('status', 'completed')
        .gte('completed_at', start)
        .lt('completed_at', end)
        .order('completed_at')
        .order('id')
        .range(first, last)
        .overrideTypes<RecordedSession[], { merge: false }>(),
    )
  try {
    return await load(sessionSelect)
  } catch (err) {
    // Match PatientProfileView on projects predating the validation fields.
    const failure = err as { code?: string; message?: string }
    if (
      !['42703', 'PGRST204'].includes(failure.code ?? '') ||
      !/validation_(status|reason)/.test(failure.message ?? '')
    )
      throw err
    return load(sessionSelect.replace(', validation_status, validation_reason', ''))
  }
}

export async function loadRecords(
  patientId: string,
  therapistId: string,
  startDay: string,
  endDay: string,
) {
  const { data: patient, error } = await supabase
    .from('patients')
    .select(
      'id, therapist_id, name, email, age, condition, status, stroke_type, stroke_type_code, stroke_type_other, enrolled_date',
    )
    .eq('id', patientId)
    .eq('therapist_id', therapistId)
    .single()
  if (error || !patient || patient.therapist_id !== therapistId || patient.id !== patientId) {
    throw new Error('This patient is unavailable. Refresh your patient list and try again.')
  }

  const start = localDate(startDay)
  const end = localDate(endDay)
  end.setDate(end.getDate() + 1)
  const from = start.toISOString()
  const until = end.toISOString()
  const [sessions, plans, notes, alerts] = await Promise.all([
    sessionsFor(patientId, from, until),
    allRows((first, last) =>
      supabase
        .from('exercise_plans')
        .select(
          `id, patient_id, name, status, start_date, end_date,
        plan_exercises(plan_id, exercise_id, sets, reps, order, duration_seconds, duration_minutes, difficulty,
          rom_min_degrees, rom_max_degrees, special_instructions, exercise:exercises(name, difficulty))`,
          { count: 'exact' },
        )
        .eq('patient_id', patientId)
        .order('start_date')
        .order('id')
        .range(first, last),
    ),
    allRows((first, last) =>
      supabase
        .from('session_notes')
        .select(
          'id, patient_id, session_id, created_at, note, therapist:therapist_profiles(name)',
          { count: 'exact' },
        )
        .eq('patient_id', patientId)
        .gte('created_at', from)
        .lt('created_at', until)
        .order('created_at')
        .order('id')
        .range(first, last),
    ),
    allRows((first, last) =>
      supabase
        .from('alerts')
        .select('id, patient_id, created_at, type, priority, message, resolved, resolved_at', {
          count: 'exact',
        })
        .eq('patient_id', patientId)
        .gte('created_at', from)
        .lt('created_at', until)
        .order('created_at')
        .order('id')
        .range(first, last),
    ),
  ])
  const inPeriod = (date: string) => new Date(date) >= start && new Date(date) < end
  const completed = sessions.filter(
    (s) => s.patient_id === patientId && isCountedSession(s) && inPeriod(s.completed_at!),
  )
  const referenced = new Set(completed.map((s) => s.plan_id))
  return {
    patient,
    startDay,
    endDay,
    sessions: completed,
    plans: plans.filter(
      (p) =>
        p.patient_id === patientId &&
        (referenced.has(p.id) ||
          (p.start_date.slice(0, 10) <= endDay && p.end_date.slice(0, 10) >= startDay)),
    ),
    notes: notes.filter((n) => n.patient_id === patientId && inPeriod(n.created_at)),
    alerts: alerts.filter((a) => a.patient_id === patientId && inPeriod(a.created_at)),
  }
}

export type Records = Awaited<ReturnType<typeof loadRecords>>
