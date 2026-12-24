import { expect, test, type Page } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

// All data here is made up and the Supabase project is mocked. These tests show what the portal draws from
// the rows it is given (rules for reps, accuracy, ROM, not-finished rows, charts, states). They do not prove
// the real policies or the real data: see the [LIVE] notes in the report.

const ELBOW_FLEXION = '00000000-0000-4000-8000-000000000301'
const WRIST_BEND = '00000000-0000-4000-8000-000000000303'
const ELBOW_EXTENSION = '00000000-0000-4000-8000-000000000300' // id(300), already in the mock
const PLAN = '00000000-0000-4000-8000-000000000602'
const GHOST_PLAN = '00000000-0000-4000-8000-0000000006ff' // a plan the portal never loads

const DAY = 24 * 60 * 60 * 1000
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()

type Seed = {
  id: string
  exercise: string
  plan?: string
  status?: 'completed' | 'in_progress'
  daysAgo: number
  reps?: number | null // null = no log saved
  accuracy?: number
  rom?: number | null
  duration?: number
  validationStatus?: 'supported' | 'limited' | 'unavailable' | null
  validationReason?: string | null
  notes?: string | null
}

function setup(seeds: Seed[], opts: { withPlan?: boolean } = {}) {
  const backend = createBackend()
  const patient = backend.patients.find((row) => row.therapist_id === IDS.veraProfile)!
  patient.has_account = true
  backend.exercises.push(
    { id: ELBOW_FLEXION, name: 'Elbow Flexion', category: 'upper_body', difficulty: 'medium', duration_seconds: 600 },
    { id: WRIST_BEND, name: 'Wrist Bend', category: 'upper_body', difficulty: 'easy', duration_seconds: 600 },
  )
  if (opts.withPlan !== false) {
    backend.plans.push({
      id: PLAN, patient_id: patient.id, therapist_id: IDS.veraProfile, name: 'Home plan', status: 'active',
      created_at: '2026-11-24', start_date: '2026-11-24', end_date: '2026-12-24',
    })
    backend.planExercises.push(
      { id: 'pe-elbow', plan_id: PLAN, exercise_id: ELBOW_FLEXION, sets: 3, reps: 10, order: 1, rom_min_degrees: 40, rom_max_degrees: 90 },
      { id: 'pe-wrist', plan_id: PLAN, exercise_id: WRIST_BEND, sets: 2, reps: 8, order: 2, rom_min_degrees: null, rom_max_degrees: null },
    )
  }
  seeds.forEach((seed, i) => {
    const status = seed.status ?? 'completed'
    const started = ago(seed.daysAgo)
    backend.sessions.push({
      id: seed.id, patient_id: patient.id, exercise_id: seed.exercise, plan_id: seed.plan ?? PLAN, status,
      started_at: started, created_at: started, reps_completed: 0, // the app never writes this column
      completed_at: status === 'completed' ? started : null,
      duration_seconds: status === 'completed' ? (seed.duration ?? 125) : 0,
    })
    if (status === 'completed' && seed.reps !== null) {
      backend.sessionLogs.push({
        id: `log-${i}`, session_id: seed.id, exercise_id: seed.exercise, reps_completed: seed.reps ?? 10,
        accuracy_score: seed.accuracy ?? 80, range_of_motion: seed.rom === undefined ? 70 : seed.rom,
        notes: seed.notes === undefined ? 'Move your full arm into frame' : seed.notes, created_at: started,
        validation_status: seed.validationStatus ?? null, validation_reason: seed.validationReason ?? null,
      })
    }
  })
  return { backend, patient }
}

const rich: Seed[] = [
  { id: 'E1', exercise: ELBOW_FLEXION, daysAgo: 40, reps: 8, accuracy: 62.9, rom: 70.2 },
  { id: 'E2', exercise: ELBOW_FLEXION, daysAgo: 20, reps: 10, accuracy: 71.4, rom: 80 },
  { id: 'E3', exercise: ELBOW_FLEXION, daysAgo: 3, reps: 27, accuracy: 99.6, rom: 168.9, duration: 109 },
  { id: 'E4', exercise: ELBOW_FLEXION, daysAgo: 2, reps: 0, accuracy: 0, rom: 150 },
  { id: 'E5', exercise: ELBOW_FLEXION, daysAgo: 1, status: 'in_progress' },
  { id: 'W1', exercise: WRIST_BEND, daysAgo: 5, reps: 16, accuracy: 100, rom: 55 },
  { id: 'X1', exercise: ELBOW_EXTENSION, plan: GHOST_PLAN, daysAgo: 10, reps: 9, accuracy: 90, rom: 66 },
]

