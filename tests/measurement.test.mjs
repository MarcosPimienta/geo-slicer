import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Cartesian3, Matrix4 } from 'cesium'
import { measure, moveAnchor } from '../src/measurement.ts'

const district = JSON.parse(readFileSync('public/district/tileset.json', 'utf8'))
const frame = Matrix4.fromArray(district.root.transform)
const inverse = Matrix4.inverseTransformation(frame, new Matrix4())
const world = (x, y, z) => Matrix4.multiplyByPoint(frame, new Cartesian3(x, y, z), new Cartesian3())
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7)

test('3 m east, 4 m north and 12 m up produce a 13 m segment', () => {
  const pin = measure(1, world(10, 20, 30), world(13, 24, 42), inverse)
  close(pin.distance, 13)
  close(pin.rise, 12)
})

test('reversing endpoints preserves length and reverses local height', () => {
  const start = world(100, -25, 85)
  const end = world(-55, 17, 5)
  const forward = measure(1, start, end, inverse)
  const reverse = measure(2, end, start, inverse)
  close(forward.distance, reverse.distance)
  close(forward.rise, -80)
  close(reverse.rise, 80)
})

test('a horizontal street has zero local rise even when ECEF Z changes', () => {
  const pin = measure(1, world(0, 0, 0), world(0, 150, 0), inverse)
  close(pin.rise, 0)
  close(pin.distance, 150)
})

test('editing either anchor keeps the ID and the opposite point', () => {
  const original = measure(7, world(0, 0, 0), world(3, 4, 12), inverse)
  const edited = moveAnchor(original, 'start', world(3, 4, 20), inverse)
  assert.equal(edited.id, 7)
  assert.equal(edited.end, original.end)
  close(edited.distance, 8)
  close(edited.rise, -8)
  const final = moveAnchor(edited, 'end', world(6, 8, 20), inverse)
  assert.equal(final.start, edited.start)
  close(final.distance, 5)
  close(final.rise, 0)
  close(original.distance, 13)
})

test('dropping on the opposite anchor rejects a zero-length segment', () => {
  const original = measure(2, world(0, 0, 0), world(1, 2, 3), inverse)
  assert.equal(moveAnchor(original, 'end', original.start, inverse), undefined)
})
