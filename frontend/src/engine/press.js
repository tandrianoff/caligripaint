import { brushOf, inkOf } from './materials.js'
import { clamp, fbm, hash } from './noise.js'
import { StrokePainter } from './painter.js'

export function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}

let leaf // hammered-gold texture, made once and tiled
function goldLeaf() {
  if (leaf) return leaf
  const n = 384
  leaf = makeCanvas(n, n)
  const ctx = leaf.getContext('2d')
  const img = ctx.createImageData(n, n)
  const stops = [[132, 84, 22], [190, 134, 46], [226, 180, 82], [250, 224, 146], [255, 246, 206]]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n
      const sheen = fbm(u, v, 5, 3, 11), grit = hash(y * n + x, 5)
      const t = clamp((sheen - 0.24) * 1.75 + (grit - 0.5) * 0.16, 0, 0.999) * (stops.length - 1)
      const i = Math.floor(t), f = t - i, o = (y * n + x) * 4
      for (let k = 0; k < 3; k++) img.data[o + k] = stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return leaf
}

/**
 * Turns the raw shape of a stroke into ink on parchment: a soft bleed around it,
 * lighter in the middle where the liquid drew away, darker at the rim where it dried.
 * Works in device pixels, on the stroke's bounding box only.
 */
export class Press {
  constructor(width, height, scale) {
    this.scale = scale
    this.w = Math.ceil(width * scale)
    this.h = Math.ceil(height * scale)
    const layer = (s = 1) => {
      const ctx = makeCanvas(this.w / s, this.h / s).getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      return ctx
    }
    this.raw = layer()
    this.body = layer()
    this.tint = layer()
    this.half = layer(4)
    this.soft = layer(8)
    this.raw.setTransform(scale, 0, 0, scale, 0, 0)
  }

  /** World-space box → padded, 8px-aligned device box, or null if off the page */
  region([x0, y0, x1, y1]) {
    const s = this.scale, pad = 32
    const x = Math.max(0, Math.floor((x0 * s - pad) / 8) * 8)
    const y = Math.max(0, Math.floor((y0 * s - pad) / 8) * 8)
    const w = Math.min(this.w, Math.ceil((x1 * s + pad) / 8) * 8) - x
    const h = Math.min(this.h, Math.ceil((y1 * s + pad) / 8) * 8) - y
    return w > 0 && h > 0 ? [x, y, w, h] : null
  }

  clearRaw(r) {
    this.raw.save()
    this.raw.setTransform(1, 0, 0, 1, 0, 0)
    this.raw.clearRect(...r)
    this.raw.restore()
  }

  /** Composite the raw layer onto `target` (a context with identity transform) */
  finish(target, stroke, r) {
    const brush = brushOf(stroke.brush), ink = inkOf(stroke.ink)
    const { raw, body, half, soft } = this
    const q = r.map((v) => v / 4), e = r.map((v) => v / 8)
    const copy = (ctx, src, from, to) => {
      ctx.clearRect(...to)
      ctx.drawImage(src.canvas, ...from, ...to)
    }
    copy(body, raw, r, r)
    if (ink.metal) return this.gild(target, r, brush)

    copy(half, raw, r, q)
    copy(soft, half, q, e)
    copy(half, soft, e, q)

    target.save()
    target.globalAlpha = brush.bleed * brush.alpha
    target.drawImage(half.canvas, ...q, ...r)

    body.save()
    body.globalCompositeOperation = 'destination-out'
    body.globalAlpha = brush.pool
    body.drawImage(half.canvas, ...q, ...r)
    body.restore()

    target.globalAlpha = brush.alpha
    target.drawImage(body.canvas, ...r, ...r)
    target.restore()
  }

  /** Gold sits on the page: a shadow on one side, a lit rim on the other */
  gild(target, r, brush) {
    const { body, tint } = this
    const over = (ctx, op, fill) => {
      ctx.save()
      ctx.globalCompositeOperation = op
      ctx.fillStyle = fill
      ctx.fillRect(...r)
      ctx.restore()
    }
    const [x, y, w, h] = r
    const relief = (colour, d, alpha) => {
      tint.clearRect(...r)
      tint.drawImage(body.canvas, ...r, ...r)
      over(tint, 'source-in', colour)
      target.globalAlpha = alpha
      target.drawImage(tint.canvas, x, y, w, h, x + d, y + d, w, h)
    }
    target.save()
    const lift = brush.id === 'wash' ? 0.35 : 1
    relief('#2a1604', 2, 0.55 * lift)
    relief('#fff3c4', -1.2, 0.9 * lift)
    over(body, 'source-atop', (this.leaf ??= body.createPattern(goldLeaf(), 'repeat')))
    target.globalAlpha = lift < 1 ? 0.6 : 1
    target.drawImage(body.canvas, ...r, ...r)
    target.restore()
  }

  /** Paint a whole stroke onto `target` */
  render(target, stroke) {
    const erase = brushOf(stroke.brush).erase
    if (erase) {
      target.save()
      target.setTransform(this.scale, 0, 0, this.scale, 0, 0)
      target.globalCompositeOperation = 'destination-out'
    }
    const painter = new StrokePainter(erase ? target : this.raw, stroke)
    for (const p of stroke.points) painter.add(p)
    painter.end()
    if (erase) return target.restore()
    const r = this.region(painter.box)
    if (!r) return
    this.finish(target, stroke, r)
    this.clearRaw(r)
  }
}
