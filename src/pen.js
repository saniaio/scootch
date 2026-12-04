// The sketch line: a pen whose width follows the hand. Tried and tuned on the design site's Scootch › Draw
// page (Pen). Each point of a stroke is [x, y, t, p]: where, when (ms since the stroke began) and how hard
// (a pen's pressure; left out for a mouse or finger, where speed stands in for it). The line is drawn as a
// filled outline: it lags a little behind the pointer to iron out wobble, thins as it speeds up, swells
// rather than jumps between widths, and tapers in and out. Sketches saved before this have only [x, y]:
// they're taken as drawn at an even speed.

export const PEN = {
  size: 4, // widest the line gets, in px
  thinning: 0.65, // how much speed thins it: at 1 a quick flick is a hairline
  streamline: 0.6, // how far the line lags behind the pointer, ironing out wobble
  swell: 0.4, // how slowly the width follows changes
  taperIn: 10, // px over which the start grows from a point
  taperOut: 30, // px over which the end narrows to a point
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const r1 = (n) => Math.round(n * 10) / 10
const easeOut = (t) => 1 - (1 - t) * (1 - t) // round tips, not straight wedges

// The points under the pointer, with a width for each
function widths(stroke, o) {
  const pen = stroke.some((s) => s[3] != null)
  const at = (s, i) => ({ x: s[0], y: s[1], t: s[2] ?? i * 16, p: s[3] ?? 0.5 })
  const first = at(stroke[0], 0)
  const pts = []
  let x = first.x
  let y = first.y
  stroke.forEach((raw, i) => {
    const s = at(raw, i)
    x += (s.x - x) * (1 - o.streamline)
    y += (s.y - y) * (1 - o.streamline)
    const l = pts[pts.length - 1]
    if (!l || Math.hypot(x - l.x, y - l.y) >= 1) pts.push({ x, y, t: s.t, p: s.p })
  })
  // Catch up at the end, so the line finishes where the pointer let go
  const last = at(stroke[stroke.length - 1], stroke.length - 1)
  const l = pts[pts.length - 1]
  if (Math.hypot(last.x - l.x, last.y - l.y) >= 1) pts.push(last)

  const along = [0]
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  const total = along[along.length - 1]

  let pressure = 0.5
  let w = 0
  return pts.map((pt, i) => {
    if (pen) pressure = pt.p
    else {
      // Speed in px per ms over the last stretch: slow is like pressing, fast like a light touch
      const prev = pts[Math.max(0, i - 2)]
      const speed = Math.hypot(pt.x - prev.x, pt.y - prev.y) / Math.max(1, pt.t - prev.t)
      pressure += (1 - clamp(speed / 1.5, 0, 1) - pressure) * 0.35
    }
    const target = o.size * clamp(1 - o.thinning * (1 - pressure), 0.08, 1.6)
    w = i === 0 ? target : w + (target - w) * (1 - o.swell)
    let k = 1
    if (o.taperIn > 0) k *= easeOut(clamp(along[i] / o.taperIn, 0, 1))
    if (o.taperOut > 0) k *= easeOut(clamp((total - along[i]) / o.taperOut, 0, 1))
    return { x: pt.x, y: pt.y, w: w * Math.max(k, 0.02) }
  })
}

// The outline around the points: each side offset by half the width, curved through midpoints, round ends
export function penPath(stroke, o = PEN) {
  if (!stroke?.length) return ''
  const pts = widths(stroke, o)
  if (pts.length === 1) {
    const { x, y, w } = pts[0]
    const r = Math.max(w / 2, 0.5)
    return `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(r * 2)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-r * 2)} 0Z`
  }
  const left = []
  const right = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = -(b.y - a.y) / len
    const ny = (b.x - a.x) / len
    left.push({ x: p.x + (nx * p.w) / 2, y: p.y + (ny * p.w) / 2 })
    right.push({ x: p.x - (nx * p.w) / 2, y: p.y - (ny * p.w) / 2 })
  })
  const curve = (side) => {
    let d = ''
    for (let i = 1; i < side.length - 1; i++) {
      const a = side[i]
      const b = side[i + 1]
      d += `Q${r1(a.x)} ${r1(a.y)} ${r1((a.x + b.x) / 2)} ${r1((a.y + b.y) / 2)}`
    }
    const e = side[side.length - 1]
    return `${d}L${r1(e.x)} ${r1(e.y)}`
  }
  const cap = (p, to) => {
    const r = r1(Math.max(p.w / 2, 0.1))
    return `A${r} ${r} 0 0 1 ${r1(to.x)} ${r1(to.y)}`
  }
  const back = right.slice().reverse()
  return `M${r1(left[0].x)} ${r1(left[0].y)}${curve(left)}${cap(pts[pts.length - 1], back[0])}${curve(back)}${cap(pts[0], left[0])}Z`
}
