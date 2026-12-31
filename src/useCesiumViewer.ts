import { useEffect, useRef, useState } from 'react'
import {
  Cartesian3, Cesium3DTileset, Color, HeadingPitchRange,
  Math as CesiumMath, Viewer,
} from 'cesium'

import { attachInspection, type Building } from './inspection'
import { attachMeasurement, type MeasurementState } from './measurement'
import { attachClipping, type Cut } from './clipping'

function home(viewer: Viewer) {
  // A perspective camera uses its longest dimension for the field of view.
  const aspect = viewer.canvas.clientWidth / Math.max(1, viewer.canvas.clientHeight)
  const range = Math.max(995, 870 / Math.max(aspect, .4), 440 + aspect * 395)
  viewer.camera.lookAt(
    Cartesian3.fromDegrees(-122.4, 37.79, -65),
    new HeadingPitchRange(CesiumMath.toRadians(-34), CesiumMath.toRadians(-34), range),
  )
}

export function useCesiumViewer() {
  const container = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const inspector = useRef<ReturnType<typeof attachInspection> | null>(null)
  const [building, setBuilding] = useState<Building | null>(null)
  const tool = useRef<ReturnType<typeof attachMeasurement> | null>(null)
  const [measurement, setMeasurement] = useState<MeasurementState>({ mode: 'off', pins: [] })
  const viewerRef = useRef<Viewer | null>(null)
  const clipping = useRef<((cut: Cut) => void) | null>(null)
  const [status, setStatus] = useState<'Loading' | 'Ready' | 'Error'>('Loading')

  useEffect(() => {
    if (!container.current) return
    let viewer: Viewer
    try {
      viewer = new Viewer(container.current, {
        animation: false, timeline: false, geocoder: false, homeButton: false,
        sceneModePicker: false, baseLayerPicker: false, navigationHelpButton: false,
        fullscreenButton: false, infoBox: false, selectionIndicator: false,
        globe: false, baseLayer: false, skyBox: false, skyAtmosphere: false,
        requestRenderMode: true, maximumRenderTimeChange: Infinity,
      })
    } catch (error) {
      console.error(error)
      setStatus('Error')
      return
    }
    viewerRef.current = viewer
    viewer.scene.backgroundColor = Color.fromCssColorString('#161f2b')
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = 20
    viewer.scene.screenSpaceCameraController.maximumZoomDistance = 2400
    home(viewer)

    function fail(error: unknown) {
      if (viewer.isDestroyed()) return
      console.error(error)
      setStatus('Error')
    }

    async function load() {
      const tiles = await Cesium3DTileset.fromUrl('/district/tileset.json')
      // StrictMode can dispose this specific viewer while the request is pending.
      if (viewer.isDestroyed()) {
        tiles.destroy()
        return
      }
      tiles.tileFailed.addEventListener(fail)
      tiles.tileLoad.addEventListener(() => setStatus('Ready'))
      viewer.scene.primitives.add(tiles)
      const section = attachClipping(viewer, tiles)
      clipping.current = section.apply
      const inspection = attachInspection(viewer.scene, tiles, setBuilding)
      inspector.current = inspection
      tool.current = attachMeasurement(
        viewer, tiles, overlay.current!, setMeasurement, section.setMeasuring, inspection,
      )
      viewer.scene.requestRender()
    }
    load().catch(fail)

    return () => {
      tool.current?.destroy()
      tool.current = null
      inspector.current?.destroy()
      inspector.current = null
      clipping.current = null
      viewerRef.current = null
      viewer.destroy() // also destroys the tileset once owned by the scene
    }
  }, [])

  function resetView() {
    if (viewerRef.current) home(viewerRef.current)
  }

  function zoom(direction: number) {
    const viewer = viewerRef.current
    if (viewer) viewer.camera.zoomIn(direction * Cartesian3.magnitude(viewer.camera.position) * .18)
  }

  function clearSelection() {
    inspector.current?.clear()
  }

  return { building, clearSelection, container, overlay, tool, measurement, status, resetView, zoom, clipping }
}
