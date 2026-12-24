// In-memory stand-in for the Supabase project, used by the Playwright tests.
//
// It answers the REST, RPC, auth and Edge Function calls the portal makes, and models the rules the
// real backend enforces that the tests care about: admin-only functions raise 42501 for non-admins,
// a therapist sees patients only when verified AND active, assignment targets must be verified and
// active, and every admin action appends an audit row. All data is made up.
import type { Browser, BrowserContext, Route } from '@playwright/test'

const REF = 'bxunyqjcjpfarjcywmlx'

export interface MockUser {
  id: string
  email: string
  role: 'admin' | 'therapist' | 'patient'
  full_name: string
  created_at: string
  last_sign_in_at: string | null
  therapist_profile_id: string | null
  verification_status: 'pending' | 'verified' | 'rejected' | null
  is_active: boolean | null
}

export interface MockPatient {
  id: string
  name: string
  status: string
  has_account: boolean
  therapist_id: string | null
  therapist_name: string | null
  enrolled_date: string
  last_session: string | null
  stroke_type: string | null
  stroke_type_code: string | null
  stroke_type_other: string | null
}

export interface RecordedCall {
  method: string
  path: string
  body: unknown
}

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const IDS = { admin: id(1), vera: id(11), veraProfile: id(21), ian: id(12), ianProfile: id(22) }
export const INVITE_PASSWORD = 'Tmp-NotReal-4821'

const strokeCodes = new Set([
  'ischemic', 'hemorrhagic_intracerebral', 'hemorrhagic_subarachnoid', 'tia', 'unknown', 'other',
])

function validStrokeTypePair(code: unknown, other: unknown) {
  if (code === 'other') return typeof other === 'string' && other.trim().length > 0
  return (code === null || (typeof code === 'string' && strokeCodes.has(code))) && other === null
}

