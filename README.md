# GeoSlicer

Inspect buildings, measure between visible surfaces and cut a section through a 3D Tiles district. GeoSlicer runs in the browser with CesiumJS, React 18, TypeScript and Vite. The project includes a synthetic district with 196 buildings and needs no Cesium ion token.

![An orange section plane sweeps through the district while a green building and a cyan distance measurement remain selected](docs/section.gif)

## Run locally

Use Node.js 22.12 or newer, npm and a WebGL 2 browser. Development and tests were verified on Node.js 24.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Once **Scene ready** appears, drag to orbit, scroll to zoom or use the camera controls at the upper right.

| Command | Purpose |
| --- | --- |
| `npm test` | Run geometry, anchor editing and feature selection tests |
| `npm run typecheck` | Check TypeScript without bundling |
| `npm run build` | Type-check and create the production site in `dist/` |
| `npm run preview` | Serve the production build locally |

Serve the app at the site root. [Vite configuration](vite.config.ts) copies Cesium's runtime assets and workers under `/cesium/`. The tileset loads from `/district/tileset.json`.

## Try the tools

1. **Inspect** a building by clicking a roof or wall. The building turns green and the panel shows its ID, use and height. Click another building to switch, or click a street or empty space to clear the selection.
2. **Measure** with **Point-to-point**. Click one surface, move to preview the distance, then click a second surface to pin the segment. Choose **Done** to resume inspection. Drag a cyan endpoint to edit a pin. Dropping it over empty space keeps the previous position.
3. **Slice** with **Clipping plane**. X and Y create vertical sections. Z starts at 60 m above the site origin. Move the offset or elevation, rotate or tilt the plane and toggle **Invert cut** to see the opposite side. **Reset** restores the selected axis defaults.

**Esc** cancels a drag or unfinished segment, exits idle measurement mode or clears a selection, depending on the active interaction. Pins last until removed or the page reloads.

## Architecture

```mermaid
flowchart TD
  UI[React controls and sidebar] --> Hook[useCesiumViewer]
  Hook --> Viewer[Cesium Viewer]
  Viewer --> Tiles[Local 3D Tiles]
  UI -->|Slider input| Plane[Clipping controller]
  Plane -->|Normal and distance| Tiles
  Viewer --> Input[Shared click handler]
  Input -->|Inspect| Feature[Feature picker]
  Input -->|Measure| Depth[Depth picker]
  Feature -->|Metadata| UI
  Depth -->|Pinned measurements| UI
  Viewer -->|After render| Overlay[2D annotation canvas]
  Depth -->|World endpoints| Overlay
```

[The viewer hook](src/useCesiumViewer.ts) creates one viewer per mounted effect. A tileset request can finish after React StrictMode has cleaned up its original viewer. The loader checks that captured viewer before attaching the result and destroys an orphaned tileset. Cleanup detaches the tools and destroys the viewer.

**Rendering and state.** React owns the controls, loading status, selection snapshot and pin list. Refs and controller closures retain mutable Cesium objects. [Slider input](src/ClippingPanel.tsx) updates the plane and readouts directly. Measurement previews sample the latest pointer position at most once per animation frame. These paths avoid React reconciliation on every movement. Cesium renders on demand, with explicit frame requests after scene changes.

### Two ways to interpret a click

```mermaid
flowchart LR
  Pixel[Screen pixel] --> Pick[scene.pick]
  Pick --> Feature[Tile feature]
  Feature --> Meta[Name, use, height]
  Pixel --> Position[scene.pickPosition]
  Position --> World[3D world point]
  World --> Pair[Two endpoints]
  Pair --> Length[Cartesian distance]
  Pair --> Delta[Local height change]
```

- [Inspection](src/inspection.ts) uses `drillPick` when an overlay intercepts the first pick. It copies feature properties into React, restores the previous color on deselection and releases the selection if its tile unloads.
- [Measurement](src/measurement.ts) reconstructs points from rendered depth. Distance is the straight line between Earth-centered, Earth-fixed positions. Rotating the endpoint displacement into the site's east, north, up frame gives signed height change along local Z. A displacement of 3 m east, 4 m north and 12 m up measures 13 m.
- [Clipping](src/clipping.ts) rotates a unit normal around a fixed pivot. Setting `distance = -dot(normal, pivot)` keeps the section anchored through rotation and inversion. The shader discards fragments without modifying the mesh. The finite orange guide uses the same plane with an adjustment for its elevated origin.

## Data and limits

The [sample district](public/district/tileset.json) covers a 640 m square near San Francisco. The buildings and their attributes are fictional. Run `node scripts/district.mjs` to regenerate the single tile. Feature 0 represents the site. Building IDs are local to that tile. This fixture does not exercise streaming between levels of detail.

Measurement requires depth picking support. Accuracy depends on screen resolution, depth precision and model detail. The two decimal places indicate display precision. The guide hides during measurement and endpoint edits to avoid false depth hits while the cut stays active. The canvas projects annotations over the scene, so they remain visible through obstructions and after clipping.
