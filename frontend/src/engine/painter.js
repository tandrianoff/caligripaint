import { brushOf, inkOf } from './materials.js'
import { clamp, hash, noise1, smooth } from './noise.js'

const TAU = Math.PI * 2

/**
 * Lays one stroke down on a 2D context, point by point, so the same code serves
 * live drawing and re-rendering. Shapes are painted opaque; Press gives them
 * translucency, pooling and bleed afterwards, which is why overlaps leave no seams.
 *
 * Points are [x, y, pressure, ms].
 */
export class StrokePainter {
  constructor(ctx, stroke) {
    this.ctx = ctx
    this.stroke = stroke
    this.brush = brushOf(stroke.brush)
    this.ink = inkOf(stroke.ink)
    this.seed = stroke.seed
    this.size = stroke.size
    this.step = clamp(stroke.size * 0.045, 0.9, 3)
    this.len = 0
    this.speed = 0
    this.a = null // last raw point
    this.m = null // last midpoint, where the painted curve has reached
    this.prev = null // last painted sample
    this.box = [Infinity, Infinity, -Infinity, -Infinity]
    this.colours = []
    const rad = (stroke.angle * Math.PI) / 180
    this.ux = Math.cos(rad)
    this.uy = -Math.sin(rad)
    if (this.brush.kind === 'bristle') this.hairs = this.makeHairs()
  }

  makeHairs() {
    const { hairs, tip, dry = 0 } = this.brush
    return Array.from({ length: hairs }, (_, i) => {
      const r1 = hash(i, this.seed + 1), r2 = hash(i, this.seed + 2)
      let x, y
      if (tip === 'flat') {
        const t = ((i + 0.5 + (r1 - 0.5) * 0.9) / hairs) * 2 - 1
        x = this.ux * t + (r2 - 0.5) * 0.1
        y = this.uy * t + (r2 - 0.5) * 0.1
      } else {
        // sunflower packing fills the disc evenly
        const r = Math.sqrt((i + 0.5) / hairs) * 0.93, th = i * 2.39996 + r1 * 0.5
        x = Math.cos(th) * r
        y = Math.sin(th) * r
      }
      // how dry the brush must get before this hair stops marking
      const outer = Math.hypot(x, y)
      return { x, y, hold: 0.28 + 0.85 * hash(i, this.seed + 3) - 0.18 * outer - dry * 0.6, fat: 0.75 + 0.6 * r2, group: i % 3 }
    })
  }

  colour(t) {
    const k = Math.round(clamp(t, 0, 1) * 24)
    return (this.colours[k] ??= `rgb(${this.ink.thin.map((c, i) => Math.round(c + (this.ink.deep[i] - c) * (k / 24)))})`)
  }

