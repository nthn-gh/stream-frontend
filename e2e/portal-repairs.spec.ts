import { test, expect } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

for (const role of ['vera', 'admin'] as const) {
  test(
    role + ' must verify the current password without signing out the active session',
    async ({ browser }) => {
      const backend = createBackend()
      const context = await backend.newContext(browser, IDS[role])
      try {
        const page = await context.newPage()
        await page.goto('/#/settings')
        await page.getByRole('button', { name: 'Security' }).click()
        const current = page.getByLabel('Current Password', { exact: true })
        const update = page.getByRole('button', { name: 'Update Password' })
        const updates = () =>
          backend.calls.filter((c) => c.method === 'PUT' && c.path.startsWith('/auth/v1/user'))
        await current.fill('Synthetic-wrong-42')
        await page.getByLabel('New Password', { exact: true }).fill('Synthetic-new-56')
        await page.getByLabel('Confirm New Password', { exact: true }).fill('Synthetic-new-56')
        await update.click()
        await expect(page.getByText(/Failed to update password/).first()).toBeVisible()
        await expect(current).toHaveValue('')
        expect(updates()).toHaveLength(0)
        await current.fill('Synthetic-current-42')
        await update.click()
        await expect(page.locator('.success-toast')).toContainText('Password updated successfully!')
        expect(updates()).toHaveLength(1)
        expect(updates()[0]?.body).toMatchObject({
          password: 'Synthetic-new-56',
          current_password: 'Synthetic-current-42',
        })
        expect(
          backend.calls.filter((c) => c.path.startsWith('/auth/v1/logout')).map((c) => c.path),
        ).toEqual(['/auth/v1/logout?scope=local'])
        await page.reload()
        await expect(page.getByRole('button', { name: 'Security' })).toBeVisible()
      } finally {
        await context.close()
      }
    },
  )
}

test('audit log refreshes on return after patient assignment', async ({ browser }) => {
  const context = await createBackend().newContext(browser, IDS.admin)
  try {
    const page = await context.newPage()
    await page.goto('/#/admin?tab=audit')
    await expect(page.locator('.adm-audit .adm-empty')).toBeVisible()
    await page.getByRole('tab', { name: 'Patients' }).click()
    await page
      .getByLabel('Therapist for Test Patient 1', { exact: true })
      .selectOption({ label: 'Vera Verified' })
    await page.getByRole('dialog').getByRole('button', { name: 'Assign', exact: true }).click()
    await expect(page.locator('.app-toast').last()).toContainText('assigned')
    await page.getByRole('tab', { name: 'Audit log' }).click()
    await expect(page.locator('.adm-audit tbody tr').first()).toContainText('Test Patient 1')
  } finally {
    await context.close()
  }
})

test('dashboard distinguishes a failed session request from zero and retries the list and count together', async ({
  browser,
}) => {
  const backend = createBackend()
  const context = await backend.newContext(browser, IDS.vera)
  try {
    const page = await context.newPage()
    for (let i = 0; i < 5; i++)
      backend.sessions.push({
        id: 's' + i,
        patient_id: backend.patients[1]!.id,
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
    backend.state.failNext = { match: '/rest/v1/sessions', message: 'Session total unavailable' }
    await page.goto('/#/dashboard')
    const stat = page
      .locator('.stat-card')
      .filter({ hasText: 'Sessions today' })
      .locator('.stat-value')
    await expect(page.getByText("Unable to load today's sessions.")).toBeVisible()
    await expect(stat).toHaveText('—')
    await page.locator('.activity').getByRole('button', { name: 'Retry' }).click()
    await expect(stat).toHaveText('5')
    await expect(page.locator('.session-row')).toHaveCount(4)
    await expect(page.locator('.session-row').first()).toContainText('Test Patient 2')
    await expect(page.locator('.session-row time').first()).toHaveText(/\d{1,2}:\d{2} (AM|PM)/)
  } finally {
    await context.close()
  }
})

test('display preferences apply immediately and persist on reload', async ({ browser }) => {
  const context = await createBackend().newContext(browser, IDS.vera)
  try {
    const page = await context.newPage()
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Preferences', exact: true }).click()
    await page.getByLabel('Date Format').selectOption('YYYY-MM-DD')
    await page.getByLabel('Time Format').selectOption('24h')
    await page.getByRole('button', { name: 'Save Preferences' }).click()
    await expect(page.locator('.success-toast')).toContainText('Display preferences saved!')
    const check = async () => {
      await expect(page.locator('.header-date')).toHaveText(/^\d{4}-\d{2}-\d{2}$/)
      await expect(page.locator('.header-time')).toHaveText(/^\d{2}:\d{2}$/)
    }
    await check()
    await page.reload()
    await check()
  } finally {
    await context.close()
  }
})
