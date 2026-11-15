import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { expect, test } from '@playwright/test'
import { authFiles, demoTherapist } from './helpers'

test('save manually authenticated admin and demo therapist sessions', async ({ browser, baseURL }) => {
  const roles = [
    { label: 'admin', file: authFiles.admin, home: /#\/admin$/ },
    { label: 'demo therapist', file: authFiles.therapist, home: /#\/dashboard$/, name: demoTherapist },
  ]

  for (const role of roles) {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      await page.goto('/#/login')
      await expect(page.getByRole('heading', { name: 'Therapist Portal' })).toBeVisible()
      console.log(`Log in as ${role.label}, then press Resume in the Playwright inspector`)
      await page.pause()
      await expect(page).toHaveURL(role.home)
      if (role.name) {
        await expect(page.locator('.sidebar-user .user-name')).toHaveText(role.name)
      }

      await mkdir(dirname(role.file), { recursive: true })
      await context.storageState({ path: role.file })
    } finally {
      await context.close()
    }
  }
})
