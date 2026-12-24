import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

test('admin shortcuts reset stale filters while ordinary tab changes preserve them', async ({
  browser,
}) => {
  const context = await createBackend().newContext(browser, IDS.admin)
  try {
    const page = await context.newPage()
    await page.goto('/#/admin')
    await expect(page.locator('.sidebar')).toContainText('Admin Portal')
    await expect(page).toHaveTitle('STREAM Admin Portal')
    await expect(page.locator('header input')).toHaveCount(0)
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(page.getByRole('link', { name: 'Administration' })).toBeVisible()
    await page.getByRole('link', { name: /^Unassigned:/ }).click()
    await expect(page.getByLabel('Unassigned only')).toBeChecked()
    await expect(page.locator('tbody tr:visible')).toHaveCount(5)
    const search = page.getByLabel('Search patients')
    await search.fill('No matches')
    const overview = page.getByRole('tab', { name: 'Overview' })
    await overview.click()
    await page.getByRole('tab', { name: 'Patients' }).click()
    await expect(search).toHaveValue('No matches')
    await overview.click()
    await page.getByRole('link', { name: /^Total patients:/ }).click()
    await expect(search).toHaveValue('')
    await expect(page.getByLabel('Unassigned only')).not.toBeChecked()
    await expect(page.locator('tbody tr:visible')).toHaveCount(6)
    await overview.click()
    await page.getByRole('link', { name: /^Deactivated:/ }).click()
    await expect(page.getByLabel('Status', { exact: true })).toHaveValue('deactivated')
    await page.getByLabel('Search therapists').fill('No matches')
    await overview.click()
    await page.getByRole('link', { name: 'View all' }).click()
    await expect(page.getByLabel('Status', { exact: true })).toHaveValue('all')
    await expect(page.getByLabel('Search therapists')).toHaveValue('')
  } finally {
    await context.close()
  }
})

test('narrow admin layouts keep records and controls within the viewport', async ({ browser }) => {
  const backend = createBackend()
  backend.users[1]!.email = 'a-very-long-therapist-email-address@example.invalid'
  backend.patients[0]!.name = 'AnExceptionallyLongPatientNameWithoutSpaces'
  backend.audit.push({
    id: 'x',
    created_at: new Date().toISOString(),
    actor_email: 'admin@test.invalid',
    action: 'patient.assign',
    target_type: 'patient',
    target_id: backend.patients[1]!.id,
    details: { from: null, to: IDS.veraProfile },
  })
  const context = await backend.newContext(browser, IDS.admin)
  try {
    await context.addInitScript(() => localStorage.setItem('stream-theme', 'dark'))
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/#/admin')
    for (const tab of ['Overview', 'Therapists', 'Patients', 'Audit log']) {
      await page.getByRole('tab', { name: tab }).click()
      const panel = page.getByRole('tabpanel')
      await expect(
        panel.locator(tab === 'Overview' ? '.stat-card' : 'tbody tr').first(),
      ).toBeVisible()
      for (const width of [320, 390, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const elements = [
                  document.documentElement,
                  ...document.querySelectorAll(
                    '.app-tabs, .sl-table-scroll, .adm-actions, .adm-toolbar',
                  ),
                ]
                return elements.every((el) => el.scrollWidth <= el.clientWidth + 1)
              }),
            { message: tab + ' at ' + width + 'px' },
          )
          .toBe(true)
      }
      await page.setViewportSize({ width: 390, height: 800 })
      if (tab === 'Therapists')
        await expect(panel.getByRole('button', { name: /^Deactivate / }).first()).toBeVisible()
      if (tab === 'Patients') await expect(panel.getByRole('combobox').first()).toBeEnabled()
    }
  } finally {
    await context.close()
  }
})

test('admin settings use the account identity and device theme without therapist saves', async ({
  browser,
}) => {
  const context = await createBackend().newContext(browser, IDS.admin)
  try {
    const page = await context.newPage()
    await page.goto('/#/settings')
    await expect(page.getByRole('heading', { name: 'Test Admin' })).toBeVisible()
    await expect(page.getByText('admin@test.invalid', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Notifications' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Security' }).click()
    await expect(page.getByLabel('Current Password', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Preferences' }).click()
    await expect(page.getByRole('button', { name: 'Save Preferences' })).toHaveCount(0)
    await page.getByLabel('Theme').selectOption('dark')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Test Admin' })).toBeVisible()
    await expect(page.locator('html')).toHaveClass(/dark/)
  } finally {
    await context.close()
  }
})
