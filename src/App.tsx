import { ClippingPanel } from './ClippingPanel'
import { Building2, Ruler, Trash2, X, Box, Boxes, Layers3, Minus, Mouse, Plus, RotateCcw, Scan } from 'lucide-react'
import { useCesiumViewer } from './useCesiumViewer'

export default function App() {
  const { building, clearSelection, container, overlay, tool, measurement, status, resetView, zoom, clipping } = useCesiumViewer()
  const { mode, pins, error, editing } = measurement
  const active = mode === 'start' || mode === 'end'
  return (
    <main>
      <header>
        <Layers3 className="logo" size={26} />
        <strong>GeoSlicer</strong><span className="subtitle">Spatial Inspector</span>
        <span role="status" className={'status ' + status}>{status === 'Ready' ? 'Scene ready' : status}</span>
      </header>
      <aside>
        <section className="inspector" aria-label="Building inspector" aria-live="polite">
          <div className="title">
            <Building2 size={18}/>{building?.name ?? 'Building inspector'}
            {building && <button aria-label="Clear selection" onClick={clearSelection}><X size={15}/></button>}
          </div>
          {building ? <dl>
            <dt>Feature ID</dt><dd>#{building.id}</dd>
            <dt>Use</dt><dd>{building.use}</dd>
            <dt>Height</dt><dd>{building.height === null ? 'Unknown' : building.height + ' m'}</dd>
          </dl> : <small>{active ? 'Select Done to inspect buildings.' : 'Click a building to view its details.'}</small>}
        </section>
        <section className="measure">
          <button className="measure-toggle" aria-pressed={active}
            disabled={status !== 'Ready' || mode === 'unavailable'}
            onClick={() => tool.current?.toggle()}>
            <Ruler size={18}/>Point-to-point
            <span>{active ? 'Done' : 'Measure'}</span>
          </button>
          {active && <small>Clipping guide hidden while measuring</small>}
          {mode === 'unavailable' && <small>Depth picking is unavailable in this browser.</small>}
          {pins.length > 0 && <>
            <div className="pin-header">Pinned ({pins.length})
              <button onClick={() => tool.current?.remove()}><Trash2 size={13}/>Clear all</button>
            </div>
            <small>Drag a cyan endpoint to edit.</small>
            <ol>
              {pins.map(pin => <li key={pin.id}>
                <span>#{pin.id}</span>
                <div>{pin.distance.toFixed(2)} m
                  <small>Δ height {pin.rise > 0 ? '+' : ''}{pin.rise.toFixed(2)} m</small>
                </div>
                <button aria-label={'Remove measurement ' + pin.id}
                  onClick={() => tool.current?.remove(pin.id)}><X size={15}/></button>
              </li>)}
            </ol>
          </>}
        </section>
        <ClippingPanel disabled={status !== 'Ready'} apply={cut => clipping.current?.(cut)} />
        <h2><Boxes size={16}/>Scene</h2>
        <section>
          <div className="title"><Box size={20}/>Central District</div>
          <dl>
            <dt>Source</dt><dd>Local sample</dd>
            <dt>Format</dt><dd>3D Tiles</dd>
            <dt>Buildings</dt><dd>196</dd>
            <dt>Units</dt><dd>Metres</dd>
          </dl>
        </section>
        <h2><Mouse size={16}/>Navigation</h2>
        <dl>
          <dt>Orbit</dt><dd>Drag</dd>
          <dt>Zoom</dt><dd>Scroll</dd>
          <dt>Reset view</dt><dd> <button onClick={resetView}>Reset <RotateCcw size={13}/></button></dd>
        </dl>
      </aside>
      <article>
        <div className={active ? 'viewport picking' : 'viewport'} ref={container}/>
        <canvas className="overlay" ref={overlay} aria-hidden="true"/>
        {editing ? <div className="hint" role="status">
          Moving #{editing} · Release on a surface<span>Esc to cancel</span>
        </div> : active && <div className="hint" role="status">
          {error ?? (mode === 'start' ? 'Pick a start point' : 'Pick an endpoint')}
          <span>Esc {mode === 'start' ? 'to exit' : 'to cancel'}</span>
        </div>}
        <nav>
          <button title="Reset camera" aria-label="Reset camera" onClick={resetView}><Scan/></button>
          <button title="Zoom in" aria-label="Zoom in" onClick={()=>zoom(1)}><Plus/></button>
          <button title="Zoom out" aria-label="Zoom out" onClick={()=>zoom(-1)}><Minus/></button>
        </nav>
        {status !== 'Ready' && <p>{status === 'Error' ? 'Scene unavailable. Check WebGL 2 and the local tileset.' : 'Loading district…'}</p>}
      </article>
    </main>
  )
}
