import { ClippingPanel } from './ClippingPanel'
import { Box, Boxes, Layers3, Minus, Mouse, Plus, RotateCcw, Scan } from 'lucide-react'
import { useCesiumViewer } from './useCesiumViewer'

export default function App() {
  const { container, status, resetView, zoom, clipping } = useCesiumViewer()
  return (
    <main>
      <header>
        <Layers3 className="logo" size={26} />
        <strong>GeoSlicer</strong><span className="subtitle">Spatial Inspector</span>
        <span role="status" className={'status ' + status}>{status === 'Ready' ? 'Scene ready' : status}</span>
      </header>
      <aside>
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
        <div className="viewport" ref={container}/>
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
