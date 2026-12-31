import {
  Cartesian2, Cartesian3, type Cesium3DTileset, Matrix4, SceneTransforms, ScreenSpaceEventHandler,
  ScreenSpaceEventType, type Viewer,
} from 'cesium'

export type Measurement = {
  id: number
  start: Cartesian3
  end: Cartesian3
  distance: number
  rise: number
}

/** Compute straight-line distance in metres and signed height change along local up. */
export function measure(id: number, start: Cartesian3, end: Cartesian3, worldToSite: Matrix4): Measurement {
  const delta = Cartesian3.subtract(end, start, new Cartesian3())
  // Rotate the displacement into the site frame. A vector ignores translation (w = 0).
  const local = Matrix4.multiplyByPointAsVector(worldToSite, delta, new Cartesian3())
  return { id, start, end, distance: Cartesian3.distance(start, end), rise: local.z }
}

type Endpoint = 'start' | 'end'

/** Recalculate one endpoint while preserving the pin ID and rejecting gaps under 1 cm. */
export function moveAnchor(pin: Measurement, endpoint: Endpoint, point: Cartesian3, inverse: Matrix4) {
  const start = endpoint === 'start' ? point : pin.start
  const end = endpoint === 'end' ? point : pin.end
  const updated = measure(pin.id, start, end, inverse)
  return updated.distance >= .01 ? updated : undefined
}

export type MeasurementState = {
  editing?: number
  mode: 'unavailable' | 'off' | 'start' | 'end'
  pins: Measurement[]
  error?: string
}

