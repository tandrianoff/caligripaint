import { brushOf } from './materials.js'
import { clamp } from './noise.js'
import { StrokePainter } from './painter.js'
import { deckle, H, paperTooth, SCALE, W } from './paper.js'
import { makeCanvas, Press } from './press.js'

const KEEP_LIVE = 24 // strokes replayed on undo before a checkpoint is taken

const round = (v, k) => Math.round(v * k) / k

/** Owns the strokes on one sheet, and the canvases that show them. */
export class Studio {
  constructor(paperCanvas, inkCanvas, liveCanvas, { onChange, onReplay }) {
    for (const c of [inkCanvas, liveCanvas]) {
      c.width = W * SCALE
      c.height = H * SCALE
    }
    this.paperCanvas = paperCanvas
    this.liveCanvas = liveCanvas
    this.ink = inkCanvas.getContext('2d')
    this.live = liveCanvas.getContext('2d')
    this.press = new Press(W, H, SCALE)
    this.checkpoint = { ctx: makeCanvas(W * SCALE, H * SCALE).getContext('2d'), count: 0 }
    this.strokes = []
    this.redone = []
    this.tool = { brush: 'broad', ink: 'gall', size: 34, angle: 40, steady: 0.4 }
    this.onChange = onChange
    this.onReplay = onReplay
    this.active = null
    this.playing = null

    this.listeners = {
      pointerdown: (e) => this.down(e),
      pointermove: (e) => this.move(e),
      pointerup: (e) => this.up(e),
      pointercancel: (e) => this.up(e),
    }
    for (const [k, f] of Object.entries(this.listeners)) liveCanvas.addEventListener(k, f)
  }

  destroy() {
    this.stopReplay()
    cancelAnimationFrame(this.raf)
    for (const [k, f] of Object.entries(this.listeners)) this.liveCanvas.removeEventListener(k, f)
  }

  changed() {
    this.onChange({ count: this.strokes.length, canUndo: this.strokes.length > 0, canRedo: this.redone.length > 0 })
  }

  // ---- pointer input ----

