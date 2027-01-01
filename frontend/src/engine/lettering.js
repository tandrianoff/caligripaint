// Pen paths. Each string is the route a pen takes, not an outline: the brush
// engine decides how thick, how wet and how rough the mark comes out.

const BOWL = 'M74 10 C44 -10 8 14 8 58 C8 108 48 106 73 58'
const LETTERS = {
  c: [80, 'M70 16 C48 -8 8 14 8 56 C8 104 50 108 76 80'],
  a: [98, BOWL, 'M76 4 L70 76 C69 102 84 104 98 84'],
  l: [44, 'M22 -84 L12 76 C11 102 28 104 42 86'],
  i: [44, 'M15 4 L10 76 C9 102 26 104 40 86', 'M17 -36 L25 -26'],
  g: [92, BOWL, 'M76 4 L70 118 C66 168 18 168 0 142'],
  r: [62, 'M15 4 L8 98', 'M10 48 C20 18 38 -4 62 12'],
  p: [94, 'M16 4 L4 162', 'M11 44 C26 -4 82 -10 82 42 C82 98 38 110 9 86'],
  n: [98, 'M15 4 L8 98', 'M10 48 C26 8 74 -16 72 30 L67 76 C66 102 80 104 94 86'],
  t: [58, 'M26 -36 L16 76 C15 102 34 104 50 86', 'M-4 6 L48 3'],
}

export const FLOURISH = 'M14 58 C30 14 52 6 52 34 C52 58 34 78 40 58 C48 24 80 0 80 32 C80 58 64 80 72 58 C82 26 112 2 110 34 C108 66 118 72 140 52 C162 30 178 22 196 30'

/** Trace an SVG path into stroke points, moving as a hand would: slowing into curves and ends */
export function trace(d, { x = 0, y = 0, scale = 1, pace = 1.1 } = {}) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const L = path.getTotalLength(), n = Math.max(4, Math.ceil((L * scale) / 3))
  let t = 0
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n, q = path.getPointAtLength(s * L)
    const v = pace * (0.35 + 0.65 * Math.sin(Math.PI * s))
    if (i) t += (L * scale) / n / v
    return [x + q.x * scale, y + q.y * scale, 0.45 + 0.3 * Math.sin(Math.PI * (0.15 + 0.7 * s)), t]
  })
}

/** Strokes for a word in a simple italic hand (only the letters of our own name) */
export function write(word, { x, y, scale, ...tool }) {
  const strokes = []
  for (const ch of word) {
    const [advance, ...paths] = LETTERS[ch]
    for (const d of paths) strokes.push({ ...tool, seed: strokes.length * 97 + 5, points: trace(d, { x, y, scale }) })
    x += advance * scale
  }
  return strokes
}