/** Share one click handler between inspection and measurement, with a separate preview canvas. */
export function attachMeasurement(
  viewer: Viewer, tiles: Cesium3DTileset, overlay: HTMLCanvasElement,
  publish: (state: MeasurementState) => void, setMeasuring: (active: boolean) => void,
  inspection: { inspect: (position: Cartesian2) => void; clear: () => void },
) {
  const { scene } = viewer
  // A separate canvas keeps lines and text out of Cesium's depth buffer.
  const context = overlay.getContext('2d')!
  // Invert the site transform once to convert Earth-fixed coordinates back to local metres.
  const worldToSite = Matrix4.inverseTransformation(tiles.root.transform, new Matrix4())
  const handler = new ScreenSpaceEventHandler(scene.canvas)
  // Use opaque depth only. The translucent clipping guide must never be an endpoint.
  scene.pickTranslucentDepth = false
  let active = false
  let start: Cartesian3 | undefined
  let preview: Measurement | undefined
  let pins: Measurement[] = []
  let nextId = 1
  let pending = 0

  let drag: { pin: Measurement; endpoint: Endpoint; pointer: number; origin: Cartesian2 } | undefined
  let candidate: Measurement | undefined
  const canvas = scene.canvas

  // Send tool state and pins to React. Pointer previews stay inside this controller.
  function sync(error?: string) {
    publish({
      mode: !scene.pickPositionSupported ? 'unavailable' : !active ? 'off' : start ? 'end' : 'start',
      pins, error, editing: drag?.pin.id,
    })
    scene.requestRender()
  }

  // Discard the unfinished segment and its scheduled preview.
  function cancelDraft() {
    cancelAnimationFrame(pending)
    pending = 0
    start = preview = undefined
  }

  // Switch tools without losing completed measurements.
  function toggle() {
    if (drag) finishDrag()
    cancelDraft()
    active = !active
    setMeasuring(active)
    sync()
  }

  // Reconstruct a world point from pixel depth and reject hits outside the district bounds.
  function surface(position: Cartesian2) {
    const point = scene.pickPosition(position)
    const bounds = tiles.boundingSphere
    if (point && Cartesian3.distance(point, bounds.center) <= bounds.radius) return point
  }

  // Route each click to inspection or use two successive picks to pin a segment.
  function click({ position }: { position: Cartesian2 }) {
    if (!active) return inspection.inspect(position)
    const point = surface(position)
    if (!point) return sync('Click a visible building or street.')
    if (!start) {
      start = point
    } else {
      const pin = measure(nextId, start, point, worldToSite)
      if (pin.distance < .01) return sync('Choose a different endpoint.')
      pins = [pin, ...pins]
      nextId++
      cancelDraft()
    }
    sync()
  }

  const cursor = new Cartesian2()
  // Preview the segment from the first anchor to the latest pointer position.
  function move({ endPosition }: { endPosition: Cartesian2 }) {
    if (!start) return
    // Cesium reuses event objects. Keep the newest coordinates for one depth read per frame.
    Cartesian2.clone(endPosition, cursor)
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      if (!start) return
      const point = surface(cursor)
      preview = point ? measure(nextId, start, point, worldToSite) : undefined
      scene.requestRender()
    })
  }

  // Cancel the current interaction before exiting a tool or clearing selection.
  function escape(event: KeyboardEvent) {
    if (drag && event.key === 'Escape') return finishDrag()
    if (event.key !== 'Escape') return
    if (!active) return inspection.clear()
    if (start) {
      cancelDraft()
      sync()
    } else toggle()
  }

  // Project a world anchor into screen pixels using the current camera.
  function project(point: Cartesian3) {
    return SceneTransforms.worldToWindowCoordinates(scene, point)
  }

  // Convert browser coordinates to pixels relative to the viewer.
  function pointerPosition(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    return new Cartesian2(event.clientX - rect.left, event.clientY - rect.top)
  }

  // Find the nearest projected anchor within the grab radius.
  function hit(position: Cartesian2, radius: number) {
    let nearest: { pin: Measurement; endpoint: Endpoint } | undefined
    for (const pin of pins) {
      for (const endpoint of ['start', 'end'] as const) {
        const screen = project(pin[endpoint])
        if (!screen) continue
        const distance = Cartesian2.distance(screen, position)
        if (distance < radius) {
          radius = distance
          nearest = { pin, endpoint }
        }
      }
    }
    return nearest
  }

  // Intercept only handle drags before Cesium starts its camera gesture.
  function down(event: PointerEvent) {
    if (start || drag || event.button !== 0 || !event.isPrimary) return
    const origin = pointerPosition(event)
    const target = hit(origin, event.pointerType === 'touch' ? 20 : 10)
    if (!target) return
    event.stopImmediatePropagation()
    event.preventDefault() // Suppress the browser's default pointer behavior.
    // Keep receiving drag events even when the pointer leaves the canvas.
    canvas.setPointerCapture(event.pointerId)
    drag = { ...target, origin, pointer: event.pointerId }
    canvas.style.cursor = 'grabbing'
    setMeasuring(true)
    sync()
  }

  // Ignore tiny movements and drops outside the canvas or off the model.
  function replacement(position: Cartesian2) {
    if (!drag || Cartesian2.distance(drag.origin, position) < 2) return
    if (position.x < 0 || position.y < 0 || position.x >= canvas.clientWidth || position.y >= canvas.clientHeight) return
    const point = surface(position)
    if (point) return moveAnchor(drag.pin, drag.endpoint, point, worldToSite)
  }

  // Show a grab cursor on hover and preview edits without changing the saved pin.
  function pointerMove(event: PointerEvent) {
    if (!drag) {
      if (!event.buttons) canvas.style.cursor = !start && hit(pointerPosition(event), 10) ? 'grab' : ''
      return
    }
    if (event.pointerId !== drag.pointer) return
    event.stopImmediatePropagation()
    Cartesian2.clone(pointerPosition(event), cursor)
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      candidate = replacement(cursor)
      scene.requestRender()
    })
  }

  // Release pointer capture and discard any uncommitted preview.
  function finishDrag() {
    if (!drag) return
    const { pointer } = drag
    drag = candidate = undefined
    cancelAnimationFrame(pending)
    pending = 0
    canvas.style.cursor = ''
    if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    setMeasuring(active)
    sync()
  }

  // Commit only a valid drop, leaving the original pin intact on a miss.
  function up(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return
    event.stopImmediatePropagation()
    const updated = replacement(pointerPosition(event))
    if (updated) pins = pins.map(pin => pin.id === updated.id ? updated : pin)
    finishDrag()
  }

  // Mark an editable endpoint on the overlay.
  function dot(point: Cartesian2) {
    context.beginPath()
    context.arc(point.x, point.y, 5, 0, 2 * Math.PI)
    context.fillStyle = '#65fff0'
    context.fill()
    context.strokeStyle = '#073034'
    context.stroke()
  }

  // Draw a segment and label, including the live height change during a drag.
  function drawLine(pin: Measurement) {
    const a = project(pin.start)
    const b = project(pin.end)
    if (!a || !b) return
    context.beginPath()
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
    context.strokeStyle = '#093336'
    context.lineWidth = 4
    context.stroke()
    context.lineWidth = 2
    context.strokeStyle = '#65fff0'
    context.setLineDash([6, 4])
    context.stroke()
    context.setLineDash([])
    dot(a)
    dot(b)
    const height = pin === candidate ? '   Δ ' + (pin.rise > 0 ? '+' : '') + pin.rise.toFixed(2) + ' m' : ''
    const text = '#' + pin.id + '   ' + pin.distance.toFixed(2) + ' m' + height
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2 - 22
    const width = context.measureText(text).width + 18
    context.beginPath()
    context.roundRect(x - width / 2, y - 12, width, 26, 6)
    context.fillStyle = '#092b32'
    context.fill()
    context.lineWidth = 1
    context.strokeStyle = '#62dfcb'
    context.stroke()
    context.fillStyle = '#edfffc'
    context.fillText(text, x, y + 5)
  }

  // Redraw pins and previews at the display’s pixel density after each Cesium frame.
  function draw() {
    const scale = window.devicePixelRatio
    const width = overlay.clientWidth
    const height = overlay.clientHeight
    if (overlay.width !== Math.round(width * scale) || overlay.height !== Math.round(height * scale)) {
      overlay.width = Math.round(width * scale)
      overlay.height = Math.round(height * scale)
    }
    context.setTransform(scale, 0, 0, scale, 0, 0)
    context.clearRect(0, 0, width, height)
    context.font = '600 12px system-ui'
    context.textAlign = 'center'
    for (const pin of pins) drawLine(candidate?.id === pin.id ? candidate : pin)
    if (preview) drawLine(preview)
    else if (start) {
      const point = project(start)
      if (point) dot(point)
    }
  }

  handler.setInputAction(click, ScreenSpaceEventType.LEFT_CLICK)
  handler.setInputAction(move, ScreenSpaceEventType.MOUSE_MOVE)
  const listeners = new AbortController()
  // One abort removes all browser listeners registered with this signal.
  const capture = { capture: true, signal: listeners.signal }
  canvas.addEventListener('pointerdown', down, capture)
  canvas.addEventListener('pointermove', pointerMove, capture)
  canvas.addEventListener('pointerup', up, capture)
  canvas.addEventListener('pointercancel', finishDrag, capture)
  canvas.addEventListener('lostpointercapture', finishDrag, capture)
  window.addEventListener('blur', finishDrag, capture)
  window.addEventListener('keydown', escape, capture)
  const unsubscribe = scene.postRender.addEventListener(draw)
  sync()

  return {
    toggle,
    // Remove one pin by ID or clear all pins when no ID is supplied.
    remove(id?: number) {
      if (drag) finishDrag()
      pins = id === undefined ? [] : pins.filter(pin => pin.id !== id)
      sync()
    },
    // Cancel pending work and detach both Cesium and browser listeners.
    destroy() {
      cancelDraft()
      unsubscribe()
      handler.destroy()
      listeners.abort()
      if (drag && canvas.hasPointerCapture(drag.pointer)) canvas.releasePointerCapture(drag.pointer)
    },
  }
}
