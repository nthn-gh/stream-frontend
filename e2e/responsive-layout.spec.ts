import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

const patientId = '00000000-0000-4000-8000-000000000101'
const therapistRoutes = [
  '/dashboard', '/patients', `/patients/${patientId}`, '/assign-exercise',
  '/alerts', '/messages', '/reports', '/settings',
]
const adminRoutes = ['/admin', '/admin?tab=therapists', '/admin?tab=patients', '/admin?tab=audit']
const headingFor = (route: string) => route.startsWith('/patients/') ? 'Test Patient 2'
  : ({ '/dashboard': 'Dashboard', '/patients': 'Patients', '/assign-exercise': 'Assign Exercise Plan',
      '/alerts': 'Alerts', '/messages': 'Messages', '/reports': 'Reports', '/settings': 'Settings' } as Record<string, string>)[route] ?? 'Administration'

for (const width of [1440, 1024, 834, 390]) {
  test(`portal pages fit ${width}px without page-wide horizontal scroll`, async ({ browser }) => {
    test.setTimeout(180_000)
    const backend = createBackend()
    const therapistContext = await backend.newContext(browser, IDS.vera)
    const adminContext = await backend.newContext(browser, IDS.admin)
    const therapist = await therapistContext.newPage()
    const admin = await adminContext.newPage()
    await therapist.setViewportSize({ width, height: 900 })
    await admin.setViewportSize({ width, height: 900 })
    const smallTargets: string[] = []

    for (const [page, routes] of [[therapist, therapistRoutes], [admin, adminRoutes]] as const) {
      for (const route of routes) {
        await page.goto(`/#${route}`)
        await expect(page.locator('.app-content')).toBeVisible()
        if (route === '/dashboard') await expect(page.locator('.stats-grid')).toBeVisible()
        else await expect(page.locator('.app-content h1').first()).toHaveText(headingFor(route))
        if (route.includes('?tab=')) await expect(page.getByRole('tab', { name: route.split('=')[1], exact: false })).toHaveAttribute('aria-selected', 'true')
        await page.waitForLoadState('networkidle')
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `${width}px ${route} overflowed by ${overflow}px`).toBeLessThanOrEqual(1)
        const clipped = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('button, h1, h2, h3'))
          .filter((el) => {
            const style = getComputedStyle(el)
            return el.getClientRects().length > 0 && style.visibility === 'visible'
              && ((style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1)
                || (style.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1))
          })
          .map((el) => `${el.tagName.toLowerCase()} “${el.textContent?.trim().slice(0, 30)}”`))
        expect(clipped, `${width}px ${route} clipped text`).toEqual([])
        if (width <= 1180) {
          const short = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('button, a[href], select'))
            .filter((el) => {
              const rect = el.getBoundingClientRect()
              const style = getComputedStyle(el)
              return rect.width > 0 && rect.height > 0 && style.visibility === 'visible' && !el.closest('[inert]')
                && (rect.width < 44 || rect.height < 44)
            })
            .map((el) => `${el.tagName.toLowerCase()}.${el.className} “${el.textContent?.trim().slice(0, 24)}” ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`))
          smallTargets.push(...short.map((item) => `${route}: ${item}`))
        }
      }
    }
    expect([...new Set(smallTargets)], `${width}px undersized targets`).toEqual([])
    await therapistContext.close()
    await adminContext.close()
  })
}

