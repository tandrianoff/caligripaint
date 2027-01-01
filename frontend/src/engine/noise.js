// Seeded noise, so a stroke paints identically every time it is re-rendered.

export function hash(n, seed = 0) {
  let h = Math.imul((n | 0) ^ Math.imul(seed | 0, 0x27d4eb2d), 0x9e3779b1)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const ease = (t) => t * t * (3 - 2 * t)

/** Smooth 1D noise, 0..1 */
export function noise1(x, seed) {
  const i = Math.floor(x)
  const a = hash(i, seed)
  return a + (hash(i + 1, seed) - a) * ease(x - i)
}

/** Smooth 2D noise, 0..1, repeating every `period` cells */
export function noise2(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const u = ease(x - xi), v = ease(y - yi)
  const at = (i, j) => hash((((j % period) + period) % period) * 4096 + (((i % period) + period) % period), seed)
  const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * u
  const bot = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * u
  return top + (bot - top) * v
}

/** Layered noise over the unit square, tileable */
export function fbm(u, v, cells, octaves, seed) {
  let sum = 0, amp = 0.5, total = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2(u * cells, v * cells, cells, seed + o * 17)
    total += amp
    amp *= 0.5
    cells *= 2
  }
  return sum / total
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
export const smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1))
