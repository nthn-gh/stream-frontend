import { expect, test, type Browser } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

async function alertsPage(browser: Browser, dark = false) {
  const backend = createBackend()
  const patient = backend.patients.find((p) => p.therapist_id === IDS.veraProfile)!
  const context = await backend.newContext(browser, IDS.vera)
  if (dark) await context.addInitScript(() => localStorage.setItem('stream-theme', 'dark'))
  const page = await context.newPage()
  // Deliberately mix event types and priorities. A technical issue can be high priority.
  const rows = [
    { priority: 'high', type: 'technical_issue', message: 'Upload interrupted.' },
    { priority: 'moderate', type: 'missed_session', message: 'Missed a scheduled session.' },
    { priority: 'low', type: 'low_performance', message: 'Review the latest score.' },
    { priority: 'high', type: 'missed_session', message: 'Earlier alert.' },
  ].map((row, index) => ({
    ...row, id: String(index), patient_id: patient.id, patient: { name: patient.name },
    created_at: new Date(Date.now() - index * 3600000).toISOString(), resolved: index === 3,
  }))
  await page.route('**/rest/v1/alerts*', (route) => route.fulfill({ json: rows }))
  const list = page.getByRole('list', { name: 'Patient alerts' })
  const filters = page.getByRole('group', { name: 'Filter alerts by priority' })
  return { page, rows, patient, list, filters }
}

test('priority badges distinguish alerts and only unresolved high alerts highlight the row', async ({ browser }) => {
  const { page, patient, list, filters } = await alertsPage(browser)
  await page.goto('/#/alerts')
  const items = list.getByRole('listitem')
  await expect(items).toHaveCount(3)
  const accents = []
  for (const [index, priority] of ['High', 'Moderate', 'Low'].entries()) {
    const item = items.nth(index)
    const button = filters.getByRole('button', { name: priority + ' 1' })
    const label = item.getByText(priority, { exact: true })
    await expect(label.locator('svg')).toBeVisible()
    await expect(label).toHaveCSS('border-top-style', 'solid')
    accents.push(await label.evaluate((el) => getComputedStyle(el).borderTopColor))
    const highlighted = await item.evaluate((el) => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)')
    expect(highlighted).toBe(priority === 'High')
    expect(await item.evaluate((el) => getComputedStyle(el, '::before').content)).toBe('none')
    await button.click()
    await expect(button).toHaveCSS('box-shadow', 'none')
    await expect(items).toHaveCount(1)
    await expect(items.first().getByText(priority, { exact: true })).toBeVisible()
    await button.click()
  }
  expect(new Set(accents).size).toBe(3)
  await filters.getByRole('button', { name: 'High 1' }).click()
  await page.getByLabel('Show resolved').check()
  await expect(filters.getByRole('button', { name: 'High 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect(items).toHaveCount(2)
  await expect(items.last().getByText('Resolved', { exact: true })).toBeVisible()
  await expect(items.last()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(items.last().getByText('High', { exact: true })).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(items.last().getByRole('button', { name: 'Mark resolved' })).toHaveCount(0)
  await expect(page.getByText('3 unresolved alerts across your caseload.')).toBeVisible()
  await list.getByRole('link', { name: 'View patient' }).click()
  await expect(page).toHaveURL(new RegExp('/patients/' + patient.id + '$'))
})

test('marking one alert resolved keeps the list visible and updates counts', async ({ browser }) => {
  const { page, rows, list, filters } = await alertsPage(browser)
  await page.goto('/#/alerts')
  const mark = list.getByRole('button', { name: 'Mark resolved' })
  await expect(mark).toHaveCount(3)
  const request = page.waitForRequest((req) => req.method() === 'PATCH' && req.url().includes('/alerts?'))
  await page.route('**/rest/v1/alerts*', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    await expect(list).toBeVisible()
    await route.fulfill({ json: { ...rows[0], resolved: true } })
  })
  await mark.first().click()
  const update = await request
  expect(new URL(update.url()).searchParams.get('id')).toBe('eq.0')
  expect(update.postDataJSON().resolved).toBe(true)
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByText('2 unresolved alerts across your caseload.')).toBeVisible()
  await filters.getByRole('button', { name: 'High 0' }).click()
  await expect(page.getByText('No matching alerts')).toBeVisible()
  await page.getByRole('button', { name: 'Clear priority filter' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
})

test('dark mode keeps long alert messages and actions in bounds', async ({ browser }) => {
  const { page, rows, list } = await alertsPage(browser, true)
  rows[0]!.message = 'First line\n' + 'LongEntry'.repeat(25)
  rows[0]!.patient.name = 'LongName'.repeat(12)
  await page.goto('/#/alerts')
  await expect(list).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark/)
  for (const width of [320, 390, 768, 1181, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect.poll(() => page.locator('main').evaluate((main) =>
      document.documentElement.scrollWidth <= window.innerWidth &&
      [...main.querySelectorAll('li, h2, p, button, a')].every((el) =>
        el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
      ),
    )).toBe(true)
  }
})
