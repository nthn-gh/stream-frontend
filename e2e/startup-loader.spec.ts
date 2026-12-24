import { expect, test, type Page } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

// Hold a real request until the test has inspected the intermediate state.
async function hold(page: Page, pattern: string) {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const requested = page.waitForRequest(pattern)
  await page.route(pattern, async (route) => {
    await gate
    await route.fallback()
  })
  return { requested, release }
}

async function ready(page: Page) {
  await expect(page.locator('stream-startup')).toHaveCount(0)
  await expect(page.locator('#app')).toHaveJSProperty('inert', false)
  await expect(page.locator('#app')).not.toHaveAttribute('aria-busy')
  await expect(page.locator('html')).not.toHaveClass(/stream-starting/)
}

test.describe('STREAM startup', () => {
  test('fast startup and refresh each dismiss once without waiting for the intro', async ({
    browser,
  }) => {
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    await page.addInitScript(() => {
      const exits: number[] = []
      Object.assign(window, { exits })
      new MutationObserver((records) => {
        for (const { target } of records) {
          if (target instanceof HTMLElement && target.matches('stream-startup.is-exiting')) {
            exits.push(performance.now())
          }
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] })
    })
    await page.goto('/#/login')
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await expect(page.locator('#app[data-v-app]')).toBeAttached()
      await expect(page.locator('stream-startup')).toHaveCount(0, { timeout: 2000 })
      await ready(page)
      await page.getByRole('button', { name: 'Show password' }).click()
      await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible()
      expect(await page.evaluate(() => Reflect.get(window, 'exits'))).toHaveLength(1)
    }
    await context.close()
  })

  for (const [width, height] of [
    [390, 844],
    [834, 1112],
    [1440, 900],
  ] as const) {
    test(`public frost covers ${width}px and centers the original logo`, async ({ browser }) => {
      const context = await createBackend().newContext(browser, null)
      const page = await context.newPage()
      await page.setViewportSize({ width, height })
      const reduced = width === 834
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
      const login = await hold(page, '**/LoginView*')
      await page.goto('/#/login', { waitUntil: 'domcontentloaded' })
      await login.requested
      const overlay = page.locator('stream-startup')
      await expect(overlay).toHaveAttribute('role', 'status')
      await expect(overlay).toHaveCSS('backdrop-filter', /blur\(24px\)/)
      await expect(overlay).toHaveCSS('transition-duration', reduced ? '0s' : '0.35s')
      expect(await overlay.boundingBox()).toEqual({ x: 0, y: 0, width, height })
      const logo = overlay.locator('img')
      await expect(logo).toHaveJSProperty('naturalWidth', 180)
      const animated = await logo.evaluate((img: HTMLImageElement) =>
        /stSign|stream-loader\.svg/.test(img.currentSrc),
      )
      expect(animated).toBe(!reduced)
      const size = Math.min(210, Math.max(140, width * 0.16))
      expect(await logo.boundingBox()).toEqual({
        x: (width - size) / 2,
        y: (height - size) / 2,
        width: size,
        height: size,
      })
      login.release()
      await ready(page)
      await context.close()
    })
  }

  for (const [id, path, endpoint] of [
    [IDS.vera, 'patients', 'patients'],
    [IDS.admin, 'dashboard', 'rpc/admin_overview'],
  ] as const) {
    test(`protects ${path} through session restoration and pending ${endpoint}`, async ({
      browser,
    }) => {
      const context = await createBackend().newContext(browser, id)
      const page = await context.newPage()
      const auth = await hold(page, '**/rest/v1/users*')
      const data = await hold(page, '**/rest/v1/' + endpoint + '*')
      await page.goto('/#/' + path, { waitUntil: 'domcontentloaded' })
      await auth.requested
      const overlay = page.locator('stream-startup')
      await expect(overlay).toHaveCSS('background-color', 'rgb(245, 250, 253)')
      const image = await overlay.locator('img').elementHandle()
      auth.release()
      await data.requested
      await expect(overlay).toHaveCSS('opacity', '1')
      await expect(overlay).not.toHaveClass(/is-public|is-exiting/)
      await expect(page.locator('#app')).toHaveJSProperty('inert', true)
      await expect(page.locator('html')).toHaveCSS('overflow', 'hidden')
      expect(
        await image!.evaluate((img) => img === document.querySelector('stream-startup img')),
      ).toBe(true)
      data.release()
      await ready(page)
      await expect(page).toHaveURL(id === IDS.admin ? /#\/admin/ : /#\/patients/)
      await page.getByRole('link', { name: 'Settings' }).first().click()
      await expect(page).toHaveURL(/#\/settings/)
      await ready(page)
      await context.close()
    })
  }

  test('expired refresh token returns to sign-in', async ({ browser }) => {
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    await page.addInitScript(() => {
      localStorage.setItem(
        'sb-bxunyqjcjpfarjcywmlx-auth-token',
        JSON.stringify({
          access_token: 'expired',
          refresh_token: 'invalid',
          expires_at: 1,
          token_type: 'bearer',
        }),
      )
    })
    await page.route('**/auth/v1/token*', (route) =>
      route.fulfill({
        status: 400,
        headers: { 'access-control-allow-origin': '*' },
        json: { error: 'invalid_grant', message: 'Expired refresh token' },
      }),
    )
    const attempted = page.waitForRequest('**/auth/v1/token*')
    await page.goto('/#/patients')
    await attempted
    await expect(page).toHaveURL(/#\/login/)
    await ready(page)
    await expect(page.getByLabel('Email address')).toBeEditable()
    await context.close()
  })

  for (const resource of ['users', 'patients']) {
    test(`failed ${resource} request releases the interface`, async ({ browser }) => {
      const backend = createBackend()
      backend.state.failNext = { match: '/rest/v1/' + resource }
      const context = await backend.newContext(browser, IDS.vera)
      const page = await context.newPage()
      await page.goto('/#/patients')
      await ready(page)
      expect(backend.state.failNext).toBeNull()
      if (resource === 'patients')
        await expect(page.getByText(/Unable to load patients/)).toBeVisible()
      else await expect(page.getByLabel('Email address')).toBeEditable()
      await context.close()
    })
  }

  test('a stalled request times out safely and cannot replace the retry screen', async ({
    browser,
  }) => {
    const context = await createBackend().newContext(browser, IDS.vera)
    const page = await context.newPage()
    await page.clock.install()
    const data = await hold(page, '**/rest/v1/patients*')
    await page.goto('/#/patients')
    await data.requested
    await page.clock.fastForward(31_000)
    const retry = page.getByRole('button', { name: 'Retry' })
    await ready(page)
    await expect(retry).toBeEnabled()
    const response = page.waitForResponse('**/rest/v1/patients*')
    data.release()
    await response
    await expect(retry).toBeEnabled()
    await expect(page.locator('#app .directory')).toHaveCount(0)
    await context.close()
  })

  test('failed route chunk offers a working retry', async ({ browser }) => {
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    await page.route('**/LoginView*', (route) => route.abort())
    await page.goto('/#/login')
    await ready(page)
    await page.unroute('**/LoginView*')
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByLabel('Email address')).toBeEditable()
    await ready(page)
    await context.close()
  })
})