function replayRow(sessionId: string, expiresAt = new Date(Date.now() + DAY).toISOString()) {
  const frame = (ms: number, x: number, visibility = 255) => [ms, ...Array.from({ length: 8 }, () => [x, 400, visibility]).flat()]
  return {
    session_id: sessionId, schema_version: 1, consent_version: 'skeleton-replay-v1', expires_at: expiresAt, frame_count: 3, duration_ms: 1000,
    payload: { frames: [frame(0, 200), frame(500, 500, 20), frame(1000, 800)] },
  }
}

async function open(page: Page, patientId: string, tab: 'Sessions' | 'Progress') {
  await page.goto(`/#/patients/${patientId}`)
  await page.getByRole('button', { name: tab, exact: true }).click()
}

test('the history table shows each session with its reps, accuracy, ROM and status as the rules say', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')

  const rows = page.getByTestId('history-row')
  await expect(rows).toHaveCount(7)
  // newest first: not finished (1 day), 0 reps (2), the 27-rep one (3), ...
  await expect(rows.nth(0)).toContainText('Not finished')
  await expect(rows.nth(1)).toContainText('Elbow Flexion')
  await expect(rows.nth(6)).toContainText('Elbow Flexion') // 40 days ago, the oldest

  // reps come from the log (the session row says 0): "27 / 30 reps (3 x 10)"
  const e3 = rows.filter({ hasText: '27 / 30 reps' })
  await expect(e3).toHaveCount(1)
  await expect(e3.getByTestId('cell-reps')).toHaveText('27 / 30 reps (3 × 10)')
  await expect(e3.getByTestId('cell-accuracy')).toContainText('99%') // 99.6 is cut to 99, never rounded up to 100
  await expect(e3.getByTestId('cell-accuracy')).toContainText('Not assessed') // old log, not a supported claim
  await expect(e3.getByTestId('cell-rom')).toHaveText('168.9 deg') // shown as recorded, nothing filtered
  await expect(e3.getByTestId('cell-duration')).toHaveText('1 min 49 sec')
  await expect(e3).toContainText('Completed')

  // 0 reps: "No reps counted", never 0%
  const e4 = rows.filter({ hasText: /(?<!\d)0 \/ 30 reps/ })
  await expect(e4).toHaveCount(1)
  await expect(e4.getByTestId('cell-accuracy')).toHaveText('No reps counted')
  await expect(e4.getByTestId('cell-accuracy')).not.toContainText('%')

  // in progress: a "Not finished" row with nothing measured
  const e5 = rows.filter({ hasText: 'Not finished' })
  await expect(e5).toHaveCount(1)
  for (const cell of ['cell-reps', 'cell-accuracy', 'cell-rom', 'cell-duration']) {
    await expect(e5.getByTestId(cell)).toHaveText('—')
  }
  await expect(e5).not.toContainText('%')

  // the plan row has no ROM target: no accuracy, with the reason
  const w1 = rows.filter({ hasText: 'Wrist Bend' })
  await expect(w1.getByTestId('cell-reps')).toHaveText('16 / 16 reps (2 × 8)')
  await expect(w1.getByTestId('cell-accuracy')).toContainText('—')
  await expect(w1.getByTestId('cell-accuracy')).toContainText('No ROM target set')
  await expect(w1.getByTestId('cell-accuracy')).not.toContainText('100')

  // the plan row cannot be found: no accuracy and no prescribed figure
  const x1 = rows.filter({ hasText: 'Elbow Extension' })
  await expect(x1.getByTestId('cell-reps')).toHaveText('9 reps')
  await expect(x1.getByTestId('cell-accuracy')).toContainText('Plan target not found')

  // accessible table: a caption and column headers
  const table = page.getByRole('table', { name: 'Session history, newest first' })
  await expect(table.getByRole('columnheader')).toHaveText([
    'Date', 'Exercise', 'Reps done / prescribed', 'Accuracy', 'ROM', 'Duration', 'Status', 'Checks', 'Replay',
  ])
  // Accuracy is its own column; the reps-based "Score" is not shown here
  await expect(table.getByRole('columnheader', { name: 'Score' })).toHaveCount(0)
})

