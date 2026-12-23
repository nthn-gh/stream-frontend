import { expect, test, type Browser } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

async function inbox(browser: Browser, dark = false) {
  const backend = createBackend()
  const patients = backend.patients
  for (const patient of patients) {
    patient.has_account = true
    patient.therapist_id = IDS.veraProfile
  }
  const context = await backend.newContext(browser, IDS.vera)
  if (dark) await context.addInitScript(() => localStorage.setItem('stream-theme', 'dark'))
  const page = await context.newPage()
  const user = backend.patientUserId(patients[0]!)!
  const today = new Date()
  today.setHours(8, 30, 0, 0)
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const rows = [
    { id: 'first', content: 'How was your session?', sender_id: IDS.vera, receiver_id: user, created_at: yesterday.toISOString(), read_at: null },
    { id: 'second', content: 'Finished all three sets.', sender_id: user, receiver_id: IDS.vera, created_at: today.toISOString(), read_at: null },
  ]
  await page.route('**/rest/v1/messages*', (route) => {
    if (route.request().method() === 'PATCH') return route.fulfill({ status: 204 })
    return route.fulfill({ json: rows })
  })
  const list = page.locator('.messages-list')
  const field = page.getByRole('textbox', { name: 'Message', exact: true })
  return { page, patients, user, list, field, rows }
}

test('search and unread filter open the selected patient and mark only incoming messages read', async ({ browser }) => {
  const { page, list, patients } = await inbox(browser)
  await page.goto('/#/messages')
  const unread = list.getByRole('button', { name: 'Unread 1' })
  await unread.click()
  await expect(list.locator('.conversation-row')).toHaveCount(1)
  const search = list.getByRole('searchbox')
  await search.fill('patient 2')
  await expect(list.getByText('No matching patients.')).toBeVisible()
  await search.clear()
  const read = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/messages?'))
  await list.getByText('Test Patient 1').click()
  expect(new URL((await read).url()).searchParams.get('id')).toBe('in.(second)')
  await expect(list.getByText('No unread conversations.')).toBeVisible()
  const thread = page.getByRole('log')
  await expect(thread.getByText('Today')).toBeVisible()
  await expect(thread.getByText('Yesterday')).toBeVisible()
  await expect(thread.locator('time')).toHaveCount(2)
  await list.getByRole('button', { name: 'Show all conversations' }).click()
  await expect(list.locator('.conversation-row')).toHaveCount(6)
  await page.getByRole('link', { name: 'View patient' }).click()
  await expect(page).toHaveURL(new RegExp('/patients/' + patients[0]!.id + '$'))
})

test('multiline replies stay with their recipient and failed sends restore the text', async ({ browser }) => {
  const { page, user, field, list } = await inbox(browser)
  const attempts: Array<{ sender_id: string; receiver_id: string; content: string }> = []
  await page.route('**/rest/v1/messages*', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = route.request().postDataJSON()
    attempts.push(body)
    if (attempts.length === 1) return route.fulfill({ status: 400, json: { code: '400', message: 'Send failed' } })
    return route.fulfill({ json: { ...body, id: 'reply', created_at: new Date().toISOString(), read_at: null } })
  })
  await page.goto('/#/messages')
  await list.getByText('Test Patient 1').click()
  await field.fill('Thanks!')
  await field.press('Shift+Enter')
  await field.pressSequentially('See you Friday.')
  const text = 'Thanks!\nSee you Friday.'
  await expect(field).toHaveValue(text)
  expect(attempts).toHaveLength(0)
  await field.press('Enter')
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Send failed')
  await expect(field).toHaveValue(text)
  await list.getByText('Test Patient 2').click()
  await expect(field).toHaveValue('')
  await list.getByText('Test Patient 1').click()
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('log').getByText(text, { exact: true })).toBeVisible()
  await expect(field).toHaveValue('')
  expect(attempts).toHaveLength(2)
  for (const sent of attempts) expect(sent).toEqual({ sender_id: IDS.vera, receiver_id: user, content: text })
})

test('long conversations scroll inside the panels and keep the composer in view', async ({ browser }) => {
  const { page, patients, rows, field, list } = await inbox(browser, true)
  patients[0]!.name = 'Maria Isabel de la Cruz Santos'
  for (let i = 0; i < 18; i++) {
    rows.push({ ...rows[1]!, id: 'long-' + i, content: 'LongEntry'.repeat(30) })
  }
  await page.setViewportSize({ width: 320, height: 620 })
  await page.goto('/#/messages')
  await expect(list.getByText(patients[0]!.name)).toBeVisible()
  const fitsScreen = () => page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1,
  )
  await expect.poll(fitsScreen).toBe(true)
  await list.getByText(patients[0]!.name).click()
  await expect(list).toBeHidden()
  await expect(page.getByRole('button', { name: 'Back to conversations' })).toBeFocused()
  await field.fill('A longer reply.\n'.repeat(8))
  const log = page.getByRole('log')
  for (const [width, height] of [[320, 620], [844, 390], [1024, 768], [1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    await expect.poll(fitsScreen).toBe(true)
    await expect(field).toBeInViewport({ ratio: 1 })
    await expect.poll(() => log.evaluate((el) =>
      el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight &&
      el.scrollHeight - el.clientHeight - el.scrollTop <= 1,
    )).toBe(true)
  }
  await log.evaluate((el) => { el.scrollTop = 0 })
  await page.getByRole('button', { name: 'Latest messages' }).click()
  await expect.poll(() => log.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1)
})
