import { useRef, useState } from 'react'
import { Scissors, RotateCcw } from 'lucide-react'
import { initialCut, type Axis, type Cut } from './clipping'

type Props = { disabled: boolean; apply: (cut: Cut) => void }

/** Keep switches and axis selection in React, and slider positions in a ref. */
export function ClippingPanel({ disabled, apply }: Props) {
  const cut = useRef({ ...initialCut })
  const [enabled, setEnabled] = useState(false)
  const [axis, setAxis] = useState<Axis>('X')
  const [inverted, setInverted] = useState(true)
  const offset = useRef<HTMLInputElement>(null)
  const angle = useRef<HTMLInputElement>(null)
  const metres = useRef<HTMLOutputElement>(null)
  const degrees = useRef<HTMLOutputElement>(null)

  // Update the readouts and plane without re-rendering React on every slider event.
  function update(change: Partial<Cut>) {
    Object.assign(cut.current, change)
    metres.current!.value = cut.current.offset + ' m'
    degrees.current!.value = cut.current.angle + '°'
    apply(cut.current)
  }

  // Reset rotation and inversion, starting a horizontal cut at 60 metres.
  function selectAxis(next: Axis) {
    const height = next === 'Z' ? 60 : 0
    setAxis(next)
    setInverted(true)
    offset.current!.value = String(height)
    angle.current!.value = '0'
    update({ axis: next, offset: height, angle: 0, inverted: true })
  }

  return (
    <section className="cut">
      <label className="title">
        <Scissors size={18}/>Clipping plane
        <input type="checkbox" role="switch" checked={enabled} disabled={disabled}
          onChange={e => {
            setEnabled(e.target.checked)
            update({ enabled: e.target.checked })
          }}/>
      </label>
      <fieldset aria-label="Section settings" disabled={!enabled}>
        <div className="axes">
          {(['X', 'Y', 'Z'] as const).map(a =>
            <button key={a} aria-pressed={axis === a} onClick={() => selectAxis(a)}>
              {a} · {{ X: 'East', Y: 'North', Z: 'Up' }[a]}
            </button>)}
        </div>
        <label htmlFor="offset">{axis === 'Z' ? 'Elevation' : 'Offset'}
          <output ref={metres} htmlFor="offset">0 m</output>
        </label>
        <input id="offset" ref={offset} type="range" min={axis === 'Z' ? 0 : -320}
          max={axis === 'Z' ? 180 : 320} defaultValue={0}
          onInput={e => update({ offset: e.currentTarget.valueAsNumber })}/>
        <label htmlFor="angle">{axis === 'Z' ? 'Tilt' : 'Rotation'}
          <output ref={degrees} htmlFor="angle">0°</output>
        </label>
        <input id="angle" ref={angle} type="range" min="-90" max="90" defaultValue={0}
          onInput={e => update({ angle: e.currentTarget.valueAsNumber })}/>
        <div className="actions">
          <label><input type="checkbox" checked={inverted} onChange={e => {
            setInverted(e.target.checked)
            update({ inverted: e.target.checked })
          }}/>Invert cut</label>
          <button onClick={() => selectAxis(axis)} aria-label="Reset cut"><RotateCcw size={13}/>Reset</button>
        </div>
      </fieldset>
    </section>
  )
}