test('[MOCK] history and media modal show readable check badges from notes', async ({ browser }) => {
  const { backend, patient } = setup([
    { id: 'C1', exercise: ELBOW_FLEXION, daysAgo: 7, reps: 1, notes: 'Keep going\nperson_check=ok' },
    { id: 'C2', exercise: ELBOW_FLEXION, daysAgo: 6, reps: 2, notes: 'Keep going\nperson_check=multiple:5' },
    { id: 'C3', exercise: ELBOW_FLEXION, daysAgo: 5, reps: 3, notes: 'Keep going\nperson_check=none:3' },
    { id: 'C4', exercise: ELBOW_FLEXION, daysAgo: 4, reps: 4, notes: 'Keep going\nperson_check=multiple:5,none:3' },
    { id: 'C5', exercise: ELBOW_FLEXION, daysAgo: 3, reps: 5, notes: 'Keep going\nperson_check=unavailable' },
    { id: 'C6', exercise: ELBOW_FLEXION, daysAgo: 2, reps: 6, notes: 'Keep going\ntoo_fast=4' },
    { id: 'C7', exercise: ELBOW_FLEXION, daysAgo: 1, reps: 7, notes: 'Old coaching cue' },
  ])
  backend.sessionReplays.push(replayRow('C4'))
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  const rows = page.getByTestId('history-row')
  const checks = (reps: number) => rows.filter({ hasText: `${reps} / 30 reps` }).getByTestId('cell-checks')
  await expect(checks(1)).toContainText('One person ✓')
  await expect(checks(2)).toContainText('Someone else in view · 5 s')
  await expect(checks(2).getByTitle('Another face was in view for 5 seconds during reps')).toHaveCount(1)
  await expect(checks(3)).toContainText('Patient not visible · 3 s')
  await expect(checks(4)).toContainText('Someone else in view · 5 s')
  await expect(checks(4)).toContainText('Patient not visible · 3 s')
  await expect(checks(5)).toContainText('Person check unavailable')
  await expect(checks(6)).toContainText('Too fast ×4')
  await expect(checks(7)).toHaveText('—')
  await expect(page.getByText('person_check=multiple:5,none:3')).toHaveCount(0)
  await rows.filter({ hasText: '4 / 30 reps' }).getByRole('button', { name: 'View replay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog).toContainText('Someone else in view · 5 s')
  await expect(dialog).toContainText('Patient not visible · 3 s')
})

test('[MOCK] replay opens on demand, plays, pauses, scrubs, and returns keyboard focus on Escape', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  backend.sessionReplays.push(replayRow('E3'), replayRow('E4', new Date(Date.now() - DAY).toISOString()))
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  const row = page.getByTestId('history-row').filter({ hasText: '27 / 30 reps' })
  const opener = row.getByRole('button', { name: 'View replay' })
  await expect(opener).toBeVisible()
  await expect(page.getByRole('button', { name: 'View replay' })).toHaveCount(1)
  expect(backend.calls.filter((call) => call.path.startsWith('/rest/v1/session_replays?'))).toHaveLength(1)
  expect(backend.calls.find((call) => call.path.startsWith('/rest/v1/session_replays?'))!.path).not.toContain('payload')
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog).toContainText('Sampled movement, not video.')
  await expect(dialog).toContainText('Visible until')
  await expect(dialog.getByRole('img')).toHaveAttribute('aria-label', /0.0 sec. 8 of 8 joints/)
  expect(backend.calls.filter((call) => call.path.startsWith('/rest/v1/session_replays?') && call.path.includes('payload'))).toHaveLength(1)
  const slider = dialog.getByRole('slider', { name: 'Replay time' })
  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveValue('1000')
  await expect(dialog.getByRole('img')).toHaveAttribute('aria-label', /1.0 sec. 8 of 8 joints/)
  await dialog.getByRole('button', { name: 'Restart' }).click()
  await expect(slider).toHaveValue('0')
  await dialog.getByLabel('Speed').selectOption('2')
  await dialog.getByRole('button', { name: 'Play' }).click()
  await expect(dialog.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(slider).not.toHaveValue('0')
  await dialog.getByRole('button', { name: 'Pause' }).click()
  // A slow runner can advance several samples before Pause. Step from a known frame.
  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveValue('1000')
  await dialog.getByRole('button', { name: 'Previous sample' }).click()
  await expect(slider).toHaveValue('500')
  await dialog.getByRole('button', { name: 'Previous sample' }).click()
  await expect(slider).toHaveValue('0')
  await dialog.getByRole('button', { name: 'Next sample' }).click()
  await expect(slider).toHaveValue('500')
  await expect(dialog.getByRole('img')).toHaveAttribute('aria-label', /0.5 sec. 0 of 8 joints/)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('[MOCK] View video opens the video tab and only then requests a signed URL', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'V1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionVideos.push({ session_id: 'V1', storage_path: `${patient.id}/V1.mp4`, expires_at: new Date(Date.now() + DAY).toISOString() })
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByRole('button', { name: 'View video' })).toBeVisible()
  const listCall = backend.calls.find((call) => call.path.startsWith('/rest/v1/session_videos?'))
  expect(listCall?.path).toContain('select=session_id')
  expect(listCall?.path).not.toContain('storage_path')
  expect(backend.calls.some((call) => call.path.includes('/storage/v1/object/sign/'))).toBe(false)

  await page.getByRole('button', { name: 'View video' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog.getByRole('tab', { name: 'Video' })).toHaveAttribute('aria-selected', 'true')
  await expect(dialog).toContainText('Video the patient chose to share. Deleted after 30 days.')
  await expect(dialog.locator('video[controls][playsinline][preload="none"]')).toBeVisible()
  expect(backend.calls.filter((call) => call.path.includes('/storage/v1/object/sign/'))).toHaveLength(1)
})

test('[MOCK] no row after the list lookup shows a plain no-replay state', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByRole('button', { name: 'View replay' })).toBeVisible()
  backend.sessionReplays.length = 0
  await page.getByRole('button', { name: 'View replay' }).click()
  await expect(page.getByRole('dialog')).toContainText('No replay was shared for this session.')
})

