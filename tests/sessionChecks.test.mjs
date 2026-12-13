import assert from 'node:assert/strict'
import test from 'node:test'
import { parseSessionChecks, sessionCheckBadges } from '../src/composables/sessionChecks.ts'

test('parses every saved person-check form and the fast count', () => {
  const cases = [
    ['ok', 'ok', null, null],
    ['multiple:5', 'other_person', 5, null],
    ['none:3', 'not_visible', null, 3],
    ['multiple:5,none:3', 'mixed', 5, 3],
    ['unavailable', 'unavailable', null, null],
  ]
  for (const [value, personCheck, otherPersonSeconds, notVisibleSeconds] of cases) {
    assert.deepEqual(parseSessionChecks(`Keep going\nperson_check=${value}\ntoo_fast=4`), {
      cue: 'Keep going', personCheck, otherPersonSeconds, notVisibleSeconds, tooFast: 4,
    })
  }
})

test('legacy and garbage notes never expose metadata as a cue or throw', () => {
  assert.deepEqual(parseSessionChecks(null), {
    cue: '', personCheck: null, otherPersonSeconds: null, notVisibleSeconds: null, tooFast: null,
  })
  assert.deepEqual(parseSessionChecks('Old coaching cue'), {
    cue: 'Old coaching cue', personCheck: null, otherPersonSeconds: null, notVisibleSeconds: null, tooFast: null,
  })
  assert.deepEqual(parseSessionChecks('person_check=multiple:5'), {
    cue: '', personCheck: 'other_person', otherPersonSeconds: 5, notVisibleSeconds: null, tooFast: null,
  })
  const garbage = parseSessionChecks('Cue\nunknown=secret\nperson_check=multiple:bad\ntoo_fast=-1\nperson_check=multiple:5,none:5,none:2\ntoo_fast=Infinity')
  assert.deepEqual(garbage, {
    cue: 'Cue', personCheck: null, otherPersonSeconds: null, notVisibleSeconds: null, tooFast: null,
  })
})

test('badges use readable labels and do not expose raw keys', () => {
  const badges = sessionCheckBadges(parseSessionChecks('Cue\nperson_check=multiple:5,none:3\ntoo_fast=4'))
  assert.deepEqual(badges.map((badge) => badge.label), [
    'Someone else in view · 5 s', 'Patient not visible · 3 s', 'Too fast ×4',
  ])
  assert.match(badges[0].title, /Another face was in view for 5 seconds during reps/)
})
