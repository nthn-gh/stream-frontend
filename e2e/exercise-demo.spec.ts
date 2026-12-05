import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

// All data here is made up and the Supabase project is mocked: these tests show what the portal does
// with a demo address (or none), not that the real bucket or its policies work.

const elbowFlexionId = '00000000-0000-4000-8000-000000000301'
const wristBendId = '00000000-0000-4000-8000-000000000303'
const planId = '00000000-0000-4000-8000-000000000602'
const demoUrl = 'https://bxunyqjcjpfarjcywmlx.supabase.co/storage/v1/object/public/exercise-demos/elbow-flexion.gif'

function setup({ assigned }: { assigned: boolean }) {
  const backend = createBackend()
  const patient = backend.patients.find((row) => row.therapist_id === IDS.veraProfile)!
  patient.has_account = true
  backend.exercises.push(
    { id: elbowFlexionId, name: 'Elbow Flexion', category: 'upper_body', difficulty: 'medium', duration_seconds: 600, demo_url: demoUrl },
    { id: wristBendId, name: 'Wrist Bend', category: 'upper_body', difficulty: 'easy', duration_seconds: 600, demo_url: null },
  )
  backend.plans.push({
    id: planId, patient_id: patient.id, therapist_id: IDS.veraProfile, name: 'Home plan', status: 'active',
    created_at: '2026-11-24', start_date: '2026-11-24', end_date: '2026-12-24',
  })
  if (assigned) {
    backend.planExercises.push(
      { id: 'plan-row-elbow', plan_id: planId, exercise_id: elbowFlexionId, sets: 3, reps: 10, order: 1 },
      { id: 'plan-row-wrist', plan_id: planId, exercise_id: wristBendId, sets: 2, reps: 8, order: 2 },
    )
  }
  return { backend, patient }
}

const noWritesToStorage = (calls: Array<{ method: string; path: string }>) =>
  calls.filter(({ method, path }) => method !== 'GET' && path.startsWith('/storage/')).length

test('the assignment dialog previews the demo of the selected exercise, or says it is coming soon', async ({ browser }) => {
  const { backend, patient } = setup({ assigned: false })
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Assign exercise', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Assign exercise' })
  const exercise = dialog.getByRole('combobox', { name: 'Exercise' })

  await expect(exercise).toBeVisible()
  await expect(dialog.getByTestId('exercise-demo-thumb')).toHaveCount(0)

  await exercise.selectOption(elbowFlexionId)
  const demo = dialog.getByRole('img', { name: 'Demo of Elbow Flexion' })
  await expect(demo).toBeVisible()
  await expect(demo).toHaveAttribute('src', demoUrl)
  await expect.poll(() => demo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)

  await exercise.selectOption(wristBendId)
  await expect(dialog.getByRole('img', { name: 'Demo coming soon' })).toBeVisible()
  await expect(dialog.locator('img')).toHaveCount(0)

  expect(backend.calls.some(({ path }) => path.startsWith('/rest/v1/exercises') && decodeURIComponent(path).includes('demo_url'))).toBe(true)
  expect(backend.calls.some(({ path }) => path.startsWith('/storage/v1/object/public/exercise-demos/elbow-flexion.gif'))).toBe(true)
  expect(noWritesToStorage(backend.calls)).toBe(0)
  await context.close()
})

test('the patient exercise list shows the demo beside Elbow Flexion and a placeholder where there is none', async ({ browser }) => {
  const { backend, patient } = setup({ assigned: true })
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Exercise Plans', exact: true }).click()

  const elbow = page.locator('.plan-row').filter({ hasText: 'Elbow Flexion' })
  const wrist = page.locator('.plan-row').filter({ hasText: 'Wrist Bend' })
  await expect(elbow.getByRole('img', { name: 'Demo of Elbow Flexion' })).toHaveAttribute('src', demoUrl)
  await expect(elbow.getByText('3 sets x 10 reps')).toBeVisible()
  await expect(wrist.getByRole('img', { name: 'Demo coming soon' })).toBeVisible()
  await expect(wrist.locator('img')).toHaveCount(0)
  await expect(wrist.getByText('2 sets x 8 reps')).toBeVisible()
  await context.close()
})

test('a demo file that cannot be loaded shows a placeholder, never a broken image', async ({ browser }) => {
  const { backend, patient } = setup({ assigned: true })
  backend.state.failDemoImages = true
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Exercise Plans', exact: true }).click()

  const elbow = page.locator('.plan-row').filter({ hasText: 'Elbow Flexion' })
  await expect(elbow.getByRole('img', { name: 'Demo not available right now' })).toBeVisible()
  await expect(elbow.locator('img')).toHaveCount(0)
  await context.close()
})

test('with reduced motion the demo is a still frame, not an animated image', async ({ browser }) => {
  const { backend, patient } = setup({ assigned: true })
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`/#/patients/${patient.id}`)
  await page.getByRole('button', { name: 'Exercise Plans', exact: true }).click()

  const elbow = page.locator('.plan-row').filter({ hasText: 'Elbow Flexion' })
  await expect(elbow.getByRole('img', { name: 'Demo of Elbow Flexion' })).toBeVisible()
  await expect(elbow.locator('canvas')).toBeVisible()
  await expect(elbow.locator('img')).toHaveCount(0)
  await context.close()
})