  locate(e) {
    const r = this.liveCanvas.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]
  }

  down(e) {
    if (e.button !== 0 || this.active) return
    if (e.pointerType === 'pen') this.penSeen = true
    else if (e.pointerType === 'touch' && this.penSeen) return // resting palm
    e.preventDefault()
    this.stopReplay()
    document.activeElement?.blur() // so shortcut keys reach the brushes, not the title field
    this.liveCanvas.setPointerCapture(e.pointerId)
    const { brush, ink, size, angle } = this.tool
    const [x, y] = this.locate(e)
    const pen = e.pointerType === 'pen'
    this.active = {
      id: e.pointerId, pen, x, y, raw: [x, y], last: null, t0: e.timeStamp,
      p: pen ? e.pressure : 0.55, v: 0, lastRaw: [x, y, e.timeStamp],
    }
    this.start({ brush, ink, size, angle, seed: Math.floor(Math.random() * 2 ** 31), points: [] })
    this.extend(e.timeStamp)
    this.tick()
  }

  move(e) {
    const a = this.active
    if (!a || e.pointerId !== a.id) return
    const events = e.getCoalescedEvents?.() ?? []
    for (const ev of events.length ? events : [e]) {
      const [x, y] = this.locate(ev)
      const [lx, ly, lt] = a.lastRaw
      const dt = ev.timeStamp - lt
      if (dt > 0) {
        a.v += (Math.hypot(x - lx, y - ly) / dt - a.v) * 0.3
        a.lastRaw = [x, y, ev.timeStamp]
      }
      // a mouse has no pressure: lean on the page when slow, lift when fast
      const target = a.pen ? ev.pressure : clamp(0.98 - a.v * 0.24, 0.24, 0.95)
      a.p += (target - a.p) * (a.pen ? 0.6 : 0.14)
      a.raw = [x, y]
      this.follow(ev.timeStamp)
    }
  }

  /** The tip trails the pointer, smoothing out tremor */
  follow(time) {
    const a = this.active
    const k = 1 - this.tool.steady * 0.88
    a.x += (a.raw[0] - a.x) * k
    a.y += (a.raw[1] - a.y) * k
    this.extend(time)
  }

  extend(time) {
    const a = this.active
    if (a.last && Math.hypot(a.x - a.last[0], a.y - a.last[1]) < 0.8) return
    a.last = [a.x, a.y]
    this.lay([round(a.x, 10), round(a.y, 10), round(a.p, 1000), Math.max(0, Math.round(time - a.t0))])
  }

  tick() {
    this.raf = requestAnimationFrame((now) => {
      if (!this.active) return
      this.follow(now)
      this.showLive()
      this.tick()
    })
  }

  up(e) {
    const a = this.active
    if (!a || e.pointerId !== a.id) return
    cancelAnimationFrame(this.raf)
    a.x = a.raw[0]
    a.y = a.raw[1]
    this.extend(e.timeStamp)
    this.flick(e.timeStamp)
    this.active = null
    const stroke = this.stroke
    this.commit()
    this.strokes.push(stroke)
    this.redone = []
    this.keepCheckpoint()
    this.changed()
  }

  /** Lifting off mid-movement trails to a point, as a real brush does */
  flick(now) {
    const { points, brush, size } = this.stroke
    const reach = brushOf(brush).flick
    const n = points.length
    if (!reach || n < 4 || now - this.active.lastRaw[2] > 60) return
    const [x, y, p] = points[n - 1], from = points[Math.max(0, n - 5)], t = points[n - 1][3]
    const dx = x - from[0], dy = y - from[1], d = Math.hypot(dx, dy)
    const v = d / Math.max(t - from[3], 8)
    if (v < 0.35 || d < 2) return
    const len = Math.min(v * 34, size * reach)
    for (let i = 1; i <= 6; i++) {
      const s = i / 6
      this.lay([round(x + (dx / d) * len * s, 10), round(y + (dy / d) * len * s, 10), round(p * (1 - s) ** 1.2, 1000), t + i * 6])
    }
  }

  // ---- painting the stroke in progress ----

  start(stroke) {
    this.stroke = stroke
    this.erasing = brushOf(stroke.brush).erase
    this.painter = new StrokePainter(this.erasing ? this.ink : this.press.raw, stroke)
  }

  paint(fn) {
    if (!this.erasing) return fn()
    this.ink.save()
    this.ink.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    this.ink.globalCompositeOperation = 'destination-out'
    fn()
    this.ink.restore()
  }

  lay(point) {
    this.stroke.points.push(point)
    this.paint(() => this.painter.add(point))
  }

  showLive() {
    if (this.erasing) return
    const r = this.press.region(this.painter.box)
    if (!r) return
    this.live.clearRect(...r)
    this.press.finish(this.live, this.stroke, r)
  }

  commit() {
    this.paint(() => this.painter.end())
    if (!this.erasing) {
      const r = this.press.region(this.painter.box)
      if (r) {
        this.press.finish(this.ink, this.stroke, r)
        this.press.clearRaw(r)
      }
      this.live.clearRect(0, 0, W * SCALE, H * SCALE)
    }
    this.stroke = this.painter = null
  }

  // ---- history ----

  /** Repaint from the checkpoint, or from bare parchment if undo went past it */
  redraw() {
    const cp = this.checkpoint, full = [0, 0, W * SCALE, H * SCALE]
    if (cp.count > this.strokes.length) {
      cp.ctx.clearRect(...full)
      cp.count = 0
      this.advance(Math.max(0, this.strokes.length - KEEP_LIVE / 2))
    }
    this.ink.clearRect(...full)
    this.ink.drawImage(cp.ctx.canvas, 0, 0)
    for (const s of this.strokes.slice(cp.count)) this.press.render(this.ink, s)
  }

  advance(count) {
    const cp = this.checkpoint
    while (cp.count < count) this.press.render(cp.ctx, this.strokes[cp.count++])
  }

  keepCheckpoint() {
    if (this.strokes.length - this.checkpoint.count > KEEP_LIVE) this.advance(this.strokes.length - KEEP_LIVE / 2)
  }

  undo() {
    if (this.active || !this.strokes.length) return
    this.stopReplay()
    this.redone.push(this.strokes.pop())
    this.redraw()
    this.changed()
  }

  redo() {
    if (this.active || !this.redone.length) return
    this.stopReplay()
    const s = this.redone.pop()
    this.strokes.push(s)
    this.press.render(this.ink, s)
    this.keepCheckpoint()
    this.changed()
  }

  load(strokes) {
    this.stopReplay()
    this.strokes = strokes
    this.redone = []
    this.checkpoint.count = Infinity // forces a rebuild
    this.redraw()
    this.changed()
  }

  // ---- replay ----

  /** Write the whole piece again, at the rhythm it was first written */
  async replay() {
    if (this.playing || this.active || !this.strokes.length) return
    const run = (this.playing = {})
    this.onReplay(true)
    const total = this.strokes.reduce((ms, s) => ms + s.points.at(-1)[3] + 120, 0)
    const rate = Math.max(1, total / 25000)
    const frame = () => new Promise(requestAnimationFrame)
    this.ink.clearRect(0, 0, W * SCALE, H * SCALE)
    let clock = await frame()
    for (const s of this.strokes) {
      if (this.playing !== run) return
      this.start({ ...s, points: [] })
      for (let i = 0; i < s.points.length; ) {
        const now = await frame()
        if (this.playing !== run) return
        while (i < s.points.length && s.points[i][3] <= (now - clock) * rate) this.lay(s.points[i++])
        this.showLive()
      }
      this.commit()
      clock += (s.points.at(-1)[3] + 120) / rate
    }
    this.playing = null
    this.onReplay(false)
  }

  stopReplay() {
    if (!this.playing) return
    this.playing = null
    if (this.painter) this.commit()
    this.redraw()
    this.onReplay(false)
  }

  // ---- pictures ----

  compose(width, paperId, torn) {
    this.stopReplay()
    const c = makeCanvas(width, (width * H) / W), ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.scale(width / W, width / W)
    if (torn) {
      deckle(ctx)
      ctx.clip()
    }
    ctx.drawImage(this.paperCanvas, 0, 0, W, H)
    ctx.drawImage(this.ink.canvas, 0, 0, W, H)
    ctx.scale(1 / SCALE, 1 / SCALE)
    ctx.fillStyle = ctx.createPattern(paperTooth(paperId), 'repeat')
    ctx.fillRect(0, 0, W * SCALE, H * SCALE)
    return c
  }

  thumb(paperId) {
    return this.compose(480, paperId, false).toDataURL('image/jpeg', 0.82)
  }

  picture(paperId) {
    return new Promise((done) => this.compose(W * SCALE, paperId, true).toBlob(done, 'image/png'))
  }
}
