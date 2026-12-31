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

/** Track one highlighted feature and send its metadata to the sidebar. */
export function attachInspection(scene: Scene, tiles: Cesium3DTileset, publish: (value: Building | null) => void) {
  const highlight = Color.fromCssColorString('#39ff9e')
  let selected: Cesium3DTileFeature | undefined
  const original = new Color()

  // Restore the previous styling before releasing the selection.
  function clear() {
    if (!selected) return
    selected.color = original
    selected = undefined
    publish(null)
    scene.requestRender()
  }

  // Identify the frontmost object under one screen pixel.
  function inspect(position: Cartesian2) {
    let hit = scene.pick(position, 1, 1)
    // If an overlay blocks the pixel, check up to four hits in depth order.
    if (hit && !(hit instanceof Cesium3DTileFeature)) {
      hit = scene.drillPick(position, 4, 1, 1).find(item => item instanceof Cesium3DTileFeature)
    }
    // Check the runtime class and reject features from other tilesets.
    if (!(hit instanceof Cesium3DTileFeature) || hit.tileset !== tiles) return clear()
    if (selected === hit) return
    const building = readBuilding(hit)
    clear()
    if (!building) return
    selected = hit
    // Copy the original color so later changes cannot alter the saved value.
    Color.clone(hit.color, original)
    hit.color = highlight
    publish(building)
    scene.requestRender()
  }

  // Feature IDs are tile-local. Clear the selection only when its own tile unloads.
  const unsubscribe = tiles.tileUnload.addEventListener(tile => {
    if (selected && selected.featureId < tile.content.featuresLength &&
        tile.content.getFeature(selected.featureId) === selected) {
      selected = undefined
      publish(null)
    }
  })
  return { inspect, clear, destroy: unsubscribe }
}
