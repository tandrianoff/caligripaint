import { H, W } from '../engine/paper.js'

const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Writing guides, drawn over the sheet and never saved into the picture. */
export default function Guides({ kind }) {
  if (kind === 'none') return null
  if (kind === 'squares') {
    const s = 230, x0 = (W - s * 6) / 2, y0 = (H - s * 4) / 2
    return (
      <g className="guides">
        {range(0, 6, 1).map((i) => <path key={`v${i}`} className="strong" d={`M${x0 + i * s} ${y0}V${y0 + 4 * s}`} />)}
        {range(0, 4, 1).map((i) => <path key={`h${i}`} className="strong" d={`M${x0} ${y0 + i * s}H${x0 + 6 * s}`} />)}
        {range(0, 5, 1).map((i) => <path key={`c${i}`} className="dash" d={`M${x0 + (i + 0.5) * s} ${y0}v${4 * s}`} />)}
        {range(0, 3, 1).map((i) => <path key={`m${i}`} className="dash" d={`M${x0} ${y0 + (i + 0.5) * s}h${6 * s}`} />)}
      </g>
    )
  }
  // each line: ascender, waist, base, descender
  const x = 90, right = W - 90
  return (
    <g className="guides">
      {kind === 'slant' && range(150, W + 160, 90).map((v) => <path key={v} className="faint" d={`M${v} 90L${v - 860 * Math.tan((7 * Math.PI) / 180) * 1.6} 950`} />)}
      {range(0, 3, 1).map((i) => {
        const base = 240 + i * 225
        return (
          <g key={i}>
            <path className="faint" d={`M${x} ${base - 150}H${right}M${x} ${base + 62}H${right}`} />
            <path className="dash" d={`M${x} ${base - 80}H${right}`} />
            <path className="strong" d={`M${x} ${base}H${right}`} />
          </g>
        )
      })}
    </g>
  )
}
