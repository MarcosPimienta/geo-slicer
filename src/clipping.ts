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

export function sectionGeometry({ axis, offset, angle, inverted }: Cut) {
  // Rotate around a point on the selected axis so the cut stays anchored.
  const pivot = Cartesian3.multiplyByScalar(axes[axis], offset, new Cartesian3())
  const radians = CesiumMath.toRadians(angle)
  const rotation = axis === 'Z' ? Matrix3.fromRotationY(radians) : Matrix3.fromRotationZ(radians)
  const normal = Matrix3.multiplyByVector(rotation, axes[axis], new Cartesian3())
  if (inverted) Cartesian3.negate(normal, normal)
  return { normal, distance: -Cartesian3.dot(normal, pivot) }
}

export function attachClipping(viewer: Viewer, tiles: Cesium3DTileset) {
  const orange = Color.fromCssColorString('#ffa34d')
  const plane = new ClippingPlane(Cartesian3.UNIT_X, 0)
  const collection = new ClippingPlaneCollection({
    planes: [plane], enabled: false, edgeColor: orange, edgeWidth: 1.5,
  })
  tiles.clippingPlanes = collection

  // The district's root transform maps local east/north/up metres to world space.
  const frame = tiles.root.transform
  const center = new Cartesian3(0, 0, 85)
  const guidePlane = new Plane(Cartesian3.UNIT_X, 0)
  const size = new Cartesian2(700, 200)
  const guide = viewer.entities.add({
    show: false,
    position: Matrix4.multiplyByPoint(frame, center, new Cartesian3()),
    orientation: Quaternion.fromRotationMatrix(Matrix4.getMatrix3(frame, new Matrix3())),
    plane: {
      plane: new CallbackProperty(() => guidePlane, false),
      dimensions: new CallbackProperty(() => size, false),
      material: orange.withAlpha(.23), outline: true, outlineColor: orange,
    },
  })

  let measuring = false
  function setMeasuring(value: boolean) {
    measuring = value
    guide.show = collection.enabled && !measuring
    viewer.scene.requestRender()
  }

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