  add([x, y, p, t]) {
    const b = { x, y, p, t, v: 0 }
    const a = this.a
    if (!a) {
      this.a = this.m = b
      return
    }
    const d = Math.hypot(x - a.x, y - a.y)
    this.speed += (d / Math.max(t - a.t, 4) - this.speed) * 0.35
    b.v = this.speed
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2, v: (a.v + b.v) / 2 }
    this.curve(this.m, a, m)
    this.m = m
    this.a = b
  }

  end() {
    if (!this.a) return
    if (!this.prev && this.m === this.a) this.dab(this.a)
    else this.curve(this.m, this.a, this.a)
  }

  /** A press with no movement still leaves a mark */
  dab(p) {
    const press = Math.max(p.p, 0.5)
    const l = this.brush.kind === 'nib' ? this.size * 0.14 : 0.6
    this.sample(p.x - l, p.y - l, press, 0)
    this.sample(p.x + l, p.y + l, press, 0)
  }

  curve(a, c, b) {
    const L = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)
    const n = Math.max(1, Math.ceil(L / this.step))
    if (!this.prev) this.sample(a.x, a.y, a.p, a.v)
    for (let i = 1; i <= n; i++) {
      const t = i / n, s = 1 - t
      this.sample(
        s * s * a.x + 2 * s * t * c.x + t * t * b.x,
        s * s * a.y + 2 * s * t * c.y + t * t * b.y,
        a.p + (b.p - a.p) * t,
        a.v + (b.v - a.v) * t,
      )
    }
  }

  sample(x, y, p, v) {
    const q = this.prev
    const cur = { x, y, p, v, w: 0, dx: 0, dy: 0 }
    if (q) {
      const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy)
      if (d < 0.05) return
      this.len += d
      const k = q.dx || q.dy ? 1 - Math.exp(-d / 5) : 1
      cur.dx = q.dx + (dx / d - q.dx) * k
      cur.dy = q.dy + (dy / d - q.dy) * k
    }
    cur.w = this.width(cur, q)
    if (q) this[this.brush.kind](q, cur)
    this.prev = cur
    this.spatter(cur)
    const r = cur.w * 0.62 + 3, b = this.box
    b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r)
    b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r)
  }

  width({ p, dy }, q) {
    const B = this.brush, s = this.size
    const settle = B.attack ? 0.35 + 0.65 * smooth(0, s * B.attack, this.len) : 1
    const waver = 1 + (noise1(this.len / 40, this.seed + 9) - 0.5) * (B.wobble ?? 0)
    let w
    if (B.kind === 'pointed') {
      const down = smooth(-0.15, 0.95, dy)
      w = s * (0.09 + 0.91 * down * (0.25 + 0.95 * p))
      // the tines take a moment to spread and close
      if (q) w = q.w + (w - q.w) * (1 - Math.exp(-this.step / (s * 0.45)))
      return Math.max(w * (0.6 + 0.4 * settle), 1.1)
    }
    if (B.kind === 'nib') w = s * (1 - (B.flex ?? 0.08) + (B.flex ?? 0.08) * p * 1.35)
    else if (B.tip === 'round') w = s * (0.06 + 1.1 * p)
    else if (B.tip === 'flat') w = s * (0.8 + 0.28 * p)
    else w = s * (0.45 + 0.6 * p)
    return Math.max(w * settle * waver, 1.2)
  }

  /** How loaded with ink the tip is here: drives colour along the stroke */
  wetness({ v }) {
    const slow = 1 - smooth(0.2, 3.2, v)
    return 0.2 + 0.45 * slow + 0.5 * (noise1(this.len / 55, this.seed) - 0.3)
  }

  /** Broad-edged pens: sweep a thin rectangle held at a fixed angle */
  nib(q, c) {
    const { ctx, ux, uy, brush, seed } = this
    ctx.fillStyle = this.colour(this.wetness(c))
    const th = Math.max(this.size * brush.thick, 1.3) / 2
    const vx = -uy * th, vy = ux * th
    const jag = (side, s) => 1 + (noise1(s / 2.6, seed + side) - 0.5) * 2 * brush.rough + (noise1(s / 21, seed + side + 5) - 0.5) * brush.rough
    const s0 = this.lastLen ?? 0, s1 = this.len
    this.lastLen = s1
    for (const [lo, hi] of brush.split ?? [[-1, 1]]) {
      const ends = (o, s) => {
        const h = o.w / 2
        const a = lo * h * jag(20, s), b = hi * h * jag(30, s)
        return [o.x + ux * a, o.y + uy * a, o.x + ux * b, o.y + uy * b]
      }
      const [ax, ay, bx, by] = ends(q, s0)
      const [cx, cy, dx, dy] = ends(c, s1)
      // the two diagonals plus the end rectangle cover the whole sweep
      this.quad(ax - vx, ay - vy, bx + vx, by + vy, dx + vx, dy + vy, cx - vx, cy - vy)
      this.quad(ax + vx, ay + vy, bx - vx, by - vy, dx - vx, dy - vy, cx + vx, cy + vy)
      this.quad(cx - vx, cy - vy, dx - vx, dy - vy, dx + vx, dy + vy, cx + vx, cy + vy)
    }
  }

  quad(...p) {
    const { ctx } = this
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    for (let i = 2; i < 8; i += 2) ctx.lineTo(p[i], p[i + 1])
    ctx.fill()
  }

  round(q, c) {
    const { ctx } = this
    ctx.strokeStyle = this.colour(this.wetness(c))
    ctx.lineCap = 'round'
    ctx.lineWidth = (q.w + c.w) / 2
    ctx.beginPath()
    ctx.moveTo(q.x, q.y)
    ctx.lineTo(c.x, c.y)
    ctx.stroke()
  }

  pointed(q, c) {
    this.round(q, c)
  }

  /** Hair brushes: every bristle draws its own line and quits as the brush dries */
  bristle(q, c) {
    const { ctx, brush, hairs, len, size, seed } = this
    ctx.lineCap = 'round'
    const flat = brush.tip === 'flat'
    const dryness = 0.8 * smooth(0.7, 4.2, c.v) + 0.5 * smooth(size * 3, size * 26, len) + (1 - c.p) * 0.12
    const wet = this.wetness(c)
    const hair = flat ? 3.1 / hairs.length : 2.1 / Math.sqrt(hairs.length)
    for (let g = 0; g < 3; g++) {
      ctx.strokeStyle = this.colour(wet + (g - 1) * 0.16)
      ctx.lineWidth = Math.max(c.w * 0.5 * hair * (0.85 + 0.2 * g), 0.7)
      ctx.beginPath()
      for (let i = g; i < hairs.length; i += 3) {
        const h = hairs[i]
        if (dryness + (noise1(len / 34, seed + 40 + i) - 0.5) * 0.55 > h.hold) continue
        ctx.moveTo(q.x + (h.x * q.w) / 2, q.y + (h.y * q.w) / 2)
        ctx.lineTo(c.x + (h.x * c.w) / 2, c.y + (h.y * c.w) / 2)
      }
      ctx.stroke()
    }
  }

  /** Stray droplets thrown by quick or sharply turning strokes */
  spatter(c) {
    const { spatter } = this.brush
    if (!spatter) return
    const cell = Math.floor(this.len / 12)
    if (cell === this.cell) return
    this.cell = cell
    if (hash(cell, this.seed + 70) > spatter * 0.09 * smooth(0.8, 3.5, c.v)) return
    const { ctx } = this
    ctx.fillStyle = this.colour(0.7)
    for (let i = 0; i < 3; i++) {
      const th = hash(cell * 5 + i, this.seed + 71) * TAU
      const d = c.w * (0.5 + 0.7 * hash(cell * 5 + i, this.seed + 72))
      const r = 0.5 + this.size * 0.035 * hash(cell * 5 + i, this.seed + 73) ** 2
      const x = c.x + Math.cos(th) * d, y = c.y + Math.sin(th) * d
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fill()
      const b = this.box
      b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r)
      b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r)
    }
  }
}
