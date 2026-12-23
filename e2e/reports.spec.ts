import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

test('custom dates include both endpoints and keep each movement and patient separate', async ({
  browser,
}) => {
  const backend = createBackend()
  backend.state.missingValidationColumns = true
  const patient = backend.patients[1]!
  const elbow = backend.exercises[0]!
  backend.exercises.push({ ...elbow, id: 'wrist', name: 'Wrist Flexion' })
  function session(date: string, rom: number, exercise = elbow.id, status = 'completed') {
    const timestamp = new Date(date).toISOString()
    backend.sessions.push({
      id: date,
      patient_id: patient.id,
      plan_id: null,
      exercise_id: exercise,
      completed_at: timestamp,
      status,
      duration_seconds: 90,
    })
    backend.sessionLogs.push({
      session_id: date,
      created_at: timestamp,
      range_of_motion: rom,
      reps_completed: 3,
      accuracy_score: null,
    })
  }
  session('2025-12-31T23:59:59', 160)
  session('2026-01-01T00:00:00', 62)
  session('2026-01-14T12:00:00', 132, 'wrist')
  session('2026-01-19T10:00:00', 87, elbow.id, 'paused')
  session('2026-01-31T23:59:59', 71)
  session('2026-02-01T00:00:00', 150)
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  const note = {
    patient_id: patient.id,
    created_at: '2026-01-14T12:00:00Z',
    note: 'Review at next visit',
  }
  await page.route('**/rest/v1/session_notes*', (route) =>
    route.fulfill({
      json: [
        note,
        { ...note, patient_id: backend.patients[0]!.id, note: 'Another patient' },
        { ...note, created_at: '2025-11-04T12:00:00Z', note: 'Prior period' },
      ],
    }),
  )
  await page.goto('/#/reports')
  await page.getByLabel('Patient', { exact: true }).selectOption(patient.id)
  await page.getByLabel('Date range').selectOption('custom')
  await page.getByLabel('Start date').fill('2026-01-01')
  await page.getByLabel('End date').fill('2026-01-31')
  await page.getByRole('button', { name: 'Generate report' }).click()
  const report = page.locator('#report-detail')
  await expect(report.locator('.metrics')).toContainText('+9°')
  await expect(report.locator('.metrics')).toContainText('0 of 3 sessions scored')
  await expect(
    report.getByRole('table', { name: 'Completed sessions' }).locator('tbody tr'),
  ).toHaveCount(3)
  await expect(report).toContainText('Wrist Flexion')
  await expect(report).toContainText(note.note)
  await expect(report).not.toContainText(/Another patient|Prior period/)
  await page.getByLabel('End date').fill('2026-01-30')
  await expect(report).toHaveCount(0)
  await context.close()
})

test('long notes fit on mobile and print over multiple pages, failed refresh clears the export', async ({
  browser,
}) => {
  const backend = createBackend()
  const patient = backend.patients[1]!
  const context = await backend.newContext(browser, IDS.vera)
  await context.addInitScript(() => localStorage.setItem('stream-theme', 'dark'))
  const page = await context.newPage()
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route('**/rest/v1/session_notes*', (route) =>
    route.fulfill({
      json: [
        {
          patient_id: patient.id,
          created_at: new Date().toISOString(),
          therapist: { name: 'Test therapist' },
          note: 'Follow-up assessment.\n'.repeat(155) + 'End of assessment.',
        },
      ],
    }),
  )
  await page.goto('/#/reports')
  await page.getByLabel('Patient', { exact: true }).selectOption(patient.id)
  const generate = page.getByRole('button', { name: 'Generate report' })
  const download = page.getByRole('button', { name: 'Download PDF' })
  await generate.click()
  await expect(page.locator('#report-detail')).toContainText('End of assessment.')
  await expect(page.locator('#report-detail')).toContainText('No sessions in this period.')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  const waiting = page.waitForEvent('download')
  await download.click()
  const pdf = await readFile(await (await waiting).path())
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length).toBeGreaterThanOrEqual(4)
  await page.unroute('**/rest/v1/session_notes*')
  backend.state.failNext = { match: '/rest/v1/session_notes', message: 'unavailable' }
  await generate.click()
  await expect(
    page.getByText('Could not load the complete report.', { exact: false }),
  ).toBeVisible()
  await expect(download).toHaveCount(0)
  await context.close()
})