test('[MOCK] a session without a replay says none was shared', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByTestId('history-row')).toContainText('No replay was shared for this session.')
  await expect(page.getByRole('button', { name: 'View replay' })).toHaveCount(0)
})

test('[MOCK] unreadable replay never draws partial skeleton data', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  const row = replayRow('R1')
  backend.sessionReplays.push(row)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  row.payload.frames[1] = [500, 1]
  await page.getByRole('button', { name: 'View replay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog).toContainText('This replay could not be read.')
  await expect(dialog.getByRole('img')).toHaveCount(0)
})

test('[MOCK] request failure offers Retry without reloading the list', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  backend.state.failNext = { match: '/rest/v1/session_replays', message: 'offline' }
  await page.getByRole('button', { name: 'View replay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog).toContainText('Could not load this replay')
  await dialog.getByRole('button', { name: 'Retry' }).click()
  await expect(dialog.getByRole('img')).toBeVisible()
})

test('[MOCK] replay ID lookup failure has its own retry state', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  backend.state.failNext = { match: '/rest/v1/session_replays', message: 'offline' }
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByText('Could not check which replays are available.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'View replay' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry replay list' }).click()
  await expect(page.getByRole('button', { name: 'View replay' })).toBeVisible()
})

test('[MOCK] missing replay table is quiet in the list and available-yet in the player', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  backend.state.failNext = { match: '/rest/v1/session_replays', code: 'PGRST205' }
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByRole('button', { name: 'View replay' })).toHaveCount(0)
  await expect(page.getByText('Could not check which replays are available.')).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Sessions', exact: true }).click()
  backend.state.failNext = { match: '/rest/v1/session_replays', code: 'PGRST205' }
  await page.getByRole('button', { name: 'View replay' }).click()
  await expect(page.getByRole('dialog')).toContainText("Replay isn't available yet.")
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Retry' })).toHaveCount(0)
})

