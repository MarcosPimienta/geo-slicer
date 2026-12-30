import {
  Cesium3DTileFeature, Color, type Cartesian2, type Cesium3DTileset, type Scene,
} from 'cesium'

export type Building = {
  id: number
  name: string
  use: string
  height: number | null
}

// Only plain values cross into React. Feature objects belong to a loaded tile.
export function readBuilding(feature: Pick<Cesium3DTileFeature, 'featureId' | 'getProperty'>): Building | null {
  const id = feature.featureId
  if (id === 0) return null // The district generator reserves zero for the site and streets.
  const height = feature.getProperty('height')
  return {
    id,
    name: feature.getProperty('name') || 'Building ' + id,
    use: feature.getProperty('use') || 'Unknown',
    height: Number.isFinite(height) ? height : null,
  }
}

export function attachInspection(scene: Scene, tiles: Cesium3DTileset, publish: (value: Building | null) => void) {
  const highlight = Color.fromCssColorString('#39ff9e')
  let selected: Cesium3DTileFeature | undefined
  const original = new Color()

  function clear() {
    if (!selected) return
    selected.color = original
    selected = undefined
    publish(null)
    scene.requestRender()
  }

  function inspect(position: Cartesian2) {
    let hit = scene.pick(position, 1, 1)
    // A translucent guide can be first in the pick pass. Only drill through overlays.
    if (hit && !(hit instanceof Cesium3DTileFeature)) {
      hit = scene.drillPick(position, 4, 1, 1).find(item => item instanceof Cesium3DTileFeature)
    }
    if (!(hit instanceof Cesium3DTileFeature) || hit.tileset !== tiles) return clear()
    if (selected === hit) return
    const building = readBuilding(hit)
    clear()
    if (!building) return
    selected = hit
    Color.clone(hit.color, original)
    hit.color = highlight
    publish(building)
    scene.requestRender()
  }

  const unsubscribe = tiles.tileUnload.addEventListener(tile => {
    if (selected && selected.featureId < tile.content.featuresLength &&
        tile.content.getFeature(selected.featureId) === selected) {
      selected = undefined
      publish(null)
    }
  })
  return { inspect, clear, destroy: unsubscribe }
}
