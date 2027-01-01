import { useEffect, useMemo, useRef } from 'react'
import { brushOf, paperOf } from '../engine/materials.js'
import { DECKLE_CSS, drawPaper, H, paperTooth, TOOTH_CSS, W } from '../engine/paper.js'
import { Studio } from '../engine/studio.js'
import Guides from './Guides.jsx'

function Tip({ tool }) {
  const b = brushOf(tool.brush), r = tool.size / 2
  const edged = b.kind === 'nib' || b.tip === 'flat'
  const h = Math.max(tool.size * (b.thick ?? 0.12), 3)
  const shape = edged
    ? { x: -r, y: -h / 2, width: r * 2, height: h, transform: `rotate(${-tool.angle})` }
    : { x: -r, y: -r, width: r * 2, height: r * 2, rx: r }
  return (
    <>
      <rect {...shape} className="tip-halo" />
      <rect {...shape} className="tip-line" />
      {!edged && r > 14 && <circle r="1.5" className="tip-dot" />}
    </>
  )
}

export default function Parchment({ studioRef, tool, paper, guide, onChange, onReplay }) {
  const sheet = useRef(null), ink = useRef(null), live = useRef(null), tip = useRef(null)
  const handlers = useRef()
  handlers.current = { onChange, onReplay }

  useEffect(() => {
    const studio = new Studio(sheet.current, ink.current, live.current, {
      onChange: (s) => handlers.current.onChange(s),
      onReplay: (on) => handlers.current.onReplay(on),
    })
    studioRef.current = studio
    return () => studio.destroy()
  }, [studioRef])

  useEffect(() => { studioRef.current.tool = tool }, [studioRef, tool])
  useEffect(() => drawPaper(sheet.current, paper), [paper])
  const tooth = useMemo(() => ({
    backgroundImage: `url(${paperTooth(paper).toDataURL()})`,
    backgroundSize: `${TOOTH_CSS} auto`,
  }), [paper])

  const track = (e) => {
    const r = live.current.getBoundingClientRect()
    tip.current.setAttribute('transform', `translate(${((e.clientX - r.left) / r.width) * W} ${((e.clientY - r.top) / r.height) * H})`)
    tip.current.style.opacity = e.pointerType === 'touch' ? 0 : 1
  }

  return (
    <div className="bench">
      <div className="stage" style={{ '--ratio': W / H }}>
        <div className="cast"><div style={{ clipPath: DECKLE_CSS }} /></div>
        <div className={`sheet ${paperOf(paper).dark ? 'dark' : ''}`} style={{ clipPath: DECKLE_CSS }}>
          <canvas ref={sheet} />
          <canvas ref={ink} />
          <canvas
            ref={live} className="live" role="img" aria-label="Parchment. Draw here with a pen, finger or mouse."
            onPointerMove={track} onPointerEnter={track} onPointerLeave={() => { tip.current.style.opacity = 0 }}
          />
          <div className="tooth" style={tooth} />
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <Guides kind={guide} />
            <g ref={tip} style={{ opacity: 0 }}><Tip tool={tool} /></g>
          </svg>
        </div>
      </div>
    </div>
  )
}
