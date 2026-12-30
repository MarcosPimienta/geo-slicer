import test from 'node:test'
import assert from 'node:assert/strict'
import { Cartesian3 } from 'cesium'
import { initialCut, sectionGeometry } from '../src/clipping.ts'

function signedDistance(settings, point) {
  const { normal, distance } = sectionGeometry({ ...initialCut, ...settings })
  return Cartesian3.dot(normal, point) + distance
}

test('X at 50 m keeps the east side when inversion is off', () => {
  const cut = { axis: 'X', offset: 50, inverted: false }
  assert.equal(signedDistance(cut, new Cartesian3(80, 0, 0)), 30)
  assert.equal(signedDistance(cut, new Cartesian3(20, 0, 0)), -30)
})

test('Z at 60 m removes the top 40 m of a 100 m building', () => {
  const cut = { axis: 'Z', offset: 60, inverted: true }
  assert.equal(signedDistance(cut, new Cartesian3(0, 0, 100)), -40)
  assert.equal(signedDistance(cut, new Cartesian3(0, 0, 20)), 40)
})

test('rotation preserves the pivot, inversion swaps sides and normals stay unit length', () => {
  for (const axis of ['X', 'Y', 'Z']) {
    for (const angle of [-90, -45, 0, 27, 90]) {
      const cut = { ...initialCut, axis, angle, offset: 35 }
      const pivot = Cartesian3.multiplyByScalar(Cartesian3['UNIT_' + axis], 35, new Cartesian3())
      const { normal } = sectionGeometry(cut)
      assert.ok(Math.abs(Cartesian3.magnitude(normal) - 1) < 1e-12)
      assert.ok(Math.abs(signedDistance(cut, pivot)) < 1e-12)
      const point = new Cartesian3(12, 29, 13)
      const opposite = { ...cut, inverted: !cut.inverted }
      assert.equal(signedDistance(cut, point), -signedDistance(opposite, point))
    }
  }
})
