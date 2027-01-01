import { useEffect, useRef } from 'react'
import { brushOf } from '../engine/materials.js'
import { FLOURISH, trace, write } from '../engine/lettering.js'
import { Press } from '../engine/press.js'

/** Small canvases painted by the same engine as the parchment. */
function useStrokes(w, h, strokes, deps) {
  const ref = useRef(null)
  useEffect(() => {
    const press = new Press(w, h, 2)
    const ctx = ref.current.getContext('2d')
    ctx.clearRect(0, 0, w * 2, h * 2)
    for (const s of strokes()) press.render(ctx, s)
  }, deps)
  return <canvas ref={ref} width={w * 2} height={h * 2} style={{ aspectRatio: `${w}/${h}` }} aria-hidden="true" />
}

const SAMPLE = { broad: 14, pointed: 8, quill: 10, reed: 16, scroll: 17, fude: 17, hake: 22, wash: 20, knife: 13 }

export function BrushSample({ brush, ink, angle }) {
  return useStrokes(210, 64, () => {
    const size = SAMPLE[brush], points = trace(FLOURISH, { x: 2, y: 5, scale: 0.98, pace: brush === 'hake' || brush === 'fude' ? 1.9 : 0.8 })
    const s = { brush, ink, size, angle, seed: 11, points }
    if (!brushOf(brush).erase) return [s]
    // the knife is shown clearing a line through a band of ink
    const band = [22, 34, 46].map((y, i) => ({ brush: 'hake', ink, size: 26, angle: 90, seed: i, points: [[14, y, 0.8, 0], [100, y + 1, 0.8, 150], [196, y, 0.8, 300]] }))
    return [...band, s]
  }, [brush, ink, angle])
}

export function Logo() {
  return useStrokes(262, 74, () => write('caligripaint', { x: 5, y: 28, scale: 0.272, brush: 'broad', ink: 'shell', size: 6.6, angle: 40 }), [])
}
