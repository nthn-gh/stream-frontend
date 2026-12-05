import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

const rpcPath = '/rest/v1/rpc/assign_plan_exercise'
const olderPlanId = '00000000-0000-4000-8000-000000000601'
const latestPlanId = '00000000-0000-4000-8000-000000000602'
const elbowFlexionId = '00000000-0000-4000-8000-000000000301'
const shoulderFlexionId = '00000000-0000-4000-8000-000000000302'
const wristBendId = '00000000-0000-4000-8000-000000000303'

function setupAssignment() {
  const backend = createBackend()
  const patient = backend.patients.find((row) => row.therapist_id === IDS.veraProfile)!
  patient.has_account = true
  backend.exercises.push(
    { id: elbowFlexionId, name: 'Elbow Flexion', category: 'upper_body', difficulty: 'medium', duration_seconds: 600 },
    { id: shoulderFlexionId, name: 'Shoulder Flexion', category: 'upper_body', difficulty: 'easy', duration_seconds: 600 },
    { id: wristBendId, name: 'Wrist Bend', category: 'upper_body', difficulty: 'easy', duration_seconds: 600 },
    { id: '00000000-0000-4000-8000-000000000304', name: 'Forearm Supination', category: 'upper_body', difficulty: 'medium', duration_seconds: 600 },
    { id: '00000000-0000-4000-8000-000000000305', name: 'Standing Balance', category: 'balance', difficulty: 'easy', duration_seconds: 600 },
  )
  return { backend, patient }
}

test('assigns a supported exercise to the newest active plan and keeps the save if notification fails', async ({ browser }) => {
  const { backend, patient } = setupAssignment()
  backend.plans.push(
    { id: olderPlanId, patient_id: patient.id, therapist_id: IDS.veraProfile, name: 'Earlier plan', status: 'active', created_at: '2026-11-22', start_date: '2026-12-20', end_date: '2026-12-31' },
    { id: latestPlanId, patient_id: patient.id, therapist_id: IDS.veraProfile, name: 'Newest active plan', status: 'active', created_at: '2026-11-24', start_date: '2026-11-24', end_date: '2026-12-24' },
  )
  const assignedElbowExtension = { id: 'existing-elbow-extension', plan_id: latestPlanId, exercise_id: backend.exercises[0]!.id, sets: 3, reps: 10, order: 2 }
  backend.planExercises.push(assignedElbowExtension)

  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Assign exercise', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Assign exercise' })
  const exercise = dialog.getByRole('combobox', { name: 'Exercise' })
  const save = dialog.getByRole('button', { name: 'Assign exercise', exact: true })
  const assignments = () => backend.calls.filter(({ method, path }) => method === 'POST' && path.startsWith(rpcPath))

  await expect(dialog.getByText('Adding to: Newest active plan')).toBeVisible()
  await expect(exercise.getByRole('option')).toHaveCount(5)
  await expect(exercise.getByRole('option', { name: 'Elbow Extension (already assigned)' })).toBeDisabled()
  await expect(exercise.getByRole('option', { name: 'Wrist Bend' })).toBeEnabled()
  await expect(exercise.getByRole('option', { name: /Supination|Balance/ })).toHaveCount(0)

  await exercise.selectOption(elbowFlexionId)
  await dialog.getByRole('spinbutton', { name: 'Sets' }).fill('2.5')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('positive whole numbers')
  await dialog.getByRole('spinbutton', { name: 'Sets' }).fill('2')
  await dialog.getByRole('spinbutton', { name: 'Reps' }).fill('8')
  await dialog.getByRole('spinbutton', { name: 'ROM min (°)' }).fill('95')
  await dialog.getByRole('spinbutton', { name: 'ROM max (°)' }).fill('90')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('minimum no higher than the maximum')
  expect(assignments()).toHaveLength(0)

  await dialog.getByRole('spinbutton', { name: 'ROM min (°)' }).fill('')
  backend.planExercises.push({ ...assignedElbowExtension, id: 'concurrently-added-flexion', exercise_id: elbowFlexionId, order: 3 })
  await save.click()
  await expect(dialog.getByRole('alert')).toHaveText('This exercise is already assigned to the active plan.')
  expect(backend.planExercises.filter((entry) => entry.exercise_id === elbowFlexionId)).toHaveLength(1)

  await exercise.selectOption(wristBendId)
  backend.state.failNext = { match: '/rest/v1/notifications', code: '42501', message: 'notification denied' }
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Exercise assigned, but the patient could not be notified.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Wrist Bend', exact: true })).toBeVisible()
  expect(assignments().at(-1)?.body).toEqual({ p_patient_id: patient.id, p_exercise_id: wristBendId, p_sets: 2, p_reps: 8, p_rom_max: 90 })
  expect(backend.planExercises.at(-1)).toMatchObject({ plan_id: latestPlanId, exercise_id: wristBendId, rom_min_degrees: null, rom_max_degrees: 90, order: 4 })
  expect(backend.calls.find(({ method, path }) => method === 'POST' && path.startsWith('/rest/v1/notifications'))?.body).toEqual({
    user_id: backend.patientUserId(patient), title: 'Exercise plan updated', body: 'Your therapist added an exercise to "Newest active plan".', type: 'plan_updated',
  })
  expect(backend.calls.some(({ method, path }) => method === 'POST' && /^\/rest\/v1\/(exercise_plans|plan_exercises|sessions)(\?|$)/.test(path))).toBe(false)
  await context.close()
})

test('opens the existing wizard with the patient preselected when there is no active plan', async ({ browser }) => {
  const { backend, patient } = setupAssignment()
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Assign exercise', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Assign exercise' })
  await expect(dialog.getByText('This patient has no active plan.')).toBeVisible()
  await expect(dialog.getByRole('combobox')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Create exercise plan' }).click()
  await expect(page).toHaveURL(`/#/assign-exercise?patientId=${patient.id}`)
  await expect(page.getByText(`Assigning to ${patient.name}`, { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continue to Exercises' })).toBeEnabled()
  expect(backend.plans).toHaveLength(0)
  await context.close()
})

test('shows the prior therapist empty state when their active plan is newer than the caller’s plan', async ({ browser }) => {
  const { backend, patient } = setupAssignment()
  backend.plans.push(
    { id: olderPlanId, patient_id: patient.id, therapist_id: IDS.veraProfile, name: 'Earlier plan I own', status: 'active', created_at: '2026-11-22', start_date: '2026-11-22', end_date: '2026-12-22' },
    { id: latestPlanId, patient_id: patient.id, therapist_id: IDS.ianProfile, name: 'Plan from previous therapist', status: 'active', created_at: '2026-11-24', start_date: '2026-11-24', end_date: '2026-12-24' },
  )
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Assign exercise', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Assign exercise' })
  await expect(dialog.getByText('The patient’s active plan belongs to another therapist.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Create exercise plan' })).toBeVisible()
  await expect(dialog.getByRole('combobox')).toHaveCount(0)
  expect(backend.calls.some(({ path }) => path.startsWith(rpcPath))).toBe(false)
  await context.close()
})
