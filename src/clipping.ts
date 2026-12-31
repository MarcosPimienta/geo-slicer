import {
  CallbackProperty, Cartesian2, Cartesian3, Cesium3DTileset, ClippingPlane,
  ClippingPlaneCollection, Color, Math as CesiumMath, Matrix3, Matrix4,
  Plane, Quaternion, Viewer,
} from 'cesium'

export type Axis = 'X' | 'Y' | 'Z'
export type Cut = {
  enabled: boolean
  axis: Axis
  offset: number
  angle: number
  inverted: boolean
}

export const initialCut: Cut = {
  enabled: false, axis: 'X', offset: 0, angle: 0, inverted: true,
}

const axes = { X: Cartesian3.UNIT_X, Y: Cartesian3.UNIT_Y, Z: Cartesian3.UNIT_Z }

/** Calculate a unit normal and signed distance in local east, north and up coordinates. */
export function sectionGeometry({ axis, offset, angle, inverted }: Cut) {
  // Rotate around a point on the selected axis so the cut stays anchored.
  const pivot = Cartesian3.multiplyByScalar(axes[axis], offset, new Cartesian3())
  const radians = CesiumMath.toRadians(angle)
  // Tilt horizontal cuts around Y and turn vertical cuts around Z.
  const rotation = axis === 'Z' ? Matrix3.fromRotationY(radians) : Matrix3.fromRotationZ(radians)
  const normal = Matrix3.multiplyByVector(rotation, axes[axis], new Cartesian3())
  // Flip the normal and recompute distance so the same pivot stays on the plane.
  if (inverted) Cartesian3.negate(normal, normal)
  // A point on the plane satisfies normal · point + distance = 0.
  return { normal, distance: -Cartesian3.dot(normal, pivot) }
}

/** Create the clipping plane and its visible guide once, then reuse both through closures. */
export function attachClipping(viewer: Viewer, tiles: Cesium3DTileset) {
  const orange = Color.fromCssColorString('#ffa34d')
  const plane = new ClippingPlane(Cartesian3.UNIT_X, 0)
  const collection = new ClippingPlaneCollection({
    planes: [plane], enabled: false, edgeColor: orange, edgeWidth: 1.5,
  })
  // The shader discards fragments on the clipped side while preserving the original mesh.
  tiles.clippingPlanes = collection

  // The district's root transform maps local east/north/up metres to world space.
  const frame = tiles.root.transform
  const center = new Cartesian3(0, 0, 85)
  const guidePlane = new Plane(Cartesian3.UNIT_X, 0)
  const size = new Cartesian2(700, 200)
  // The orange entity shows a finite patch of the infinite cut.
  const guide = viewer.entities.add({
    show: false,
    // Transform the guide center into Earth-fixed coordinates, including translation (w = 1).
    position: Matrix4.multiplyByPoint(frame, center, new Cartesian3()),
    orientation: Quaternion.fromRotationMatrix(Matrix4.getMatrix3(frame, new Matrix3())),
    plane: {
      plane: new CallbackProperty(() => guidePlane, false),
      dimensions: new CallbackProperty(() => size, false),
      material: orange.withAlpha(.23), outline: true, outlineColor: orange,
    },
  })

  let measuring = false
  // Hide the guide during depth picks while keeping the cut active.
  function setMeasuring(value: boolean) {
    measuring = value
    guide.show = collection.enabled && !measuring
    viewer.scene.requestRender()
  }

  // Move the cut and its guide together, then request a new frame.
  function apply(cut: Cut) {
    const { normal, distance } = sectionGeometry(cut)
    plane.normal = normal
    plane.distance = distance
    collection.enabled = cut.enabled
    guide.show = cut.enabled && !measuring

    // The guide uses coordinates relative to its own center, 85 m above the site.
    Cartesian3.clone(normal, guidePlane.normal)
    guidePlane.distance = distance + Cartesian3.dot(normal, center)
    size.y = cut.axis === 'Z' ? 700 : 200
    viewer.scene.requestRender()
  }
  return { apply, setMeasuring }
}
