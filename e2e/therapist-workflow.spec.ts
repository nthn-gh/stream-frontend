import { test, expect } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

test('caseload filters, header search and keyboard navigation stay in sync', async ({
  browser,
}) => {
  const backend = createBackend()
  const patient = backend.patients[0]!
  patient.therapist_id = IDS.veraProfile
  patient.status = 'needs_attention'
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto('/#/dashboard')
  await page.getByRole('link', { name: /Needs attention: 1/ }).click()
  const list = page.getByRole('table', { name: 'Patient List' })
  await expect(list.getByRole('button', { name: 'View' })).toHaveCount(1)
  await expect(list).toContainText(patient.name)
  const search = page.getByRole('searchbox', { name: 'Search patients' })
  await search.fill('Test Patient 2')
  await search.press('Enter')
  await expect(list).toContainText('Test Patient 2')
  await expect(list).not.toContainText(patient.name)
  await page.getByLabel('Filter patient list').fill('no matching names')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(list.getByRole('button', { name: 'View' })).toHaveCount(2)
  await list.getByRole('row').filter({ hasText: patient.name }).getByRole('button').press('Enter')
  await expect(page.getByRole('heading', { name: patient.name, exact: true })).toBeVisible()
  await context.close()
})

test('reports export only the selected patient and range after generation', async ({ browser }) => {
  const backend = createBackend()
  const patient = backend.patients[0]!
  patient.therapist_id = IDS.veraProfile
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.goto('/#/reports')
  const picker = page.getByLabel('Patient', { exact: true })
  await picker.selectOption(patient.id)
  const generate = page.getByRole('button', { name: 'Generate report' })
  const exportButton = page.getByRole('button', { name: 'Download PDF' })
  await generate.click()
  await expect(page.locator('#report-detail')).toContainText(patient.name)
  const download = page.waitForEvent('download')
  await exportButton.click()
  expect((await download).suggestedFilename()).toContain(patient.name.replace(/\s+/g, '_'))
  await page.getByLabel('Date range').selectOption('90')
  await expect(exportButton).toHaveCount(0)
  await expect(page.locator('#report-detail')).toHaveCount(0)
  await generate.click()
  await expect(exportButton).toBeVisible()
  await picker.selectOption(backend.patients[1]!.id)
  await expect(exportButton).toHaveCount(0)
  await expect(page.locator('#report-detail')).toHaveCount(0)
  await context.close()
})

test('narrow dark mode keeps patient actions and every profile section reachable', async ({
  browser,
}) => {
  const backend = createBackend()
  const context = await backend.newContext(browser, IDS.vera)
  await context.addInitScript(() => localStorage.setItem('stream-theme', 'dark'))
  const page = await context.newPage()
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/#/dashboard')
  await expect(page.getByRole('button', { name: 'Notifications' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'View', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Exercise Plans', exact: true })).toBeInViewport({
    ratio: 1,
  })
  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await context.close()
})
