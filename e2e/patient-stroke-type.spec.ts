import { expect, test } from '@playwright/test'
import { createBackend, IDS } from './mockBackend'

test('Add Patient requires a stroke type and saves Other to the patient record', async ({ browser }) => {
  const backend = createBackend()
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()

  await page.goto('/#/dashboard')
  await page.getByRole('button', { name: /Add Patient/i }).first().click()
  const dialog = page.getByRole('dialog')
  const strokeType = dialog.getByRole('combobox', { name: 'Stroke type' })
  const save = dialog.getByRole('button', { name: 'Add Patient', exact: true })
  const patientPosts = () => backend.calls.filter(({ method, path }) => method === 'POST' && path.startsWith('/rest/v1/patients'))

  await dialog.getByLabel(/Full Name/).fill('Stroke Type Test Patient')
  await dialog.getByRole('textbox', { name: /Email/ }).fill('stroke-type@test.invalid')
  await dialog.getByRole('spinbutton', { name: 'Age' }).fill('65')
  await dialog.getByRole('textbox', { name: /Condition/ }).fill('Test condition')
  await expect(strokeType.getByRole('option')).toHaveText([
    'Select a stroke type',
    'Ischemic stroke',
    'Hemorrhagic stroke – intracerebral',
    'Hemorrhagic stroke – subarachnoid',
    'Transient ischemic attack (TIA)',
    'Unknown / not yet determined',
    'Other (specify)',
  ])
  await save.click()
  await expect(dialog.getByRole('alert')).toHaveText('Select a stroke type.')
  await expect(strokeType).toBeFocused()
  expect(patientPosts()).toHaveLength(0)

  await strokeType.selectOption('other')
  const other = dialog.getByRole('textbox', { name: 'Specify stroke type' })
  await other.fill('   ')
  await save.click()
  await expect(dialog.getByText('Enter the other stroke type.')).toBeVisible()
  await expect(other).toBeFocused()
  expect(patientPosts()).toHaveLength(0)

  await other.fill('  Clinician-specified type  ')
  await save.click()
  await expect(dialog.getByText('Patient Added Successfully')).toBeVisible()
  const posts = patientPosts()
  expect(posts).toHaveLength(1)
  expect(posts[0]?.body).toMatchObject({ stroke_type_code: 'other', stroke_type_other: 'Clinician-specified type', age: 65 })
  expect(posts[0]?.body).not.toHaveProperty('stroke_type')
  const patient = backend.patients.find((row) => row.name === 'Stroke Type Test Patient')!
  await dialog.getByRole('button', { name: 'Done' }).click()
  await page.goto(`/#/patients/${patient.id}`)
  await expect(page.getByText('Other: Clinician-specified type', { exact: true })).toBeVisible()
  await context.close()
})

test('Edit stroke type preserves legacy text and clears Other when the category changes', async ({ browser }) => {
  const backend = createBackend()
  const patient = backend.patients.find((row) => row.therapist_id === IDS.veraProfile)!
  const context = await backend.newContext(browser, IDS.vera)
  const page = await context.newPage()
  await page.setViewportSize({ width: 390, height: 844 })

  await page.goto(`/#/patients/${patient.id}`)
  await expect(page.getByText('Not recorded', { exact: true })).toBeVisible()

  patient.stroke_type = 'Haemorrhagic'
  await page.reload()
  await expect(page.getByText('Haemorrhagic', { exact: true })).toBeVisible()
  await expect(page.getByText('Recorded at registration', { exact: true })).toBeVisible()

  const edit = page.getByRole('button', { name: 'Edit stroke type' })
  const dialog = page.getByRole('dialog', { name: 'Edit stroke type' })
  const strokeType = dialog.getByRole('combobox', { name: 'Stroke type' })
  const other = dialog.getByRole('textbox', { name: 'Specify stroke type' })
  const save = dialog.getByRole('button', { name: 'Save stroke type' })
  const edits = () => backend.calls.filter(({ path }) => path.startsWith('/rest/v1/rpc/update_patient_stroke_type'))

  // Programmatic focus does not wait for the startup overlay to release the page.
  await expect(page.locator('#app')).toHaveJSProperty('inert', false)
  await edit.focus()
  await expect(edit).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(strokeType).toBeFocused()
  await expect(strokeType).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(edit).toBeFocused()
  expect(edits()).toHaveLength(0)

  await edit.click()
  await save.click()
  await expect(dialog.getByText('Select a stroke type.', { exact: true })).toBeVisible()
  await strokeType.selectOption('other')
  await other.fill('   ')
  await save.click()
  await expect(other).toBeFocused()
  expect(edits()).toHaveLength(0)

  await other.fill('  Confirmed by therapist  ')
  backend.state.failNext = { match: '/rpc/update_patient_stroke_type', code: '42501', message: 'Edit access changed.' }
  await save.click()
  await expect(dialog.getByText('Edit access changed.')).toBeVisible()
  await expect(other).toHaveValue('  Confirmed by therapist  ')
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Other: Confirmed by therapist')).toBeVisible()
  expect(edits().at(-1)?.body).toEqual({ p_patient_id: patient.id, p_stroke_type_code: 'other', p_stroke_type_other: 'Confirmed by therapist' })

  await page.reload()
  await edit.click()
  await expect(other).toHaveValue('Confirmed by therapist')
  await strokeType.selectOption('hemorrhagic_intracerebral')
  await expect(other).toHaveCount(0)
  await save.click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByText('Hemorrhagic stroke – intracerebral', { exact: true })).toBeVisible()
  await expect(page.getByText('Recorded at registration', { exact: true })).toHaveCount(0)
  expect(edits().at(-1)?.body).toEqual({ p_patient_id: patient.id, p_stroke_type_code: 'hemorrhagic_intracerebral' })
  expect(patient.stroke_type_other).toBeNull()
  expect(patient.stroke_type).toBe('Haemorrhagic')
  expect(backend.calls.some(({ path, method }) => path.startsWith('/rest/v1/patients') && method === 'PATCH')).toBe(false)
  await context.close()
})
