# GeoSlicer

Checkpoint 4 combines building inspection, clipping and point-to-point measurement.

## Inspect a building

Click a building to highlight it in green and see its name, feature ID, use and height. Select another building to move the highlight. Click the street, empty space or the close button to clear it. Escape also clears selection when measurement is off.

The shared click handler routes clicks to inspection by default. While measuring, clicks place points and the selected building stays highlighted. Select **Done** to resume inspection.

[inspection.ts](src/inspection.ts) uses scene.pick to identify the feature at a pixel. When the orange guide is in front, scene.drillPick looks behind it. The controller reads the tile's name, use and height with getProperty and sends a plain snapshot to React. Height is a stored attribute in metres, so moving the cut does not change it. Feature ID zero represents the ground in this synthetic district. IDs are local to the tile. The controller releases the selection when its tile unloads.

## Measure a 3D distance

Select **Point-to-point**, click a visible roof or street, move to preview and click again to pin. Repeat for more segments. **Esc** cancels the current segment or exits when no segment is in progress. **Done** keeps the pins. Remove a single row or use **Clear all**. Pins last until the page reloads.

Drag either cyan endpoint to edit a pinned segment, even after selecting **Done**. Finish or cancel any new segment first. Distance and signed height preview on the canvas during the drag. Releasing on a valid surface updates the same sidebar entry. Escape or an invalid drop preserves the original. The controller captures pointer input on the handles before Cesium can start orbiting the camera.

The orange guide hides while measuring or dragging because the guide itself can interfere with depth picking. The actual clipping plane stays active. Pinned annotations stay visible even if a building later obscures a point or you move the cut.

### Trace a click through the code

1. [useCesiumViewer.ts](src/useCesiumViewer.ts) attaches one measurement handler per viewer and disposes it before viewer teardown.
2. [measurement.ts](src/measurement.ts) uses scene.pickPosition to reconstruct the visible 3D world point from a pixel and its rendered depth. A camera ray alone gives a direction without a distance. Depth supplies the missing information. This method depends on depth buffer support, pixel resolution and the rendered geometry. Two decimal places are display precision, not a survey accuracy guarantee.
3. Cartesian3.distance computes straight-line length in metres. For signed height, subtract the endpoints and rotate the displacement into the district's local frame with multiplyByPointAsVector. The displacement has W = 0, so translation drops out. Its local Z is the height change.
4. The preview reads at most once per animation frame. The controller projects world endpoints onto a transparent canvas after Cesium renders. This keeps annotations out of the depth buffer. [App.tsx](src/App.tsx) receives pinned measurements and tool status without React updates on each pointer move.

Run `npm test` to verify clipping and measurement. One test uses a 3 m east, 4 m north and 12 m up displacement. The straight-line distance should be 13 m, and reversing the endpoints should reverse only the signed height.

## Try a section

Enable **Clipping plane**. Select **Z · Up** to cut off the rooftops at 60 m
above the site origin. Uncheck **Invert cut** to isolate the upper floors.
Switch to **X · East** or **Y · North** for a vertical cross-section.
Reset restores the selected axis defaults. Switching clipping off preserves the settings.

1. [ClippingPanel.tsx](src/ClippingPanel.tsx) stores drag values in a ref. Each input event updates the readouts and calls the controller directly. React handles the switches and axis buttons.
2. [useCesiumViewer.ts](src/useCesiumViewer.ts) attaches one controller after loading the tileset and clears its ref on teardown.
3. [clipping.ts](src/clipping.ts) rotates a unit normal around a point on the selected axis. For X at 50 m that point is (50, 0, 0). The plane must pass through it, so distance equals the negative dot product of the normal and that point. At a 90° rotation the selected axis lies in the plane, so moving the pivot along that axis leaves the cut unchanged.
4. The controller updates the existing plane and requests a frame. The orange entity is a finite visual guide. The tileset shader clips the entire half-space, leaving the source geometry intact. The guide uses the same orientation as the district, with its center raised 85 m to cover the towers. Its plane distance includes that translation.

Run `npm test` to check the 50 m and 60 m examples, rotation and inversion.

## Run locally

Use Node 22.12+ (tested with Node 24), npm and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Wait for **Scene ready**, drag to orbit, zoom in and reset the camera. Run `npm run build` to check TypeScript and build the production app. Use `npm run preview` to serve that build at the site root.

## Trace one click

Start with the **Zoom in** button in [App.tsx](src/App.tsx). Its click calls
`zoom(1)` in [useCesiumViewer.ts](src/useCesiumViewer.ts). That function
reads the current viewer from a ref and moves the camera toward the district.
Cesium renders the changed view. The button never calls a React state setter.

Now compare that with loading. The tileLoad callback calls setStatus, which
makes React update the badge and remove the loading message. The existing
viewer survives that render. This is the distinction to remember when adding
sliders. The GPU scene needs each plane change. React only needs values that
affect its UI, such as the active tool or a pinned distance. With explicit
rendering enabled, request a frame after changing a plane.

## Why an effect?

1. [main.tsx](src/main.tsx) mounts React in StrictMode. React creates the empty viewport div and assigns the container ref.
2. The effect creates a Viewer inside that div. Cesium manages the canvas, camera, WebGL resources and input listeners.
3. fromUrl reads the tileset manifest. Adding the tileset to scene.primitives lets Cesium request visible geometry. For this single-tile sample, the first tileLoad means the district is available.
4. Cleanup clears the ref and destroys the viewer, including attached primitives.

**What if the request finishes after unmount?** In development StrictMode can
run setup A, cleanup A, then setup B. A late response for A might see B in
viewerRef.current. Checking the viewer captured by A instead lets us discard
its unattached tileset safely. This handles a late result without cancelling
the underlying HTTP request.

## The scene

The bundled [manifest](public/district/tileset.json) places a synthetic
640 m square site near San Francisco using a local east, north, up frame.
The buildings are fictional. No ion account, API key or imagery service is
needed. The sidebar describes this fixed sample. A single tile is convenient
for reproducible tests but does not exercise streaming between levels of detail.

The optional [generator](scripts/district.mjs) writes the manifest and binary
with `node scripts/district.mjs`. Feature 0 represents the site. IDs 1–196
carry name, height in metres and use. You can skip the binary packing code
when learning the viewer.

**Debugging example.** Our first manifest assigned zero geometric error to
the entire tileset. Cesium could skip the district because omitting it had
zero estimated screen error. The manifest now assigns 650 m to the tileset
and zero to its only leaf, which has no finer replacement. A loaded manifest
and a rendered tile are separate milestones.

[vite.config.ts](vite.config.ts) copies Cesium's runtime files to /cesium/.
The npm overrides keep widgets on the same engine version and retain the
zip.js import path used by this Cesium release.

## Practice before the interview

Change the home range from 930 to 1200 metres. Predict the result before
saving. The site should look smaller because the camera moved farther away.
Restore 930. Then explain why changing the badge text cannot reset the camera.
The setup effect has an empty dependency list, so ordinary React updates
leave the mounted viewer in place.
