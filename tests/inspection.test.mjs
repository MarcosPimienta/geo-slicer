import test from 'node:test'
import assert from 'node:assert/strict'
import { Cesium3DTileFeature, Color, Event } from 'cesium'
import { attachInspection, readBuilding } from '../src/inspection.ts'

test('site is excluded and missing attributes have readable fallbacks', () => {
  assert.equal(readBuilding({featureId: 0}), null)
  assert.deepEqual(readBuilding({featureId: 9, getProperty: () => undefined}),
    {id: 9, name: 'Building 9', use: 'Unknown', height: null})
})

test('changing selection restores the old color and unloading releases the feature', () => {
  const tiles = { tileUnload: new Event() }
  const properties = { name: 'Tower', use: 'Office', height: 144 }
  function feature(id) {
    return Object.create(Cesium3DTileFeature.prototype, {
      featureId: { value: id }, tileset: { value: tiles },
      color: { value: Color.WHITE.clone(), writable: true },
      getProperty: { value: key => properties[key] },
    })
  }
  const features = [feature(0), feature(1), feature(2)]
  let selected
  const scene = { pick: id => features[id], requestRender() {} }
  const inspector = attachInspection(scene, tiles, value => { selected = value })
  inspector.inspect(1)
  assert.deepEqual(selected, {id: 1, ...properties})
  assert.ok(!Color.equals(features[1].color, Color.WHITE))
  inspector.inspect(2)
  assert.ok(Color.equals(features[1].color, Color.WHITE))
  assert.equal(selected.id, 2)
  inspector.inspect(0)
  assert.equal(selected, null)
  assert.ok(Color.equals(features[2].color, Color.WHITE))
  inspector.inspect(1)
  tiles.tileUnload.raiseEvent({content: {featuresLength: 3, getFeature: id => features[id]}})
  assert.equal(selected, null)
  inspector.destroy()
  assert.equal(tiles.tileUnload.numberOfListeners, 0)
})
