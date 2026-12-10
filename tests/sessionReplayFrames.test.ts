import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeReplayFrames, frameIndexAtTime, interpolatedFrameAtTime, LOW_VISIBILITY } from '../src/composables/sessionReplayFrames.ts'

const frame = (ms: number, x = 100, y = 200, visibility = 255) =>
  [ms, ...Array.from({ length: 8 }, () => [x, y, visibility]).flat()]
const decoded = (payload: unknown, count = 1, duration = 1000) => decodeReplayFrames(payload, count, duration)

test('valid sample decodes all eight joints and preserves coordinates', () => {
  const result = decoded([frame(0)])
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.value.frames[0]?.joints[0], { x: 100, y: 200, visibility: 255 })
  assert.equal(result.value.lowConfidenceJoints, 0)
})
test('empty array is rejected', () => assert.equal(decoded([], 0).ok, false))
test('non-array payload is rejected, including Android wrapper at pure decoder boundary', () => assert.equal(decoded({ frames: [frame(0)] }).ok, false))
test('wrong frame length is rejected', () => assert.equal(decoded([[0, 1]]).ok, false))
test('out-of-range x is rejected', () => assert.equal(decoded([frame(0, 1001)]).ok, false))
test('out-of-range y is rejected', () => assert.equal(decoded([frame(0, 100, -1)]).ok, false))
test('out-of-range visibility is rejected', () => assert.equal(decoded([frame(0, 100, 200, 256)]).ok, false))
test('fractional values are rejected', () => assert.equal(decoded([frame(0, 0.5)]).ok, false))
test('decreasing time is rejected', () => assert.equal(decoded([frame(500), frame(400)], 2).ok, false))
test('duplicate time is accepted', () => assert.equal(decoded([frame(0), frame(0)], 2).ok, true))
test('time beyond duration is rejected', () => assert.equal(decoded([frame(1001)]).ok, false))
test('more than 300 frames is rejected', () => assert.equal(decoded(Array.from({ length: 301 }, (_, i) => frame(i)), 301).ok, false))
test('payload over 64 KiB is rejected', () => {
  const huge = Array.from({ length: 300 }, (_, i) => frame(i, 999999999999999, 999999999999999, 255))
  const result = decoded(huge, 300)
  assert.deepEqual(result, { ok: false, reason: 'payload exceeds 64 KiB' })
})
test('low visibility uses the named 128 threshold', () => {
  const result = decoded([frame(0, 100, 200, LOW_VISIBILITY - 1), frame(500, 100, 200, LOW_VISIBILITY)], 2)
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.value.lowConfidenceJoints, 8)
})
test('first, middle, and last time map to samples', () => {
  const result = decoded([frame(0), frame(500), frame(1000)], 3)
  if (!result.ok) throw new Error(result.reason)
  assert.equal(frameIndexAtTime(result.value.frames, 0), 0)
  assert.equal(frameIndexAtTime(result.value.frames, 750), 1)
  assert.equal(frameIndexAtTime(result.value.frames, 1000), 2)
})
test('interpolation uses relative time between adjacent frames', () => {
  const result = decoded([frame(0, 0, 0, 0), frame(1000, 1000, 800, 200)], 2)
  if (!result.ok) throw new Error(result.reason)
  const midpoint = interpolatedFrameAtTime(result.value.frames, 250)
  assert.deepEqual(midpoint?.joints[0], { x: 250, y: 200, visibility: 50 })
  assert.equal(interpolatedFrameAtTime(result.value.frames, 0)?.joints[0]?.x, 0)
  assert.equal(interpolatedFrameAtTime(result.value.frames, 1000)?.joints[0]?.x, 1000)
})
test('single-frame replay maps and interpolates at any playback time', () => {
  const result = decoded([frame(0, 321)], 1)
  if (!result.ok) throw new Error(result.reason)
  assert.equal(frameIndexAtTime(result.value.frames, 999), 0)
  assert.equal(interpolatedFrameAtTime(result.value.frames, 999)?.joints[0]?.x, 321)
})
