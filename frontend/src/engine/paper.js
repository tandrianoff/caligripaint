import { paperOf } from './materials.js'
import { clamp, fbm, hash, noise1, smooth } from './noise.js'
import { makeCanvas } from './press.js'

export const W = 1600
export const H = 1040
export const SCALE = 1.5

/** The torn edge of the sheet, as points in world units */
export const DECKLE = (() => {
  const pts = []
  const depth = (s) => 2 + 7 * noise1(s / 46, 3) + 4 * noise1(s / 11, 4) + 1.5 * noise1(s / 4, 5)
  const step = 9
  for (let x = 6; x < W - 6; x += step) pts.push([x, depth(x)])
  for (let y = 6; y < H - 6; y += step) pts.push([W - depth(2000 + y), y])
  for (let x = W - 6; x > 6; x -= step) pts.push([x, H - depth(4000 + x)])
  for (let y = H - 6; y > 6; y -= step) pts.push([depth(6000 + y), y])
  return pts
})()

export const DECKLE_CSS = `polygon(${DECKLE.map(([x, y]) => `${((x / W) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`).join(',')})`

export function deckle(ctx) {
  ctx.beginPath()
  DECKLE.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

function texture(w, h, pixel) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h)
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const px = pixel(x, y)
      for (let k = 0; k < 4; k++) img.data[o + k] = px[k]
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const TOOTH = 320
const toothCache = {}
/** Flecks of bare parchment that show through the ink. Tiles. */
export function paperTooth(id) {
  return (toothCache[id] ??= (() => {
    const [r, g, b] = paperOf(id).tones[1]
    return texture(TOOTH, TOOTH, (x, y) => {
      const n = 0.45 * fbm(x / TOOTH, y / TOOTH, 80, 2, 31) + 0.35 * hash(y * TOOTH + x, 32) + 0.2 * fbm(x / TOOTH, y / TOOTH, 10, 2, 33)
      return [r, g, b, 80 * smooth(0.58, 0.85, n)]
    })
  })())
}
export const TOOTH_CSS = `${((TOOTH / (W * SCALE)) * 100).toFixed(3)}%`

/** Draw a sheet of parchment, filling `canvas` */
export function drawPaper(canvas, id) {
  const paper = paperOf(id)
  const ctx = canvas.getContext('2d')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const [hi, mid, lo] = paper.tones

  // cloudy tone, computed small and stretched
  const cw = 300, ch = 195
  const cloud = texture(cw, ch, (x, y) => {
    const u = x / cw, v = (y / cw)
    const broad = fbm(u, v, 3, 4, 41), blot = fbm(u, v, 7, 3, 47)
    const t = clamp((broad - 0.5) * 2.2 + 0.42 + paper.stain * 0.9 * smooth(0.6, 0.8, blot), 0, 1.4)
    const mix = (k) => (t < 0.5 ? hi[k] + (mid[k] - hi[k]) * t * 2 : mid[k] + (lo[k] - mid[k]) * (t - 0.5) * 1.5)
    // handled, darkened margins, uneven like the rest of the sheet
    const d = Math.min(x, y, cw - 1 - x, ch - 1 - y) / cw
    const worn = clamp((0.3 * Math.exp(-d * 16) + 0.22 * Math.exp(-d * 60)) * (0.55 + 0.9 * blot), 0, 0.6)
    const px = (k) => mix(k) + (paper.edge[k] - mix(k)) * worn
    return [px(0), px(1), px(2), 255]
  })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(cloud, 0, 0, canvas.width, canvas.height)

  // fine grain
  const grain = texture(256, 256, (x, y) => {
    const n = 0.6 * fbm(x / 256, y / 256, 64, 2, 51) + 0.4 * hash(y * 256 + x, 52) - 0.5
    const c = n > 0 ? 255 : 0
    return [c, c, c, Math.abs(n) * 58]
  })
  ctx.fillStyle = ctx.createPattern(grain, 'repeat')
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // fibres and pores
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  const rgba = (c, a) => `rgba(${c},${a})`
  const count = 420 * (paper.fibres ?? 1)
  for (let i = 0; i < count; i++) {
    const r = (k) => hash(i * 8 + k, 61)
    const x = r(0) * W, y = r(1) * H, th = r(2) * Math.PI * 2, l = 8 + 42 * r(3) ** 2
    ctx.strokeStyle = rgba(paper.fibre, 0.05 + 0.13 * r(4))
    ctx.lineWidth = 0.4 + 0.7 * r(5)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + Math.cos(th) * l * 0.5 + (r(6) - 0.5) * 16, y + Math.sin(th) * l * 0.5 + (r(7) - 0.5) * 16, x + Math.cos(th) * l, y + Math.sin(th) * l)
    ctx.stroke()
  }

  // the torn edge itself
  deckle(ctx)
  ctx.lineJoin = 'round'
  for (const [w, a] of [[14, 0.08], [9, 0.12], [4, 0.2]]) {
    ctx.strokeStyle = rgba(paper.edge, a)
    ctx.lineWidth = w
    ctx.stroke()
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