test('[MOCK] reduced motion waits for Play and phone-width replay adds no horizontal overflow', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.setViewportSize({ width: 360, height: 780 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, patient.id, 'Sessions')
  const pageWidthBeforeReplay = await page.evaluate(() => document.documentElement.scrollWidth)
  await page.getByRole('button', { name: 'View replay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  const slider = dialog.getByRole('slider', { name: 'Replay time' })
  await expect(dialog).toContainText('Press Play to animate')
  await page.waitForTimeout(250)
  await expect(slider).toHaveValue('0')
  await dialog.getByRole('button', { name: 'Next sample' }).click()
  await expect(slider).toHaveValue('500')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(pageWidthBeforeReplay)
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  const bounds = await dialog.boundingBox()
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360)
  await dialog.getByRole('button', { name: 'Play' }).click()
  await expect(slider).toHaveValue('1000')
})

test('[MOCK] replay modal remains usable at CSS 200% zoom', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'R1', exercise: ELBOW_FLEXION, daysAgo: 1 }])
  backend.sessionReplays.push(replayRow('R1'))
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await page.setViewportSize({ width: 720, height: 800 })
  await open(page, patient.id, 'Sessions')
  await page.evaluate(() => { document.body.style.zoom = '2' })
  await page.getByRole('button', { name: 'View replay' }).click()
  const dialog = page.getByRole('dialog', { name: 'Session replay' })
  await expect(dialog.getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(dialog.getByRole('slider', { name: 'Replay time' })).toBeVisible()
  const bounds = await dialog.boundingBox()
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(720)
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
})

test('saved rule-check status gates accuracy but leaves raw ROM and legacy scores visible', async ({ browser }) => {
  const { backend, patient } = setup([
    { id: 'legacy', exercise: ELBOW_FLEXION, daysAgo: 20, accuracy: 77, rom: 75 },
    { id: 'supported', exercise: ELBOW_FLEXION, daysAgo: 19, accuracy: 86, rom: 80, validationStatus: 'supported', validationReason: 'ok' },
    { id: 'uncalibrated', exercise: ELBOW_FLEXION, daysAgo: 3, accuracy: 90, rom: 82, validationStatus: 'limited', validationReason: 'uncalibrated' },
    { id: 'failed', exercise: ELBOW_FLEXION, daysAgo: 2, accuracy: 91, rom: 84, validationStatus: 'limited', validationReason: 'form_failed' },
    { id: 'unobserved', exercise: ELBOW_FLEXION, daysAgo: 1, accuracy: 92, rom: 86, validationStatus: 'limited', validationReason: 'form_not_observed' },
    { id: 'unavailable', exercise: ELBOW_FLEXION, daysAgo: 0.8, accuracy: 93, rom: 88, validationStatus: 'unavailable', validationReason: 'not_tracked' },
    { id: 'missing', exercise: ELBOW_FLEXION, daysAgo: 0.5, reps: null },
  ])
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  const rows = page.getByTestId('history-row')
  await expect(rows).toHaveCount(7)
  await expect(rows.filter({ hasText: '77%' }).getByTestId('cell-accuracy')).toContainText('Not assessed')
  await expect(rows.filter({ hasText: '86%' }).getByTestId('cell-accuracy')).toHaveText('86%')
  for (const reason of [
    'Camera not calibrated', 'Form rule not met on counted reps',
    'Form could not be checked for this exercise', 'Tracking not available',
  ]) {
    const cell = rows.getByTestId('cell-accuracy').filter({ hasText: reason })
    await expect(cell).toHaveCount(1)
    await expect(cell).toContainText('—')
    await expect(cell).not.toContainText('%')
  }
  await expect(rows.getByTestId('cell-accuracy').filter({ hasText: 'No result saved' })).toHaveCount(1)

  await page.getByRole('button', { name: 'Progress', exact: true }).click()
  await expect(page.getByTestId('accuracy-figure').getByRole('img')).toHaveAttribute('aria-label', /2 sessions/)
  await expect(page.getByTestId('rom-figure').getByRole('img')).toHaveAttribute('aria-label', /6 sessions/)
  await page.getByLabel('Period').selectOption('7d')
  const empty = page.getByTestId('accuracy-empty')
  await expect(empty).toContainText('Camera not calibrated')
  await expect(empty).toContainText('Form rule not met on counted reps')
  await expect(empty).toContainText('Form could not be checked for this exercise')
  await expect(empty).toContainText('Tracking not available')
  await expect(empty).toContainText('no result saved')
  await expect(page.getByTestId('accuracy-figure').locator('canvas')).toHaveCount(0)
  await expect(page.getByTestId('rom-figure').locator('canvas')).toHaveCount(1)
})

