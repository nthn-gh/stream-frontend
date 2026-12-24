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
  await expect(page.locator('stream-startup')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#app')).toHaveJSProperty('inert', false)
  await expect(page.locator('#app')).not.toHaveAttribute('aria-busy')
  await expect(page.locator('html')).not.toHaveClass(/stream-starting/)
}

test.describe('STREAM startup', () => {
  test('sign-in follows the last ECG point once per document, including a refresh', async ({
    browser,
  }) => {
    test.setTimeout(45_000)
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    await page.addInitScript(() => {
      const steps: string[] = []
      Object.assign(window, { steps })
      document.addEventListener('animationend', (event) => {
        if (event.animationName === 'stCap') steps.push('formed')
      })
      document.addEventListener('transitionstart', (event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.matches('stream-startup') &&
          event.propertyName === 'opacity'
        )
          steps.push('fade')
      })
      const mounted = new MutationObserver(() => {
        if (document.querySelector('.login-form')) {
          steps.push('login')
          mounted.disconnect()
        }
      })
      mounted.observe(document, { subtree: true, childList: true })
    })
    await page.goto('/')
    for (const reload of [false, true]) {
      if (reload) await page.reload()
      await expect(page.locator('stream-startup .st-end')).toBeAttached()
      await expect(page.locator('.login-form')).toHaveCount(0)
      await ready(page)
      await page.getByRole('button', { name: 'Show password' }).click()
      await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible()
      expect(await page.evaluate(() => Reflect.get(window, 'steps'))).toEqual([
        'formed',
        'login',
        'fade',
      ])
    }
    await context.close()
  })

  test('a late route can reveal sign-in as soon as it resolves', async ({ browser }) => {
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    const login = await hold(page, '**/LoginView*')
    await page.goto('/#/login', { waitUntil: 'domcontentloaded' })
    await login.requested
    const end = page.locator('stream-startup .st-end')
    const timing = await page.locator('stream-startup').evaluate((overlay) => {
      const animations = overlay
        .getAnimations({ subtree: true })
        .filter((a) => a instanceof CSSAnimation)
      const intro = animations.filter((a) => a.effect?.getTiming().iterations === 1)
      const loops = animations.filter((a) => a.effect?.getTiming().iterations === Infinity)
      return {
        lastFrame: Math.max(...intro.map((a) => Number(a.effect!.getComputedTiming().endTime))),
        endpoint: intro.find((a) => a.animationName === 'stCap')?.effect?.getComputedTiming()
          .endTime,
        pulses: loops.map((a) => [a.effect!.getTiming().delay, a.effect!.getTiming().duration]),
        fade: getComputedStyle(overlay).transitionDuration,
      }
    })
    expect(timing.lastFrame).toBeCloseTo(4650)
    expect(timing.endpoint).toBeCloseTo(4650)
    expect(timing.pulses).toEqual([
      [4650, 1560],
      [4650, 1560],
    ])
    expect(timing.fade).toBe('0.35s')
    await end.evaluate((node) => node.getAnimations()[0]!.finished.then(() => true))
    await expect(page.locator('stream-startup')).not.toHaveClass(/is-exiting/)
    await expect(page.locator('#app')).toHaveJSProperty('inert', true)
    login.release()
    await expect(page.locator('stream-startup')).toHaveCount(0, { timeout: 4_000 })
    await ready(page)
    await context.close()
  })

  test('switching to reduced motion during formation releases sign-in', async ({ browser }) => {
    const context = await createBackend().newContext(browser, null)
    const page = await context.newPage()
    await page.goto('/#/login')
    await expect(page.locator('stream-startup .st-end')).toBeAttached()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.getByLabel('Email address')).toBeEditable({ timeout: 4_000 })
    await ready(page)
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
      const logo = overlay.locator(reduced ? 'img' : 'svg')
      if (reduced) {
        await expect(logo).toHaveJSProperty('naturalWidth', 180)
        await expect(overlay.locator('svg')).toHaveCount(0)
      } else {
        await expect(overlay.locator('.st-end')).toBeAttached()
        await expect(overlay.locator('img')).toBeHidden()
      }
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
      const image = await overlay.locator('svg').elementHandle()
      auth.release()
      await data.requested
      await expect(overlay).toHaveCSS('opacity', '1')
      await expect(overlay).not.toHaveClass(/is-public|is-exiting/)
      await expect(page.locator('#app')).toHaveJSProperty('inert', true)
      await expect(page.locator('html')).toHaveCSS('overflow', 'hidden')
      expect(
        await image!.evaluate((img) => img === document.querySelector('stream-startup svg')),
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
    await ready(page)
    await expect(page.getByLabel('Email address')).toBeEditable()
    await context.close()
  })
})
