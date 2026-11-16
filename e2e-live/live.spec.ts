import { existsSync } from 'node:fs'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { authFiles, demoTherapist, recordSupabaseResponses } from './helpers'

const patient = 'Test Patient'
const planName = 'Live test plan'
const exercises = ['Elbow Extension', 'Shoulder Flexion', 'Knee Extension']
const reason = 'Playwright live test'
const activeRpc = '/rest/v1/rpc/admin_set_therapist_active'
const timestamp = () => new Date().toISOString()

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
const exactText = (parent: Page | Locator, text: string) => parent.getByText(text, { exact: true })
const demoRow = (page: Page) => page.getByRole('row').filter({ has: exactText(page, demoTherapist) })
const errorToasts = (page: Page) => page.locator('.app-toast--error')

async function showPatientList(page: Page) {
  await page.goto('/#/patients')
  await expect(page).toHaveURL(/#\/patients$/)
  await page.getByPlaceholder('Search by name or email...').fill(patient)
  await expect(exactText(page.getByRole('table'), patient)).toBeVisible()
}

async function openPlans(page: Page) {
  await expect(page.getByRole('heading', { name: patient, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Exercise Plans', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Exercise Plans', exact: true })).toBeVisible()
  return page.getByRole('article').filter({
    has: page.getByRole('heading', { name: planName, exact: true }),
  })
}

async function expectPlan(plan: Locator) {
  await expect(plan).toBeVisible()
  await expect(plan.locator('.plan-row')).toHaveCount(exercises.length)
  for (const exercise of exercises) await expect(exactText(plan, exercise)).toBeVisible()
}

const recordedTest = test.extend<{ recordedPage: Page }>({
  recordedPage: async ({ page }, use, testInfo) => {
    const recorder = recordSupabaseResponses(page)
    try {
      await use(page)
    } finally {
      await testInfo.attach('Supabase calls', {
        body: JSON.stringify(recorder.since(0)),
        contentType: 'application/json',
      })
    }
  },
})

test.describe.serial('STREAM live therapist portal', () => {
  test.describe(() => {
    let adminContext: BrowserContext | undefined
    let therapistContext: BrowserContext | undefined
    let admin: Page
    let therapist: Page
    let recorder: ReturnType<typeof recordSupabaseResponses>
    let callOffset = 0
    let mayNeedReactivation = false

    async function refreshDemoRow() {
      await admin.goto('/#/admin?tab=therapists')
      await admin.reload()
      await admin.getByPlaceholder('Name, email or clinic').fill(demoTherapist)
      const row = demoRow(admin)
      await expect(exactText(row, 'Verified')).toBeVisible()
      await expect(exactText(row, 'Active').or(exactText(row, 'Deactivated'))).toBeVisible()
      await expect(row).toHaveAttribute('aria-busy', 'false')
      return row
    }

    async function reactivateIfNeeded(row: Locator) {
      if (await exactText(row, 'Deactivated').isVisible()) {
        const after = timestamp()
        await row.getByRole('button', { name: `Reactivate ${demoTherapist}`, exact: true }).click()
        await recorder.expectCall(activeRpc, after, [200, 204])
        await expect(admin.getByRole('status').getByText(`${demoTherapist} is reactivated`, { exact: false })).toBeVisible()
      }
      await expect(exactText(row, 'Verified')).toBeVisible()
      await expect(exactText(row, 'Active')).toBeVisible()
      await expect(row).toHaveAttribute('aria-busy', 'false')
    }

    test.beforeAll(async ({ browser, baseURL }) => {
      if (!Object.values(authFiles).every(existsSync)) {
        throw new Error('Both live login states are required. Run npm run live:login first.')
      }
      adminContext = await browser.newContext({ baseURL, storageState: authFiles.admin })
      therapistContext = await browser.newContext({ baseURL, storageState: authFiles.therapist })
      admin = await adminContext.newPage()
      therapist = await therapistContext.newPage()
      recorder = recordSupabaseResponses(admin, therapist)
    })

    test.beforeEach(() => {
      callOffset = recorder.count
    })

    test.afterEach(async () => {
      if (!recorder) return
      await test.info().attach('Supabase calls', {
        body: JSON.stringify(recorder.since(callOffset)),
        contentType: 'application/json',
      })
    })

    test.afterAll(async () => {
      try {
        if (mayNeedReactivation) {
          const before = recorder.count
          try {
            await reactivateIfNeeded(await refreshDemoRow())
          } finally {
            await test.info().attach('Cleanup Supabase calls', {
              body: JSON.stringify(recorder.since(before)),
              contentType: 'application/json',
            })
          }
        }
      } finally {
        await Promise.all([adminContext?.close(), therapistContext?.close()])
      }
    })

    test('A. Admin overview and users load', async () => {
      const after = timestamp()
      await admin.goto('/#/admin')
      await expect(admin).toHaveURL(/#\/admin$/)
      await expect(admin.getByRole('heading', { name: 'Administration', level: 1 })).toBeVisible()
      await expect(tab(admin, 'Overview')).toHaveAttribute('aria-selected', 'true')
      await recorder.expectCall('/rest/v1/rpc/admin_overview', after, [200])
      await recorder.expectCall('/rest/v1/rpc/admin_message_stats', after, [200])

      for (const label of [
        'Pending verification', 'Verified', 'Deactivated', 'Rejected', 'Total patients', 'Unassigned',
        'No app account yet', 'Stuck sessions', 'Completed sessions', 'All sessions', 'Total messages',
        'Unread', 'Sent in the last 24 hours',
      ]) {
        const tile = admin.locator('.stat-card').filter({ has: exactText(admin, label) })
        await expect(tile.locator('.stat-value')).toHaveText(/^\d[\d,]*$/)
      }
      await expect(errorToasts(admin)).toHaveCount(0)

      await tab(admin, 'Therapists').click()
      await recorder.expectCall('/rest/v1/rpc/admin_list_users', after, [200])
      const users = admin.getByRole('table', { name: 'Therapists', exact: true })
      const testTherapist = users.getByRole('row').filter({ has: exactText(admin, 'Test Therapist') })
      await expect(exactText(testTherapist, 'Verified')).toBeVisible()
      await expect(exactText(testTherapist, 'Deactivated')).toBeVisible()
      await expect(exactText(demoRow(admin), 'Verified')).toBeVisible()
      await expect(exactText(demoRow(admin), 'Active')).toBeVisible()
      await expect(errorToasts(admin)).toHaveCount(0)
    })

    test('B. Assign Test Patient to the demo therapist', async () => {
      await tab(admin, 'Patients').click()
      await admin.getByPlaceholder('Patient or therapist name').fill(patient)
      const row = admin.getByRole('row').filter({ has: exactText(admin, patient) })
      const select = row.getByLabel(`Therapist for ${patient}`, { exact: true })
      await expect(select).toBeEnabled()
      const selected = select.locator('option:checked')
      const previous = (await selected.innerText()).trim()
      if (previous === demoTherapist) test.skip(true, 'Test Patient is already assigned to the demo therapist.')

      const unassigned = (await select.inputValue()) === ''
      await select.selectOption({ label: demoTherapist })
      const confirmation = unassigned
        ? `Assign ${patient} to ${demoTherapist}?`
        : `Move ${patient} from ${previous.replace(/ \(not verified and active\)$/, '')} to ${demoTherapist}?`
      await expect(dialog(admin)).toContainText(confirmation)

      const after = timestamp()
      await dialog(admin).getByRole('button', { name: unassigned ? 'Assign' : 'Reassign', exact: true }).click()
      await recorder.expectCall('/rest/v1/rpc/admin_assign_patient', after, [200, 204])
      await expect(dialog(admin)).toBeHidden()
      await expect(selected).toHaveText(demoTherapist)
      await expect(errorToasts(admin)).toHaveCount(0)
    })

    test('C. The demo therapist sees the patient after reload', async () => {
      await showPatientList(therapist)
      await therapist.reload()
      await expect(therapist.locator('.sidebar-user .user-name')).toHaveText(demoTherapist)
      await therapist.getByPlaceholder('Search by name or email...').fill(patient)
      await expect(exactText(therapist.getByRole('table'), patient)).toBeVisible()
    })

    test('D. Deactivate with an audit reason and verify restricted access', async () => {
      const row = await refreshDemoRow()
      if (await exactText(row, 'Active').isVisible()) {
        await row.getByRole('button', { name: `Deactivate ${demoTherapist}`, exact: true }).click()
        await expect(dialog(admin)).toContainText(demoTherapist)
        await dialog(admin).getByLabel('Reason (optional)', { exact: true }).fill(reason)
        const after = timestamp()
        mayNeedReactivation = true
        await dialog(admin).getByRole('button', { name: 'Deactivate', exact: true }).click()
        await recorder.expectCall(activeRpc, after, [200, 204])
        await expect(dialog(admin)).toBeHidden()
      } else {
        mayNeedReactivation = true
        test.info().annotations.push({ type: 'state', description: 'Already deactivated on entry to D.' })
      }
      await expect(exactText(row, 'Deactivated')).toBeVisible()

      await therapist.reload()
      await expect(therapist).toHaveURL(/#\/account-status$/)
      await expect(therapist.getByRole('heading', { name: 'Your account has been deactivated.' })).toBeVisible()
      await expect(therapist.getByRole('heading', { name: 'Patient List', exact: true })).toHaveCount(0)
      await expect(therapist.getByRole('link', { name: 'Patients', exact: true })).toHaveCount(0)
      await expect(exactText(therapist, patient)).toHaveCount(0)
    })

    test('E. Reactivate and verify the patient list returns', async () => {
      await reactivateIfNeeded(await refreshDemoRow())
      mayNeedReactivation = false

      await therapist.reload()
      await expect(therapist).toHaveURL(/#\/dashboard$/)
      await showPatientList(therapist)
    })

    test('F. Create the exercise plan once and confirm it after reload', async () => {
      await showPatientList(therapist)
      const row = therapist.getByRole('row').filter({ has: exactText(therapist, patient) })
      await row.getByRole('button', { name: 'View', exact: true }).click()
      const existing = await openPlans(therapist)
      if (await existing.count()) {
        await expectPlan(existing)
        test.skip(true, 'The exact plan already exists with the requested exercises.')
      }

      await therapist.getByRole('button', { name: 'Assign New', exact: true }).click()
      await therapist.getByPlaceholder('Search patients by name or email').fill(patient)
      await therapist.getByRole('button').filter({ has: exactText(therapist, patient) }).click()
      await expect(therapist.getByText(`Assigning to ${patient} with a linked patient app account.`)).toBeVisible()
      await therapist.getByRole('button', { name: 'Continue to Exercises', exact: true }).click()
      for (const exercise of exercises) {
        await therapist.getByPlaceholder('Search exercises...').fill(exercise)
        const card = therapist.locator('.exercise-card').filter({ has: exactText(therapist, exercise) })
        await card.getByRole('checkbox').check()
      }
      await expect(therapist.getByRole('heading', { name: 'Selected: 3 exercise(s)', exact: true })).toBeVisible()
      await therapist.getByRole('button', { name: 'Continue to Plan Details', exact: true }).click()
      await therapist.getByPlaceholder('Stroke Recovery Week 1').fill(planName)

      const start = new Date()
      const end = new Date(start)
      end.setUTCDate(start.getUTCDate() + 7)
      for (const [label, date] of [['Start Date', start], ['End Date', end]] as const) {
        const group = therapist.locator('.form-group').filter({ has: exactText(therapist, label) })
        await group.locator('input[type="date"]').fill(date.toISOString().slice(0, 10))
      }

      const after = timestamp()
      const responseOffset = recorder.count
      await therapist.getByRole('button', { name: 'Create Exercise Plan', exact: true }).click()
      await recorder.expectCall('/rest/v1/exercise_plans', after, [201])
      await recorder.expectCall('/rest/v1/plan_exercises', after, [201])
      await expect(therapist.getByRole('heading', { name: 'Plan Created Successfully' })).toBeVisible()
      const failedCalls = recorder.since(responseOffset).filter(({ status }) => status >= 400)
      expect(failedCalls, 'Supabase responses during plan creation').toEqual([])
      await expect(errorToasts(therapist)).toHaveCount(0)

      await therapist.getByRole('button', { name: 'View Patient', exact: true }).click()
      await expect(therapist).toHaveURL(/#\/patients\/[^/?]+$/)
      await therapist.reload()
      await expectPlan(await openPlans(therapist))
      await expect(errorToasts(therapist)).toHaveCount(0)
    })
  })

  recordedTest.describe(() => {
    recordedTest.use({ storageState: authFiles.admin })

    recordedTest('G. Audit log shows the three actions in newest-first order', async ({ recordedPage: admin }) => {
      await admin.goto('/#/admin')
      // The audit table resolves patient IDs using the Patients tab's data.
      await tab(admin, 'Patients').click()
      await admin.getByPlaceholder('Patient or therapist name').fill(patient)
      const assignment = admin.getByLabel(`Therapist for ${patient}`, { exact: true })
      await expect(assignment).toBeEnabled()
      await expect(assignment.locator('option:checked')).toHaveText(demoTherapist)
      await tab(admin, 'Audit log').click()
      const table = admin.getByRole('table', { name: 'Administrator audit log, newest first' })
      const panel = admin.getByRole('tabpanel', { name: 'Audit log', exact: true })
      const pagination = admin.getByRole('navigation', { name: 'Audit log pages' })
      const expected = ['Therapist reactivated', 'Therapist deactivated', 'Patient assignment']
      const found: string[] = []
      let previousTime = Number.POSITIVE_INFINITY
      let pageNumber = 1

      while (found.length < expected.length) {
        await expect(table).toBeVisible()
        await expect(panel.locator('[aria-busy]').first()).toHaveAttribute('aria-busy', 'false')
        const cells = await table.locator('tbody tr').evaluateAll((rows) =>
          rows.map((row) => {
            const [date, , action, target, details] = row.querySelectorAll('td')
            return {
              date: date?.innerText.trim() ?? '',
              action: action?.innerText.trim(),
              target: target?.firstElementChild?.textContent?.trim(),
              details: details?.innerText.trim() ?? '',
            }
          }),
        )

        for (const { date, action, target, details } of cells) {
          const time = Date.parse(`${date} UTC`)
          expect(Number.isFinite(time), 'Audit rows show a valid timestamp').toBe(true)
          expect(time, 'Audit row timestamps must descend across rows and pages').toBeLessThanOrEqual(previousTime)
          previousTime = time
          const matches =
            (action === 'Therapist reactivated' && target === demoTherapist) ||
            (action === 'Therapist deactivated' && target === demoTherapist && details.includes(`Reason: ${reason}`)) ||
            (action === 'Patient assignment' && target === patient && details.endsWith(`to ${demoTherapist}.`))
          if (matches && !found.includes(action)) found.push(action)
        }

        const older = pagination.getByRole('button', { name: 'Older', exact: true })
        if (found.length === expected.length || !(await older.isVisible()) || !(await older.isEnabled())) break
        await older.click()
        pageNumber++
        await expect(pagination.getByText(new RegExp(`^Page ${pageNumber} of `))).toBeVisible()
      }

      expect(found).toEqual(expected)
      await expect(errorToasts(admin)).toHaveCount(0)
    })
  })

  recordedTest.describe(() => {
    recordedTest.use({ storageState: authFiles.therapist })

    recordedTest('H. The therapist has no admin link and direct navigation redirects', async ({ recordedPage: therapist }) => {
      await therapist.goto('/#/dashboard')
      await therapist.getByRole('link', { name: 'Patients', exact: true }).waitFor({ state: 'visible' })
      const links = therapist.locator('a[href*="#/admin"], a[href="/admin"], a[href^="/admin?"]')
      await expect(links).toHaveCount(0)
      await therapist.goto('/#/admin')
      await expect(therapist).toHaveURL(/#\/dashboard$/)
      await expect(therapist.getByRole('heading', { name: 'Administration', exact: true })).toHaveCount(0)
      await expect(links).toHaveCount(0)
    })
  })
})