test('D-012 missing target and zero reps take priority over a saved status', async ({ browser }) => {
  const { backend, patient } = setup([
    { id: 'target-conflict', exercise: WRIST_BEND, daysAgo: 2, reps: 8, accuracy: 100, validationStatus: 'supported', validationReason: 'ok' },
    { id: 'zero-conflict', exercise: ELBOW_FLEXION, daysAgo: 1, reps: 0, accuracy: 0, validationStatus: 'limited', validationReason: 'form_failed' },
  ])
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  const rows = page.getByTestId('history-row')
  await expect(rows.filter({ hasText: 'Wrist Bend' }).getByTestId('cell-accuracy')).toContainText('No ROM target set')
  await expect(rows.filter({ hasText: 'Elbow Flexion' }).getByTestId('cell-accuracy')).toHaveText('No reps counted')
  await page.getByRole('button', { name: 'Progress', exact: true }).click()
  await page.getByLabel('Exercise').selectOption(WRIST_BEND)
  await expect(page.getByTestId('accuracy-empty')).toContainText('no ROM target set')
})

test('an old schema retries the legacy query and leaves its scores Not assessed', async ({ browser }) => {
  const { backend, patient } = setup([
    { id: 'old', exercise: ELBOW_FLEXION, daysAgo: 1, accuracy: 85, validationStatus: 'supported', validationReason: 'ok' },
  ])
  backend.state.missingValidationColumns = true
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByTestId('cell-accuracy')).toContainText('85%')
  await expect(page.getByTestId('cell-accuracy')).toContainText('Not assessed')
  expect(backend.calls.filter((call) => call.path.startsWith('/rest/v1/sessions?') && call.method === 'GET')).toHaveLength(2)
})

test('the table is paginated 25 per page, newest first', async ({ browser }) => {
  const many: Seed[] = Array.from({ length: 60 }, (_, i) => ({
    id: `M${i + 1}`, exercise: ELBOW_EXTENSION, plan: GHOST_PLAN, daysAgo: 61 - (i + 1), reps: i + 1, accuracy: 70, rom: 60,
  })) // session number n is n... days after the first: 60 is the newest
  const { backend, patient } = setup(many)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')

  const rows = page.getByTestId('history-row')
  await expect(rows).toHaveCount(25)
  await expect(page.getByTestId('history-range')).toHaveText('Showing 1 to 25 of 60 sessions')
  await expect(rows.first().getByTestId('cell-reps')).toHaveText('60 reps')
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled()

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByTestId('history-range')).toHaveText('Showing 26 to 50 of 60 sessions')
  await expect(rows.first().getByTestId('cell-reps')).toHaveText('35 reps')

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(rows).toHaveCount(10)
  await expect(page.getByTestId('history-range')).toHaveText('Showing 51 to 60 of 60 sessions')
  await expect(rows.last().getByTestId('cell-reps')).toHaveText('1 rep')
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
})

test('one session shows one row and no pager', async ({ browser }) => {
  const { backend, patient } = setup([{ id: 'O1', exercise: ELBOW_FLEXION, daysAgo: 2, reps: 10, accuracy: 85, rom: 75 }])
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Sessions')
  await expect(page.getByTestId('history-row')).toHaveCount(1)
  await expect(page.getByTestId('history-range')).toHaveText('Showing 1 to 1 of 1 session')
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0)
})

