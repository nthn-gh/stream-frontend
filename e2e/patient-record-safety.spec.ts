import { expect, test, type Browser } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

async function setup(browser: Browser) {
  const backend = createBackend()
  const first = backend.patients[0]!
  first.therapist_id = IDS.veraProfile
  const second = backend.patients[1]!
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  const saved: { patient_id: string; note: string }[] = []
  await page.route('**/rest/v1/session_notes*', async (route) => {
    const req = route.request()
    if (req.method() !== 'POST') return route.fallback()
    const row = req.postDataJSON()
    saved.push(row)
    await route.fulfill({
      status: 201,
      json: { ...row, id: String(saved.length), created_at: new Date().toISOString() },
    })
  })
  const add = page.getByRole('button', { name: 'Add Clinical Note' })
  const editor = page.getByLabel('Clinical note', { exact: true })
  const save = page.getByRole('button', { name: 'Save Note' })
  await page.goto('/#/patients/' + first.id)
  await expect(add).toBeVisible()
  return { backend, context, page, first, second, saved, add, editor, save }
}

test('changing records discards the old draft and one submission adds exactly one note to the new record', async ({
  browser,
}) => {
  const { context, page, second, saved, add, editor, save } = await setup(browser)
  try {
    await add.click()
    await editor.fill('First patient draft')
    await page.goto('/#/patients/' + second.id)
    await expect(page.locator('h1')).toHaveText(second.name)
    await expect(editor).toHaveCount(0)
    await add.click()
    await expect(editor).toHaveValue('')
    await editor.fill('Second patient note')
    await save.evaluate((el) => {
      ;(el as HTMLButtonElement).click()
      ;(el as HTMLButtonElement).click()
    })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.note-body')).toHaveText(['Second patient note'])
    expect(saved).toEqual([
      expect.objectContaining({ patient_id: second.id, note: 'Second patient note' }),
    ])
    await add.click()
    await expect(editor).toHaveValue('')
  } finally {
    await context.close()
  }
})

test('late patient reads and unavailable records never expose the previous chart or note actions', async ({
  browser,
}) => {
  const { context, page, backend, first, second, add } = await setup(browser)
  try {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/rest/v1/patients?*', async (route) => {
      if (route.request().url().includes(second.id)) await gate
      await route.fallback()
    })
    const pending = page.waitForRequest(
      (req) => req.url().includes('rest/v1/patients?') && req.url().includes(second.id),
    )
    await page.goto('/#/patients/' + second.id)
    await pending
    await expect(add).toHaveCount(0)
    await expect(page.locator('h1')).not.toHaveText(first.name)
    await page.goto('/#/patients/' + first.id)
    await expect(page.locator('h1')).toHaveText(first.name)
    const response = page.waitForResponse(
      (res) => res.url().includes('rest/v1/patients?') && res.url().includes(second.id),
    )
    release()
    await response
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toHaveText(first.name)
    await page.goto('/#/patients/' + backend.patients[4]!.id)
    await expect(page.getByText('Unable to load this patient')).toBeVisible()
    await expect(page.locator('h1')).toHaveText('Patient Profile')
    await expect(add).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Assign exercise' })).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('a rejected clinical note remains editable until it is saved or dismissed', async ({
  browser,
}) => {
  const { page, context, add, save, editor, saved } = await setup(browser)
  try {
    await page.route('**/rest/v1/session_notes*', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      await route.fulfill({ status: 403, json: { message: 'Save declined' } })
    })
    await add.click()
    await editor.fill('Retain text on failure')
    await save.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Save declined')
    await expect(editor).toHaveValue('Retain text on failure')
    await expect(editor).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await add.click()
    await expect(editor).toHaveValue('')
    expect(saved).toHaveLength(0)
  } finally {
    await context.close()
  }
})
