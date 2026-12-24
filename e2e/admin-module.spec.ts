// Automates the manual test script in docs/admin-module-audit-2026-11-12.md (steps 1 to 25) against the
// dev server with a mocked backend (see mockBackend.ts). It checks what the PORTAL does: routing, what
// each role sees, which functions are called with which arguments, dialogs, toasts and focus.
// It cannot check the real database's RLS or the real Edge Function; that needs the manual run.
import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { createBackend, IDS, INVITE_PASSWORD, type Backend } from './mockBackend'

const NEW_EMAIL = 'new.therapist@test.invalid'
const NEW_NAME = 'Nina Newhire'

test.describe.serial('administration module: manual test script', () => {
  let backend: Backend
  let adminCtx: BrowserContext
  let veraCtx: BrowserContext
  let newCtx: BrowserContext
  let admin: Page
  let vera: Page
  let nina: Page
  let newUserId = ''
  let newProfileId = ''

  const dialog = (p: Page) => p.getByRole('dialog')
  const toast = (p: Page) => p.locator('.app-toast').last()
  const row = (p: Page, name: string) => p.getByRole('row').filter({ hasText: name })
  const tab = (p: Page, name: string) => p.getByRole('tab', { name })
  const nav = (p: Page) => p.locator('.sidebar-nav .nav-item')

  test.beforeAll(async ({ browser }) => {
    backend = createBackend()
    adminCtx = await backend.newContext(browser, IDS.admin)
    veraCtx = await backend.newContext(browser, IDS.vera)
    admin = await adminCtx.newPage()
    vera = await veraCtx.newPage()
  })
  test.afterAll(async () => {
    await Promise.all([adminCtx?.close(), veraCtx?.close(), newCtx?.close()])
  })

  // ------------------------------------------------------------------ A. Access
  test('1. admin lands on /admin with only Administration and Settings', async () => {
    await admin.goto('/')
    await expect(admin).toHaveURL(/#\/admin$/)
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Administration')
    await expect(nav(admin)).toHaveText(['Administration', 'Settings'])
    await expect(tab(admin, 'Overview')).toHaveAttribute('aria-selected', 'true')
  })

  test('2. admin is redirected from therapist pages', async () => {
    await admin.goto('/#/dashboard')
    await expect(admin).toHaveURL(/#\/admin$/)
    await admin.goto('/#/patients')
    await expect(admin).toHaveURL(/#\/admin$/)
  })

  test('3. therapist lands on /dashboard and cannot open /admin', async () => {
    await vera.goto('/')
    await expect(vera).toHaveURL(/#\/dashboard$/)
    await vera.goto('/#/admin')
    await expect(vera).toHaveURL(/#\/dashboard$/)
  })

  test('4. /register goes to sign-in, with no sign-up link', async ({ browser }) => {
    const ctx = await backend.newContext(browser, null)
    const page = await ctx.newPage()
    await page.goto('/#/register')
    await expect(page).toHaveURL(/#\/login$/)
    await expect(page.getByRole('link', { name: /sign up/i })).toHaveCount(0)
    await expect(page.getByText('Accounts are created by an administrator')).toBeVisible({ timeout: 15_000 })
    await ctx.close()
  })

  // ------------------------------------------------------------------ B. Overview
  test('5. overview tiles show the function results; "Stuck", never "failed"', async () => {
    await admin.goto('/#/admin')
    const tile = (label: string) => admin.locator('.stat-card').filter({ hasText: label })
    await expect(tile('Total patients')).toContainText('6')
    await expect(tile('Unassigned')).toContainText('5')
    await expect(tile('Stuck sessions')).toContainText('2')
    await expect(tile('Deactivated')).toContainText('1')
    await expect(admin.locator('.stat-card').filter({ hasText: /failed|active sessions/i })).toHaveCount(0)
  })

  // ------------------------------------------------------------------ C. Invite
  test('6. empty invite form shows inline errors and focuses the first', async () => {
    await admin.getByRole('button', { name: 'Invite therapist' }).click()
    await dialog(admin).getByRole('button', { name: 'Create account' }).click()
    await expect(dialog(admin).getByText('Enter the therapist’s full name.')).toBeVisible()
    await expect(dialog(admin).getByText('Enter the therapist’s email address.')).toBeVisible()
    await expect(dialog(admin).getByLabel(/Full name/)).toBeFocused()
  })

  test('7. invite shows the password once, and nothing keeps it', async () => {
    const d = dialog(admin)
    await d.getByLabel(/Full name/).fill(NEW_NAME)
    await d.getByLabel(/^Email/).fill(NEW_EMAIL)
    await d.getByLabel('Clinic').fill('Test Clinic')
    await d.getByLabel('Licence number').fill('TEST-9')
    await d.getByRole('button', { name: 'Create account' }).click()

    await expect(d.getByRole('heading', { name: 'Therapist account created' })).toBeVisible()
    await expect(d.getByLabel('Temporary password')).toHaveValue(INVITE_PASSWORD)
    await expect(d.getByText('This password will not be shown again.')).toBeVisible()
    const invite = backend.calls.find((c) => c.path.includes('invite-therapist'))!.body as Record<string, unknown>
    expect(invite).toMatchObject({ email: NEW_EMAIL, name: NEW_NAME, clinic_name: 'Test Clinic', license_number: 'TEST-9', verify_now: false })

    await admin.keyboard.press('Escape')
    await expect(d).toBeVisible() // Esc cannot dismiss the one-time password
    await d.getByRole('button', { name: 'Copy' }).click()
    await expect(d.getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await admin.evaluate(() => navigator.clipboard.readText())).toBe(INVITE_PASSWORD)

    await d.getByRole('button', { name: 'I have saved the password' }).click()
    await expect(d).toBeHidden()
    expect(await admin.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(INVITE_PASSWORD)
    expect(admin.url()).not.toContain(INVITE_PASSWORD)
    expect(await admin.content()).not.toContain(INVITE_PASSWORD)

    await tab(admin, 'Therapists').click()
    const r = row(admin, NEW_NAME)
    await expect(r).toContainText('Pending')
    await expect(r).toContainText('Active')
    const created = backend.users.find((u) => u.email === NEW_EMAIL)!
    newUserId = created.id
    newProfileId = created.therapist_profile_id!
  })

  test('8. inviting the same email again shows the exists error', async () => {
    await admin.getByRole('button', { name: 'Invite therapist' }).click()
    const d = dialog(admin)
    await d.getByLabel(/Full name/).fill('Someone Else')
    await d.getByLabel(/^Email/).fill(NEW_EMAIL)
    await d.getByRole('button', { name: 'Create account' }).click()
    await expect(d.getByText('An account with this email address already exists.')).toBeVisible()
    await d.getByRole('button', { name: 'Cancel' }).click()
    await expect(d).toBeHidden()
  })

  test('9. the new therapist sees "awaiting verification" and no patient pages', async ({ browser }) => {
    newCtx = await backend.newContext(browser, newUserId)
    nina = await newCtx.newPage()
    await nina.goto('/')
    await expect(nina).toHaveURL(/#\/account-status$/)
    await expect(nina.getByRole('heading', { level: 1 })).toHaveText('Account status')
    await expect(nina.getByText('Your account is awaiting verification by an administrator.')).toBeVisible()
    await expect(nav(nina)).toHaveText(['Account status', 'Settings'])
    await nina.goto('/#/patients')
    await expect(nina).toHaveURL(/#\/account-status$/)

    await nina.goto('/#/settings')
    await nina.getByRole('button', { name: 'Security' }).click()
    await nina.getByText('Current Password').locator('xpath=following-sibling::input').fill(INVITE_PASSWORD)
    await nina.getByText('New Password', { exact: true }).locator('xpath=following-sibling::input').fill('x-new-not-real-1')
    await nina.getByText('Confirm New Password').locator('xpath=following-sibling::input').fill('x-new-not-real-1')
    await nina.getByRole('button', { name: 'Update Password' }).click()
    await expect(nina.getByText('Password updated successfully!')).toBeVisible()
  })

  // ------------------------------------------------------------------ D. Verify
  test('10. admin verifies the new therapist', async () => {
    await admin.goto('/#/admin?tab=therapists')
    await admin.getByRole('button', { name: `Verify ${NEW_NAME}` }).click()
    await expect(toast(admin)).toContainText(`${NEW_NAME} is verified`)
    await expect(row(admin, NEW_NAME)).toContainText('Verified')
    expect(backend.calls.filter((c) => c.path.includes('admin_set_therapist_verification')).at(-1)!.body).toEqual({ p_therapist_id: newProfileId, p_status: 'verified' })
  })

  test('11. "Check again" gives the therapist the full menu', async () => {
    await nina.goto('/#/account-status')
    await nina.getByRole('button', { name: 'Check again' }).click()
    await expect(nina).toHaveURL(/#\/dashboard$/)
    await expect(nav(nina)).toContainText(['Dashboard', 'Patients', 'Assign Exercise', 'Alerts', 'Messages', 'Reports', 'Settings'])
  })

  // ------------------------------------------------------------------ E. Assign
  const select = (p: Page, patient: string) => p.getByLabel(`Therapist for ${patient}`)

  test('12. assigning is confirmed in a dialog naming patient and therapist', async () => {
    await admin.goto('/#/admin?tab=patients')
    await admin.getByLabel('Unassigned only').check()
    await select(admin, 'Test Patient 1').selectOption({ label: NEW_NAME })
    await expect(dialog(admin)).toContainText(`Assign Test Patient 1 to ${NEW_NAME}?`)
    await dialog(admin).getByRole('button', { name: 'Cancel' }).click()
    await expect(select(admin, 'Test Patient 1')).toHaveValue('')
    expect(backend.calls.some((c) => c.path.includes('admin_assign_patient'))).toBe(false)

    await select(admin, 'Test Patient 1').selectOption({ label: NEW_NAME })
    await dialog(admin).getByRole('button', { name: 'Assign' }).click()
    await expect(toast(admin)).toContainText(`Test Patient 1 is now assigned to ${NEW_NAME}.`)
    expect(backend.calls.filter((c) => c.path.includes('admin_assign_patient')).at(-1)!.body).toEqual({ p_patient_id: backend.patients[0]!.id, p_therapist_id: newProfileId })
    await admin.getByLabel('Unassigned only').uncheck()
  })

  test('13. the new therapist now lists that patient', async () => {
    await nina.goto('/#/patients')
    await nina.reload()
    await expect(nina.getByText('Test Patient 1', { exact: true })).toBeVisible()
  })

  test('14. reassigning names the patient and both therapists', async () => {
    await select(admin, 'Test Patient 1').selectOption({ label: 'Vera Verified' })
    await expect(dialog(admin)).toContainText(`Move Test Patient 1 from ${NEW_NAME} to Vera Verified?`)
    await dialog(admin).getByRole('button', { name: 'Reassign' }).click()
    await expect(toast(admin)).toContainText('Test Patient 1 is now assigned to Vera Verified.')
  })

  test('15. access follows the assignment', async () => {
    await nina.reload()
    await expect(nina.getByText('Test Patient 1', { exact: true })).toHaveCount(0)
    await vera.goto('/#/patients')
    await vera.reload()
    await expect(vera.getByText('Test Patient 1', { exact: true })).toBeVisible()
    await select(admin, 'Test Patient 1').selectOption({ label: NEW_NAME })
    await dialog(admin).getByRole('button', { name: 'Reassign' }).click()
    await expect(toast(admin)).toContainText(`assigned to ${NEW_NAME}`)
  })

  // ------------------------------------------------------------------ F. Deactivate / reactivate
  test('16. deactivating asks for a reason and says how many patients are assigned', async () => {
    await tab(admin, 'Therapists').click()
    await admin.getByRole('button', { name: `Deactivate ${NEW_NAME}` }).click()
    await expect(dialog(admin)).toContainText('1 patient is assigned')
    await dialog(admin).getByLabel('Reason (optional)').fill('Left the clinic')
    await dialog(admin).getByRole('button', { name: 'Deactivate' }).click()
    await expect(row(admin, NEW_NAME)).toContainText('Deactivated')
    // The row updates optimistically, so wait for the request itself.
    await expect.poll(() => backend.calls.filter((c) => c.path.includes('admin_set_therapist_active')).at(-1)?.body).toEqual({ p_therapist_id: newProfileId, p_active: false, p_reason: 'Left the clinic' })
  })

  test('17. a deactivated therapist sees the status page and no patients', async () => {
    await nina.goto('/#/dashboard')
    await nina.reload()
    await expect(nina).toHaveURL(/#\/account-status$/)
    await expect(nina.getByText('Your account has been deactivated.')).toBeVisible()
    await expect(nina.getByText('Test Patient 1')).toHaveCount(0)
  })

  test('18. a deactivated therapist is shown on the patient but cannot be chosen again', async () => {
    await tab(admin, 'Patients').click()
    const current = select(admin, 'Test Patient 1').locator('option', { hasText: `${NEW_NAME} (not verified and active)` })
    await expect(current).toBeDisabled()
    await expect(select(admin, 'Test Patient 2').locator('option', { hasText: NEW_NAME })).toHaveCount(0)
  })

  test('19. reactivating restores access', async () => {
    await tab(admin, 'Therapists').click()
    await admin.getByRole('button', { name: `Reactivate ${NEW_NAME}` }).click()
    await expect(toast(admin)).toContainText('is reactivated')
    await nina.getByRole('button', { name: 'Check again' }).click()
    await expect(nina).toHaveURL(/#\/dashboard$/)
    await expect(nina.getByText('Test Patient 1', { exact: true })).toBeVisible()
  })

  test('20. rejecting removes access; verifying again restores it', async () => {
    await admin.getByRole('button', { name: `Reject ${NEW_NAME}` }).click()
    await dialog(admin).getByLabel('Note (optional)').fill('Licence did not match')
    await dialog(admin).getByRole('button', { name: 'Reject' }).click()
    await expect(row(admin, NEW_NAME)).toContainText('Rejected')
    await nina.reload()
    await expect(nina.getByText('Your account was not verified.')).toBeVisible()
    await admin.getByRole('button', { name: `Verify ${NEW_NAME}` }).click()
    await expect(row(admin, NEW_NAME)).toContainText('Verified')
    await nina.getByRole('button', { name: 'Check again' }).click()
    await expect(nina).toHaveURL(/#\/dashboard$/)
  })

  // ------------------------------------------------------------------ G. Audit log
  test('21. the audit log lists every action, newest first, and filters', async () => {
    await tab(admin, 'Audit log').click()
    const table = admin.getByRole('table', { name: /audit log/i })
    await expect(table.getByRole('row').nth(1)).toContainText('Verification changed')
    await expect(table).toContainText('Therapist invited')
    await expect(table).toContainText('Left the clinic')
    await expect(table).toContainText('Licence did not match')
    await expect(table).toContainText(`Moved from Vera Verified to ${NEW_NAME}.`)
    await expect(table).toContainText(NEW_NAME)
    await expect(table).toContainText('admin@test.invalid')
    await admin.getByLabel('Action').selectOption('patient.assign')
    await expect(table.getByRole('row')).toHaveCount(4) // header + 3 assignment entries
    await expect(table).not.toContainText('Therapist invited')
  })

  // ------------------------------------------------------------------ H. Portal fixes
  test('22. settings: licence and email are read-only; saving sends only allowed columns', async () => {
    await vera.goto('/#/settings')
    await expect(vera.getByLabel('License Number')).toHaveValue('TEST-0001')
    await expect(vera.getByLabel('License Number')).toHaveAttribute('readonly', '')
    await expect(vera.getByLabel('Email')).toHaveAttribute('readonly', '')
    await expect(vera.locator('body')).not.toContainText('PT-12345')
    await vera.getByText('Full Name', { exact: true }).locator('xpath=following-sibling::input').fill('Vera V. Verified')
    await vera.getByRole('button', { name: 'Save Changes' }).click()
    await expect(vera.getByText('Profile updated successfully!')).toBeVisible()
    const patch = backend.calls.filter((c) => c.method === 'PATCH' && c.path.includes('therapist_profiles')).at(-1)!.body as Record<string, unknown>
    expect(Object.keys(patch).sort()).toEqual(['name', 'updated_at'])
  })

  test('23. add patient sends no stats columns and the caller’s own therapist id', async () => {
    await vera.goto('/#/patients')
    await vera.getByRole('button', { name: /Add Patient/ }).first().click()
    const d = vera.getByRole('dialog')
    await d.getByLabel(/Full Name/i).fill('Test Patient Added')
    await d.getByLabel(/Email/i).fill('added@test.invalid')
    await d.getByLabel(/Condition/i).fill('Test condition')
    await d.getByRole('combobox', { name: 'Stroke type' }).selectOption('ischemic')
    await d.getByRole('button', { name: /^(Add Patient|Create|Add)/ }).last().click()
    await expect(d).toContainText(/code|invite/i)
    const post = backend.calls.filter((c) => c.method === 'POST' && c.path.includes('/rest/v1/patients')).at(-1)!.body as Record<string, unknown>
    expect(post.therapist_id).toBe(IDS.veraProfile)
    expect(post).toMatchObject({ stroke_type_code: 'ischemic', stroke_type_other: null })
    expect(post).not.toHaveProperty('stroke_type')
    for (const column of ['adherence_rate', 'total_sessions', 'avg_accuracy', 'current_streak']) expect(post).not.toHaveProperty(column)
  })

  async function assignTestPlan(name: string) {
    await expect(nina).toHaveURL(/#\/assign-exercise$/)
    await nina.getByRole('button').filter({ has: nina.getByText('Test Patient 1', { exact: true }) }).click()
    await expect(nina.getByText('with a linked patient app account.', { exact: true })).toBeVisible()
    await nina.getByRole('button', { name: 'Continue to Exercises', exact: true }).click()
    await nina.locator('.exercise-card').filter({ hasText: 'Elbow Extension' }).getByRole('checkbox').check()
    await nina.getByRole('button', { name: 'Continue to Plan Details', exact: true }).click()
    await nina.getByPlaceholder('Stroke Recovery Week 1').fill(name)
    const before = backend.calls.length
    await nina.getByRole('button', { name: 'Create Exercise Plan', exact: true }).click()
    await expect(nina.getByRole('heading', { name: 'Plan Created Successfully', exact: true })).toBeVisible()
    return backend.calls.slice(before)
  }

  const notificationWarning = 'Plan saved, but the patient could not be notified.'

  test('24. assigning a plan writes only the plan, exercises, and allowed notification fields', async () => {
    const name = 'Mock plan with notification'
    const patient = backend.patients[0]!
    await nina.goto('/#/assign-exercise')
    const calls = await assignTestPlan(name)
    const writes = calls.filter(({ method }) => method === 'POST' || method === 'PATCH')
    expect(writes.map(({ path }) => path.split('?')[0])).toEqual([
      '/rest/v1/exercise_plans', '/rest/v1/plan_exercises', '/rest/v1/notifications',
    ])
    expect(calls.some(({ path }) => path.split('?')[0] === '/rest/v1/sessions')).toBe(false)
    expect(writes[0]?.body).toMatchObject({ name, patient_id: patient.id, therapist_id: newProfileId })
    expect(writes[1]?.body).toMatchObject([{ plan_id: expect.any(String), sets: 3, reps: 10 }])
    expect(writes[2]?.body).toEqual({
      user_id: backend.patientUserId(patient),
      title: 'New exercise plan assigned',
      body: `Your therapist assigned 1 exercise in "${name}".`,
      type: 'plan_updated',
    })
    await expect(nina.locator('.app-toast').getByText(notificationWarning, { exact: true })).toHaveCount(0)
  })

  test('24b. a rejected notification shows a toast and the plan stays saved', async () => {
    backend.state.failNext = { match: '/rest/v1/notifications', code: '42501', message: 'permission denied for table notifications' }
    const name = 'Mock plan without notification'
    await nina.getByRole('button', { name: 'Create Another Plan', exact: true }).click()
    await assignTestPlan(name)
    await expect(toast(nina)).toHaveText(notificationWarning)
    await nina.getByRole('button', { name: 'View Patient', exact: true }).click()
    await nina.getByRole('button', { name: 'Exercise Plans', exact: true }).click()
    await expect(nina.getByRole('heading', { name, exact: true })).toBeVisible()
  })

  // ------------------------------------------------------------------ I. Keyboard
  test('25. keyboard: tabs, focus trap, Esc, focus return', async () => {
    await admin.goto('/#/admin')
    await tab(admin, 'Overview').focus()
    await admin.keyboard.press('ArrowRight')
    await expect(tab(admin, 'Therapists')).toHaveAttribute('aria-selected', 'true')
    await expect(tab(admin, 'Therapists')).toBeFocused()

    const trigger = admin.getByRole('button', { name: 'Deactivate Vera Verified' })
    await trigger.focus()
    await admin.keyboard.press('Enter')
    await expect(dialog(admin)).toBeVisible()
    for (let i = 0; i < 8; i++) {
      await admin.keyboard.press('Tab')
      expect(await admin.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true)
    }
    await admin.keyboard.press('Escape')
    await expect(dialog(admin)).toBeHidden()
    await expect(trigger).toBeFocused()
  })
})