export function createBackend() {
  const calls: RecordedCall[] = []
  const users: MockUser[] = [
    { id: IDS.admin, email: 'admin@test.invalid', role: 'admin', full_name: 'Test Admin', created_at: '2026-11-01T08:00:00Z', last_sign_in_at: '2026-11-12T08:00:00Z', therapist_profile_id: null, verification_status: null, is_active: null },
    { id: IDS.vera, email: 'vera@test.invalid', role: 'therapist', full_name: 'Vera Verified', created_at: '2026-11-02T08:00:00Z', last_sign_in_at: '2026-11-11T09:30:00Z', therapist_profile_id: IDS.veraProfile, verification_status: 'verified', is_active: true },
    { id: IDS.ian, email: 'ian@test.invalid', role: 'therapist', full_name: 'Ian Inactive', created_at: '2026-11-03T08:00:00Z', last_sign_in_at: null, therapist_profile_id: IDS.ianProfile, verification_status: 'verified', is_active: false },
  ]
  const details: Record<string, { clinic_name: string | null; license_number: string | null }> = {
    [IDS.veraProfile]: { clinic_name: 'Test Clinic North', license_number: 'TEST-0001' },
    [IDS.ianProfile]: { clinic_name: 'Test Clinic North', license_number: 'TEST-0004' },
  }
  const patients: MockPatient[] = Array.from({ length: 6 }, (_, i) => ({
    id: id(100 + i),
    name: `Test Patient ${i + 1}`,
    status: 'active',
    has_account: i % 2 === 0,
    therapist_id: i === 1 ? IDS.veraProfile : null,
    therapist_name: i === 1 ? 'Vera Verified' : null,
    enrolled_date: '2026-10-01',
    last_session: null,
    stroke_type: null,
    stroke_type_code: null,
    stroke_type_other: null,
  }))
  const audit: Array<Record<string, unknown>> = []
  const exercises: Array<{ id: string; name: string; category: string; difficulty: string; duration_seconds: number; demo_url?: string | null }> = [
    { id: id(300), name: 'Elbow Extension', category: 'upper_body', difficulty: 'easy', duration_seconds: 60 },
  ]
  const plans: Array<Record<string, unknown>> = []
  const planExercises: Array<Record<string, unknown>> = []
  const sessions: Array<Record<string, unknown>> = []
  const sessionLogs: Array<Record<string, unknown>> = []
  const sessionReplays: Array<Record<string, unknown>> = []
  const sessionVideos: Array<Record<string, unknown>> = []
  let seq = 1000
  const state = { failNext: null as null | { match: string; code?: string; message?: string }, failDemoImages: false, missingValidationColumns: false }

  const userById = (uid: string | undefined) => users.find((u) => u.id === uid)
  const byProfile = (pid: string) => users.find((u) => u.therapist_profile_id === pid)
  const eligible = (u: MockUser | undefined) => !!u && u.verification_status === 'verified' && u.is_active === true
  const patientUserId = (p: MockPatient) => p.has_account ? id(10_000 + Number(p.id.slice(-12))) : null
  const plansForPatient = (patientId: string | undefined) => plans.filter((plan) => plan.patient_id === patientId)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))

  function addAudit(actor: MockUser, action: string, targetType: string, targetId: string, details: unknown) {
    audit.unshift({ id: id(++seq), created_at: new Date().toISOString(), actor_id: actor.id, actor_email: actor.email, action, target_type: targetType, target_id: targetId, details })
  }

  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
  const json = (route: Route, body: unknown, status = 200, extra: Record<string, string> = {}) =>
    route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', ...extra }, body: status === 204 ? '' : JSON.stringify(body) })
  const pgError = (route: Route, code: string, message: string) => json(route, { code, message, details: null, hint: null }, code === '42501' ? 403 : 400)

  function session(u: MockUser) {
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const now = Math.floor(Date.now() / 1000)
    return {
      access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: now + 36000, iat: now })}.sig`,
      token_type: 'bearer', expires_in: 36000, expires_at: now + 36000, refresh_token: 'test-refresh',
      user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: u.created_at },
    }
  }
  function callerOf(route: Route): MockUser | undefined {
    const bearer = route.request().headers()['authorization']?.replace(/^Bearer /, '')
    try {
      return userById(JSON.parse(Buffer.from(bearer!.split('.')[1]!, 'base64url').toString()).sub)
    } catch {
      return undefined
    }
  }
  const passwords = new Map(users.map((user) => [user.id, 'Synthetic-current-42']))
  const preferences = new Map<string, { date_format: string; time_format: string }>()
  function profileRow(u: MockUser) {
    const d = details[u.therapist_profile_id!]!
    return { id: u.therapist_profile_id, user_id: u.id, name: u.full_name, clinic_name: d.clinic_name, license_number: d.license_number, is_active: u.is_active, verification_status: u.verification_status, date_format: 'MM/DD/YYYY', time_format: '12h', ...preferences.get(u.id), email_alerts: true, in_app_alerts: true, weekly_summary: true, session_reminders_enabled: true, avatar_url: null, created_at: u.created_at, updated_at: u.created_at, deactivated_at: null, verified_at: null, verified_by: null }
  }
  function patientRow(p: MockPatient) {
    return { id: p.id, user_id: patientUserId(p), therapist_id: p.therapist_id, name: p.name, email: `${p.id.slice(-4)}@test.invalid`, age: 70, condition: 'Test condition', stroke_type: p.stroke_type, stroke_type_code: p.stroke_type_code, stroke_type_other: p.stroke_type_other, status: p.status, enrolled_date: p.enrolled_date, last_session: p.last_session, adherence_rate: 0, total_sessions: 0, avg_accuracy: 0, current_streak: 0, avatar_url: null, claim_code: null, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' }
  }

  async function handle(route: Route) {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    // Request bodies are test input of many shapes; the handler reads only the fields each endpoint defines.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let body: Record<string, any> = {}
    try { body = req.postDataJSON() ?? {} } catch { body = {} }
    const path = url.pathname
    calls.push({ method, path: path + url.search, body })

    if (state.failNext && path.includes(state.failNext.match)) {
      const f = state.failNext
      state.failNext = null
      return pgError(route, f.code ?? '500', f.message ?? 'failure')
    }

    const caller = callerOf(route)
    const wantObject = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const one = (rows: unknown[]) => (wantObject ? (rows[0] ? json(route, rows[0]) : json(route, { code: 'PGRST116', message: '0 rows' }, 406)) : json(route, rows))

    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const user = users.find((u) => u.email === body.email)
      if (user && body.password === passwords.get(user.id)) return json(route, session(user))
      return json(route, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
    }
    if (path === '/auth/v1/user' && method === 'PUT' && caller) {
      if (body.password) {
        if (body.current_password !== passwords.get(caller.id)) return pgError(route, 'invalid_credentials', 'Incorrect password')
        passwords.set(caller.id, body.password)
      }
      return json(route, session(caller).user)
    }
    if (path.startsWith('/auth/v1/logout')) return json(route, {}, 204)
    if (path.startsWith('/auth/v1/')) return json(route, caller ? { ...session(caller), user: session(caller).user } : {})

    if (path === '/rest/v1/users') {
      if (method === 'PATCH') return one([{ ...caller, full_name: body.full_name }])
      const target = userById(url.searchParams.get('id')?.replace('eq.', ''))
      return one(target ? [{ id: target.id, email: target.email, role: target.role, full_name: target.full_name, created_at: target.created_at, role_claimed: false }] : [])
    }

    if (path === '/rest/v1/therapist_profiles') {
      if (method === 'PATCH') {
        if ('license_number' in body || 'is_active' in body) return pgError(route, '42501', 'permission denied')
        if (caller && body.date_format && body.time_format) {
          preferences.set(caller.id, { date_format: body.date_format, time_format: body.time_format })
        }
        if (caller) caller.full_name = body.name ?? caller.full_name
        return one(caller ? [profileRow(caller)] : [])
      }
      if (url.searchParams.get('user_id')) return one(caller?.therapist_profile_id ? [profileRow(caller)] : [])
      if (caller?.role !== 'admin') return json(route, [])
      return json(route, Object.entries(details).map(([pid, d]) => ({ id: pid, ...d, deactivated_at: null, verified_at: null })))
    }

    if (path === '/rest/v1/patients') {
      if (method === 'POST') {
        if (!caller?.therapist_profile_id || !eligible(caller) || body.therapist_id !== caller.therapist_profile_id) return pgError(route, '42501', 'row-level security')
        const bad = ['adherence_rate', 'total_sessions', 'avg_accuracy', 'current_streak'].filter((c) => c in body)
        if (bad.length) return pgError(route, '42501', `permission denied for column ${bad[0]}`)
        const code = body.stroke_type_code ?? null
        const other = body.stroke_type_other ?? null
        if (!validStrokeTypePair(code, other)) return pgError(route, '23514', 'Invalid stroke type')
        const p: MockPatient = {
          id: id(++seq), name: body.name, status: 'active', has_account: false,
          therapist_id: body.therapist_id, therapist_name: caller.full_name, enrolled_date: body.enrolled_date,
          last_session: null, stroke_type: body.stroke_type ?? null, stroke_type_code: code, stroke_type_other: other,
        }
        patients.push(p)
        return one([{ ...patientRow(p), ...body }])
      }
      if (method === 'PATCH') return pgError(route, '42501', 'permission denied')
      // Row-level security: a therapist sees only their own patients, and only when verified AND active.
      const mine = caller?.therapist_profile_id && eligible(caller) ? patients.filter((p) => p.therapist_id === caller.therapist_profile_id) : []
      const patientId = url.searchParams.get('id')?.replace('eq.', '')
      return one(mine.filter((p) => !patientId || p.id === patientId).map(patientRow))
    }

    // Public bucket for exercise demos: a 1x1 transparent GIF stands in for the real file, or a 404 when asked.
    if (path.startsWith('/storage/v1/object/public/exercise-demos/')) {
      if (state.failDemoImages) return route.fulfill({ status: 404, headers: cors, body: 'not found' })
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/gif' }, body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') })
    }

    if (path === '/rest/v1/exercises') {
      const category = url.searchParams.get('category')?.replace('eq.', '')
      return json(route, exercises.filter((exercise) => !category || exercise.category === category))
    }

    if (path === '/rest/v1/exercise_plans') {
      if (method === 'POST') {
        const patient = patients.find((p) => p.id === body.patient_id)
        if (!eligible(caller) || patient?.therapist_id !== caller?.therapist_profile_id || body.therapist_id !== caller?.therapist_profile_id) {
          return pgError(route, '42501', 'row-level security')
        }
        const plan = { ...body, id: id(++seq), created_at: new Date().toISOString() }
        plans.push(plan)
        return json(route, plan, 201)
      }
      const patientId = url.searchParams.get('patient_id')?.replace('eq.', '')
      const patient = patients.find((p) => p.id === patientId)
      if (!patient || !eligible(caller) || patient.therapist_id !== caller?.therapist_profile_id) return one([])
      const status = url.searchParams.get('status')?.replace('eq.', '')
      const therapistId = url.searchParams.get('therapist_id')?.replace('eq.', '')
      const rows = plansForPatient(patientId).filter((plan) =>
        (!status || plan.status === status) && (!therapistId || plan.therapist_id === therapistId),
      )
      return one(rows.slice(0, Number(url.searchParams.get('limit') ?? rows.length)).map((plan) => ({
        ...plan,
        plan_exercises: planExercises.filter((entry) => entry.plan_id === plan.id).map((entry) => ({
          ...entry, exercise: exercises.find((exercise) => exercise.id === entry.exercise_id),
        })),
      })))
    }

    if (path === '/rest/v1/plan_exercises' && method === 'POST' && Array.isArray(body)) {
      planExercises.push(...body.map((exercise: Record<string, unknown>) => ({ ...exercise, id: id(++seq) })))
      return json(route, null, 201)
    }

    if (path === '/rest/v1/session_replays' && method === 'GET') {
      const requested = (url.searchParams.get('session_id') ?? '').replace(/^(in\.|eq\.)/, '').replace(/[()]/g, '').split(',')
      const available = sessionReplays.filter((replay) => {
        const sessionRow = sessions.find((row) => row.id === replay.session_id)
        const patient = patients.find((row) => row.id === sessionRow?.patient_id)
        return eligible(caller) && patient?.therapist_id === caller?.therapist_profile_id
          && requested.includes(String(replay.session_id)) && Date.parse(String(replay.expires_at)) > Date.now()
      })
      const select = (url.searchParams.get('select') ?? '').split(',')
      return one(available.map((replay) => Object.fromEntries(select.map((key) => [key, replay[key]]))))
    }

    if (path === '/rest/v1/session_videos' && method === 'GET') {
      const requested = (url.searchParams.get('session_id') ?? '').replace(/^(in\.|eq\.)/, '').replace(/[()]/g, '').split(',')
      const available = sessionVideos.filter((video) => {
        const sessionRow = sessions.find((row) => row.id === video.session_id)
        const patient = patients.find((row) => row.id === sessionRow?.patient_id)
        return eligible(caller) && patient?.therapist_id === caller?.therapist_profile_id
          && requested.includes(String(video.session_id)) && Date.parse(String(video.expires_at)) > Date.now()
      })
      const select = (url.searchParams.get('select') ?? '').split(',')
      return one(available.map((video) => Object.fromEntries(select.map((key) => [key, video[key]]))))
    }

    if (path.startsWith('/storage/v1/object/sign/session-videos/') && method === 'POST') {
      return json(route, { signedURL: `${url.origin}${path}?token=test-video` })
    }

    if (path === '/rest/v1/sessions' && method === 'POST') {
      return pgError(route, 'PGRST204', 'Column date was not found on sessions')
    }

    // A patient's sessions with the exercise and logs joined on, as the portal selects them. Like the real
    // policy, only a verified, active therapist gets rows, and only for their own patients.
    if (path === '/rest/v1/sessions' && method === 'GET') {
      if (url.searchParams.get('patient_id')?.startsWith('in.')) {
        const ids = url.searchParams.get('patient_id')!.slice(4, -1).split(',')
        const begin = url.searchParams.get('completed_at')?.slice(4) ?? ''
        const end = url.searchParams.getAll('completed_at')[1]?.slice(3) ?? ''
        const rows = sessions.filter(row => ids.includes(String(row.patient_id)) &&
          row.status === 'completed' && String(row.completed_at) >= begin && String(row.completed_at) < end &&
          caller && eligible(caller) && patients.some(p => p.id === row.patient_id && p.therapist_id === caller.therapist_profile_id))
          .sort((a,b) => String(b.completed_at).localeCompare(String(a.completed_at)))
        const recent = rows.slice(0, 4)
        return json(route, recent, 200, {'content-range': (recent.length ? '0-' + (recent.length - 1) : '*') + '/' + rows.length})
      }
      if (state.missingValidationColumns && /validation_(status|reason)/.test(url.searchParams.get('select') ?? '')) {
        return pgError(route, '42703', 'column session_logs.validation_status does not exist')
      }
      const patientId = url.searchParams.get('patient_id')?.replace('eq.', '')
      const patient = patients.find((p) => p.id === patientId)
      if (!patient || !eligible(caller) || patient.therapist_id !== caller?.therapist_profile_id) return json(route, [])
      return json(route, sessions
        .filter((row) => row.patient_id === patientId)
        .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))
        .map((row) => {
          const exercise = exercises.find((entry) => entry.id === row.exercise_id)
          return {
            ...row,
            exercise: exercise ? { name: exercise.name, category: exercise.category } : null,
            session_logs: sessionLogs.filter((log) => log.session_id === row.id).map((log) => {
              if (!state.missingValidationColumns) return log
              const legacy = { ...log }
              delete legacy.validation_status
              delete legacy.validation_reason
              return legacy
            }),
          }
        }))
    }

    if (path === '/rest/v1/notifications' && method === 'POST') {
      const allowed = ['user_id', 'title', 'body', 'type']
      if (Object.keys(body).some((column) => !allowed.includes(column))) {
        return pgError(route, '42501', 'permission denied for table notifications')
      }
      return json(route, null, 201)
    }

    if (path === '/rest/v1/admin_audit_log') {
      if (caller?.role !== 'admin') return json(route, [])
      const action = (url.searchParams.get('action') ?? '').replace('eq.', '')
      const rows = audit.filter((r) => !action || r.action === action)
      const off = Number(url.searchParams.get('offset') ?? 0)
      const page = rows.slice(off, off + Number(url.searchParams.get('limit') ?? 25))
      return json(route, page, 200, { 'content-range': `${page.length ? `${off}-${off + page.length - 1}` : '*'}/${rows.length}` })
    }

    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.split('/').pop()!
      if (fn === 'assign_plan_exercise') {
        const patient = patients.find((p) => p.id === body.p_patient_id)
        if (!patient || !eligible(caller) || patient.therapist_id !== caller?.therapist_profile_id) {
          return pgError(route, '42501', 'You do not have access to assign exercises to this patient.')
        }
        const plan = plansForPatient(patient.id).find((entry) => entry.status === 'active')
        if (!plan) return pgError(route, 'P0002', 'This patient has no active plan. Create an exercise plan first.')
        if (plan.therapist_id !== caller?.therapist_profile_id) return pgError(route, '42501', 'The patient’s active plan belongs to another therapist.')

        const exercise = exercises.find((entry) => entry.id === body.p_exercise_id)
        const supported = ['elbow flexion', 'elbow extension', 'shoulder flexion', 'wrist bend']
        if (!exercise || exercise.category !== 'upper_body' || !supported.includes(exercise.name.toLowerCase())) {
          return pgError(route, '22023', 'Choose a supported upper-limb exercise.')
        }
        const planEntries = planExercises.filter((entry) => entry.plan_id === plan.id)
        if (planEntries.some((entry) => entry.exercise_id === exercise.id)) {
          return pgError(route, '23505', 'This exercise is already assigned to the active plan.')
        }
        planExercises.push({
          id: id(++seq), plan_id: plan.id, exercise_id: exercise.id, sets: body.p_sets, reps: body.p_reps,
          rom_min_degrees: body.p_rom_min ?? null, rom_max_degrees: body.p_rom_max ?? null,
          order: Math.max(-1, ...planEntries.map((entry) => Number(entry.order ?? -1))) + 1,
          duration_seconds: exercise.duration_seconds, difficulty: exercise.difficulty,
        })
        return one([{ plan_id: plan.id, plan_name: plan.name }])
      }
      if (fn === 'update_patient_stroke_type') {
        const patient = patients.find((p) => p.id === body.p_patient_id)
        if (!patient || !caller?.therapist_profile_id || !eligible(caller) || patient.therapist_id !== caller.therapist_profile_id) {
          return pgError(route, '42501', 'You do not have access to edit this patient.')
        }
        const code = body.p_stroke_type_code
        const other = body.p_stroke_type_other ?? null
        if (!code || !validStrokeTypePair(code, other)) return pgError(route, '23514', 'Invalid stroke type')
        patient.stroke_type_code = code
        patient.stroke_type_other = other
        return json(route, new Date().toISOString())
      }
      if (caller?.role !== 'admin' && fn.startsWith('admin_')) return pgError(route, '42501', 'admin only')
      const admin = caller!
      const th = users.filter((u) => u.role === 'therapist')
      switch (fn) {
        case 'admin_overview':
          return json(route, { generated_at: new Date().toISOString(), users_by_role: { admin: 1, therapist: th.length, patient: 0 }, therapists: { pending: th.filter((u) => u.verification_status === 'pending').length, verified: th.filter((u) => u.verification_status === 'verified').length, rejected: th.filter((u) => u.verification_status === 'rejected').length, inactive: th.filter((u) => !u.is_active).length }, patients: { total: patients.length, unassigned: patients.filter((p) => !p.therapist_id).length, unclaimed: patients.filter((p) => !p.has_account).length }, sessions: { total: 120, completed: 110, stuck: 2 } })
        case 'admin_message_stats':
          return json(route, { total: 40, unread: 3, last_24h: 5, last_sent: '2026-11-12T07:45:00Z' })
        case 'admin_list_users':
          return json(route, users)
        case 'admin_list_patients':
          return json(route, patients)
        case 'admin_set_therapist_verification': {
          const t = byProfile(body.p_therapist_id)
          if (!t) return pgError(route, 'P0002', 'therapist not found')
          const from = t.verification_status
          t.verification_status = body.p_status
          addAudit(admin, 'therapist.verification', 'therapist_profile', body.p_therapist_id, { from, to: body.p_status, note: body.p_note ?? null })
          return json(route, null, 204)
        }
        case 'admin_set_therapist_active': {
          const t = byProfile(body.p_therapist_id)
          if (!t) return pgError(route, 'P0002', 'therapist not found')
          const from = t.is_active
          t.is_active = body.p_active
          addAudit(admin, body.p_active ? 'therapist.activate' : 'therapist.deactivate', 'therapist_profile', body.p_therapist_id, { from, to: body.p_active, reason: body.p_reason ?? null })
          return json(route, null, 204)
        }
        case 'admin_assign_patient': {
          const p = patients.find((x) => x.id === body.p_patient_id)
          if (!p) return pgError(route, 'P0002', 'patient not found')
          const target = body.p_therapist_id ? byProfile(body.p_therapist_id) : undefined
          if (body.p_therapist_id && !eligible(target)) return pgError(route, '22023', 'therapist must be verified and active')
          const from = p.therapist_id
          p.therapist_id = body.p_therapist_id ?? null
          p.therapist_name = target?.full_name ?? null
          addAudit(admin, 'patient.assign', 'patient', p.id, { from, to: p.therapist_id })
          return json(route, null, 204)
        }
      }
      return json(route, null, 204)
    }

    if (path === '/functions/v1/invite-therapist') {
      if (caller?.role !== 'admin') return json(route, { error: 'forbidden' }, 403)
      const email = String(body.email).toLowerCase()
      if (users.some((u) => u.email === email)) return json(route, { error: 'email_exists' }, 409)
      const uid = id(++seq)
      const pid = id(++seq)
      passwords.set(uid, INVITE_PASSWORD)
      users.unshift({ id: uid, email, role: 'therapist', full_name: body.name, created_at: new Date().toISOString(), last_sign_in_at: null, therapist_profile_id: pid, verification_status: body.verify_now ? 'verified' : 'pending', is_active: true })
      details[pid] = { clinic_name: body.clinic_name ?? null, license_number: body.license_number ?? null }
      addAudit(caller, 'therapist.provision', 'therapist_profile', pid, { user_id: uid, verified_now: body.verify_now === true })
      return json(route, { therapist_id: pid, user_id: uid, email, verified: body.verify_now === true, temporary_password: INVITE_PASSWORD }, 201)
    }

    return json(route, [])
  }

  /** A browser context signed in as `who` (a MockUser id), or signed out when null. Nothing leaves the machine. */
  async function newContext(browser: Browser, who: string | null): Promise<BrowserContext> {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 800 },
      permissions: ['clipboard-read', 'clipboard-write'],
      serviceWorkers: 'block',
    })
    await context.route('**/*', (route) => {
      const { hostname } = new URL(route.request().url())
      if (hostname.endsWith('.supabase.co') || hostname.endsWith('.supabase.invalid')) return handle(route)
      if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return route.continue()
      return route.abort()
    })
    if (who) {
      const user = userById(who)!
      await context.addInitScript(([key, value]) => localStorage.setItem(key as string, value as string), [`sb-${REF}-auth-token`, JSON.stringify(session(user))])
    }
    return context
  }

  return { users, patients, exercises, plans, planExercises, sessions, sessionLogs, sessionReplays, sessionVideos, audit, calls, state, userById, byProfile, patientUserId, newContext }
}

export type Backend = ReturnType<typeof createBackend>