test('no sessions: both tabs say so, and a patient with only an unfinished session has nothing to chart', async ({ browser }) => {
  const none = setup([])
  let page = await (await none.backend.newContext(browser, IDS.vera)).newPage()
  await open(page, none.patient.id, 'Sessions')
  await expect(page.getByTestId('history-empty')).toHaveText('No sessions recorded for this patient yet.')
  await page.getByRole('button', { name: 'Progress', exact: true }).click()
  await expect(page.getByTestId('progress-empty')).toContainText('No completed sessions yet')

  const unfinished = setup([{ id: 'U1', exercise: ELBOW_FLEXION, daysAgo: 1, status: 'in_progress' }])
  page = await (await unfinished.backend.newContext(browser, IDS.vera)).newPage()
  await open(page, unfinished.patient.id, 'Sessions')
  await expect(page.getByTestId('history-row')).toHaveCount(1)
  await expect(page.getByTestId('history-row')).toContainText('Not finished')
  await page.getByRole('button', { name: 'Progress', exact: true }).click()
  await expect(page.getByTestId('progress-empty')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('the progress charts: one exercise at a time, two separate charts, a table of the same sessions', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Progress')

  // default exercise: the one with the most sessions that can be drawn (Elbow Flexion)
  const exercise = page.getByLabel('Exercise')
  await expect(exercise).toHaveValue(ELBOW_FLEXION)
  await expect(exercise.locator('option')).toHaveText([
    'Elbow Flexion (4 sessions)', 'Elbow Extension (1 session)', 'Wrist Bend (1 session)',
  ])

  // two charts, each a labelled image with a text description and a canvas that really drew
  const accuracy = page.getByTestId('accuracy-figure')
  const rom = page.getByTestId('rom-figure')
  await expect(accuracy.getByRole('img')).toHaveAttribute('aria-label', /Accuracy line chart, 3 sessions: first 62% .* latest 99% .* lowest 62%, highest 99%/)
  await expect(rom.getByRole('img')).toHaveAttribute('aria-label', /Range of motion line chart, 3 sessions: first 70\.2 degrees .* highest 168\.9 degrees/)
  for (const figure of [accuracy, rom]) {
    const canvas = figure.locator('canvas')
    await expect(canvas).toBeVisible()
    expect((await canvas.boundingBox())!.height).toBeGreaterThan(100)
  }
  await expect(page.locator('canvas')).toHaveCount(2)

  // the table lists every finished session behind the charts (0 reps included, with its reason), oldest first
  const table = page.getByRole('table', { name: 'Sessions behind the charts: Elbow Flexion, oldest first' })
  const rows = table.getByTestId('progress-row')
  await expect(rows).toHaveCount(4) // E1, E2, E3, E4 (the unfinished E5 is not a data point)
  await expect(rows.first()).toContainText('8 / 30 reps')
  await expect(rows.nth(1)).toContainText('71%')
  await expect(rows.nth(3)).toContainText('No reps counted')
  await expect(table.getByRole('columnheader')).toHaveText(['Date', 'Reps done / prescribed', 'Accuracy', 'ROM'])

  // Wrist Bend: no ROM target, so nothing to chart for accuracy (and the reason is stated); ROM has one point
  await exercise.selectOption(WRIST_BEND)
  await expect(page.getByTestId('accuracy-empty')).toContainText('1 session had no ROM target set')
  await expect(accuracy.locator('canvas')).toHaveCount(0)
  await expect(page.getByTestId('rom-single')).toContainText('Only one session with a range of motion so far: 55.0 deg')
  await expect(rom.locator('canvas')).toHaveCount(1)
})

test('the period filter narrows both charts and the table, and says when nothing is left', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await open(page, patient.id, 'Progress')
  const range = page.getByLabel('Period')
  await expect(range.locator('option')).toHaveText(['All sessions', 'Last 7 days', 'Last 30 days', 'Last 90 days'])

  await range.selectOption('30d') // E2 (20 days), E3 (3), E4 (2); E1 (40) is out
  await expect(page.getByTestId('progress-row')).toHaveCount(3)
  await expect(page.getByTestId('accuracy-figure').getByRole('img')).toHaveAttribute('aria-label', /2 sessions/)
  await expect(page.getByTestId('accuracy-single')).toHaveCount(0)

  await range.selectOption('7d') // E3 and E4: one accuracy point, one ROM point, one 0-rep row
  await expect(page.getByTestId('progress-row')).toHaveCount(2)
  await expect(page.getByTestId('accuracy-single')).toContainText('Only one session with an accuracy so far: 99%')
  await expect(page.getByTestId('rom-single')).toContainText('168.9 deg')
  await expect(page.getByTestId('accuracy-figure')).toContainText('A trend needs at least two')

  // Elbow Extension has one session, 10 days ago: nothing in the last 7 days
  await page.getByLabel('Exercise').selectOption(ELBOW_EXTENSION)
  await expect(page.getByTestId('progress-none-in-range')).toContainText('No completed Elbow Extension sessions in this period')
  await expect(page.locator('canvas')).toHaveCount(0)
  await range.selectOption('all')
  await expect(page.getByTestId('progress-row')).toHaveCount(1)
  await expect(page.getByTestId('accuracy-empty')).toContainText('1 session had no plan target found')
})

test('"How progress is measured" is a collapsed note with the plain wording, on both tabs', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  for (const tab of ['Sessions', 'Progress'] as const) {
    await open(page, patient.id, tab)
    const note = page.getByTestId('measure-note')
    await expect(note).toBeVisible()
    await expect(note.getByText('Accuracy', { exact: true })).toBeHidden() // collapsed
    await note.getByText('How progress is measured').click()
    await expect(note.getByText('Accuracy', { exact: true })).toBeVisible()
    await expect(note).toContainText('The largest single movement')
    await expect(note).toContainText('tracking spikes')
    await expect(note).toContainText('No ROM target set')
    await expect(note).toContainText('not a copy from the day of the session')
  }
})