for (const width of [1024, 390]) {
  test(`navigation drawer is keyboard operable at ${width}px`, async ({ browser }) => {
    const backend = createBackend()
    const context = await backend.newContext(browser, IDS.vera)
    const page = await context.newPage()
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/#/dashboard')
    const menu = page.getByRole('button', { name: 'Open navigation menu' })
    await menu.click()
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('button', { name: 'Logout' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await menu.click()
    await page.getByRole('dialog', { name: 'Navigation menu' }).getByRole('link', { name: 'Patients' }).click()
    await expect(page).toHaveURL(/#\/patients$/)
    await expect(page.getByRole('heading', { name: 'Patients', exact: true })).toBeVisible()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await expect(menu).toBeFocused()
    await menu.click()
    await page.locator('.drawer-scrim').click({ position: { x: width - 16, y: 100 } })
    await expect(menu).toBeFocused()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await menu.click()
    expect(await page.locator('#app-sidebar').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s')
    await page.keyboard.press('Escape')
    if (width === 390) {
      await page.getByRole('button', { name: 'Search patients' }).click()
      await expect(page.getByRole('searchbox', { name: 'Search patients' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'Search patients' })).toBeVisible()
    }
    await context.close()
  })
}

for (const width of [1440, 1024, 834, 390]) {
  test(`standalone views fit ${width}px`, async ({ browser }) => {
    const backend = createBackend()
    const guestContext = await backend.newContext(browser, null)
    const inactiveContext = await backend.newContext(browser, IDS.ian)
    const guest = await guestContext.newPage()
    const inactive = await inactiveContext.newPage()
    await guest.setViewportSize({ width, height: 900 })
    await inactive.setViewportSize({ width, height: 900 })
    await guest.goto('/#/login')
    await expect(guest.getByRole('heading', { name: 'Portal sign in' })).toBeVisible({ timeout: 15_000 })
    await inactive.goto('/#/account-status')
    await expect(inactive.getByRole('heading', { name: 'Account status' })).toBeVisible()
    for (const page of [guest, inactive]) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      const clipped = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('button, h1, h2, h3'))
        .filter((el) => {
          const style = getComputedStyle(el)
          return el.getClientRects().length > 0 && style.visibility === 'visible'
            && ((style.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1)
              || (style.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1))
        })
        .map((el) => `${el.tagName.toLowerCase()} “${el.textContent?.trim().slice(0, 30)}”`))
      expect(clipped, `${width}px ${page.url()} clipped text`).toEqual([])
      if (width <= 1180) {
        const short = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('button, a[href], select'))
          .filter((el) => {
            const rect = el.getBoundingClientRect()
            return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility === 'visible'
              && (rect.width < 44 || rect.height < 44)
          })
          .map((el) => `${el.tagName.toLowerCase()}.${el.className} “${el.textContent?.trim().slice(0, 24)}” ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`))
        expect(short, `${width}px ${page.url()} undersized targets`).toEqual([])
      }
    }
    await guestContext.close()
    await inactiveContext.close()
  })
}

test('phone modals keep their footers visible while the body scrolls', async ({ browser }) => {
  const backend = createBackend()
  const therapistContext = await backend.newContext(browser, IDS.vera)
  const adminContext = await backend.newContext(browser, IDS.admin)
  const therapist = await therapistContext.newPage()
  const admin = await adminContext.newPage()
  await therapist.setViewportSize({ width: 390, height: 700 })
  await admin.setViewportSize({ width: 390, height: 700 })
  await therapist.goto('/#/patients')
  await therapist.getByRole('button', { name: 'Add Patient' }).click()
  const patientModal = therapist.getByRole('dialog', { name: 'Add New Patient' })
  await expect(patientModal).toBeVisible()
  const patientLayout = await patientModal.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const footer = el.querySelector('.modal-footer')!.getBoundingClientRect()
    return { left: rect.left, right: rect.right, footerBottom: footer.bottom }
  })
  expect(patientLayout.left).toBeGreaterThanOrEqual(15)
  expect(patientLayout.right).toBeLessThanOrEqual(375)
  expect(patientLayout.footerBottom).toBeLessThanOrEqual(684)
  expect(await patientModal.locator('form.overflow-y-auto').evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)

  await admin.goto('/#/admin')
  await admin.getByRole('button', { name: 'Invite therapist' }).click()
  const invite = admin.getByRole('dialog', { name: 'Invite therapist' })
  await expect(invite).toBeVisible()
  const inviteLayout = await invite.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const footer = el.querySelector('.app-modal__footer')!.getBoundingClientRect()
    return { left: rect.left, right: rect.right, footerBottom: footer.bottom }
  })
  expect(inviteLayout.left).toBeGreaterThanOrEqual(15)
  expect(inviteLayout.right).toBeLessThanOrEqual(375)
  expect(inviteLayout.footerBottom).toBeLessThanOrEqual(684)
  expect(await invite.locator('.app-modal__body').evaluate((el) => el.scrollHeight >= el.clientHeight)).toBe(true)
  await therapistContext.close()
  await adminContext.close()
})