test('an error loading the sessions shows the error state with Retry, never an empty history', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  backend.state.failNext = { match: '/rest/v1/sessions', code: '500', message: 'sessions unavailable' }
  await page.goto(`/#/patients/${patient.id}`)
  await expect(page.getByText('Unable to load this patient')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByTestId('history-empty')).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByRole('button', { name: 'Sessions', exact: true }).click()
  await expect(page.getByTestId('history-row')).toHaveCount(7)
})

test('[MOCK] patient tabs share an alignment and keep the full record in bounds', async ({ browser }) => {
  const { backend, patient } = setup(rich)
  backend.sessionReplays.push(replayRow('E3'))
  const text = 'First line\n' + 'LongEntry'.repeat(18) + '\nLast line'
  backend.planExercises[0]!.special_instructions = text
  const page = await (await backend.newContext(browser, IDS.vera)).newPage()
  await page.route('**/rest/v1/session_notes*', (route) => route.fulfill({
    json: [{ id: 'note', session_id: 'E3', note: text, created_at: ago(2), therapist: { name: 'Test therapist' } }],
  }))
  await page.goto(`/#/patients/${patient.id}`)
  const nav = page.getByRole('navigation', { name: 'Patient record' })
  await expect(nav.getByRole('button')).toHaveCount(5)

  for (const width of [390, 1024, 1536]) {
    await page.setViewportSize({ width, height: 850 })
    for (const name of ['Overview', 'Sessions', 'Progress', 'Clinical Notes', 'Exercise Plans']) {
      const tab = nav.getByRole('button', { name, exact: true })
      await tab.click()
      await expect(tab).toHaveAttribute('aria-pressed', 'true')
      if (name === 'Sessions') await expect(page.getByRole('button', { name: 'View replay' })).toBeVisible()
      if (name === 'Clinical Notes' || name === 'Exercise Plans') {
        const entry = page.getByText(text, { exact: true })
        await expect(entry).toBeVisible()
        await expect(entry).toHaveCSS('white-space', 'pre-wrap')
      }
      if (name === 'Overview' || name === 'Progress') {
        const charts = page.locator('canvas')
        await expect(charts).toHaveCount(2)
        if (width === 1536) {
          await expect.poll(async () => charts.evaluateAll(([a, b]) =>
            Math.abs(a!.getBoundingClientRect().top - b!.getBoundingClientRect().top),
          )).toBeLessThan(2)
        }
      }
      await expect.poll(() => nav.evaluate((bar) => {
        const bounds = bar.getBoundingClientRect()
        const record = bar.parentElement!
        const panel = bar.nextElementSibling!.getBoundingClientRect()
        return document.documentElement.scrollWidth <= innerWidth &&
          Math.abs(bounds.left - panel.left) <= 1 && Math.abs(bounds.right - panel.right) <= 1 &&
          [...record.querySelectorAll('.sl-table-scroll, canvas, article, .app-card, button')].every((item) => {
            const rect = item.getBoundingClientRect()
            return item.scrollWidth <= item.clientWidth + 1 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
          })
      }), { message: name + ' at ' + width + 'px' }).toBe(true)
    }
  }
})
