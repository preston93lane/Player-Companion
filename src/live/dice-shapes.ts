/** The solids dice are made of, and how they tumble. Plain numbers with no drawing, so it can be tested. */
export type V = [number, number, number]
export type Q = [number, number, number, number]   // x y z w
export type Face = { at: V; out: V; up: V; ring: number[]; reach: number }   // ring goes round counter-clockwise, reach is the distance from the middle to the nearest side
export type Solid = { verts: V[]; faces: Face[]; labels: number[]; corners: boolean }   // corners: a d4 is read at the corner that ends up on top, so its labels belong to corners

export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V) => Math.sqrt(dot(a, a))
export const unit = (a: V): V => mul(a, 1 / (len(a) || 1))
export const qmul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const turn = (q: Q, v: V): V => { const u: V = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, t, q[3]), cross(u, t)) }
const qunit = (q: Q): Q => { const n = Math.hypot(...q) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n] }
export const spin = (axis: V, angle: number): Q => { const a = unit(axis), s = Math.sin(angle / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(angle / 2)] }
/** The turn that carries one pair of directions at right angles onto another. */
function frame(n: V, t: V, n2: V, t2: V): Q {
  const c = cross(n, n2), d = dot(n, n2), a: Q = d < -.99999 ? spin(t, Math.PI) : qunit([...c, 1 + d] as Q), s = turn(a, t)
  return qunit(qmul(spin(n2, Math.atan2(dot(cross(s, t2), n2), dot(s, t2))), a))
}

const PHI = (1 + Math.sqrt(5)) / 2
const signs = (l: V[]) => { const out: V[] = []; for (const [x, y, z] of l) for (const a of x ? [1, -1] : [1]) for (const b of y ? [1, -1] : [1]) for (const c of z ? [1, -1] : [1]) out.push([x * a, y * b, z * c]); return out }
const round3 = ([a, b, c]: V): V[] => [[a, b, c], [b, c, a], [c, a, b]]
const ICOSA = signs(round3([0, 1, PHI])), DODECA = signs([[1, 1, 1], ...round3([0, PHI, 1 / PHI])])
/** A ring of k kites above and k below, like a d10. k is odd, so there is always a side facing straight up. */
const kites = (k: number, tall: number): V[] => { const h = tall * Math.tan(Math.PI / 2 / k) ** 2; return [[0, tall, 0], [0, -tall, 0], ...Array.from({ length: 2 * k }, (_, i): V => [Math.cos(Math.PI * i / k), i % 2 ? h : -h, Math.sin(Math.PI * i / k)])] }
/** Two pyramids base to base, like a d8. k is even, for the same reason. */
const spikes = (k: number): V[] => [[0, 1, 0], [0, -1, 0], ...Array.from({ length: k }, (_, i): V => [Math.cos(2 * Math.PI * i / k), 0, Math.sin(2 * Math.PI * i / k)])]

function faces(verts: V[], pole: boolean): Face[] {
  const out: Face[] = [], n = verts.length
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let o = unit(cross(add(verts[j], verts[i], -1), add(verts[k], verts[i], -1))); if (!len(o)) continue
    if (dot(o, verts[i]) < 0) o = mul(o, -1)
    const far = dot(o, verts[i]); if (out.some(f => dot(f.out, o) > .9999) || verts.some(v => dot(o, v) > far + 1e-6)) continue
    const on = verts.map((_, x) => x).filter(x => dot(o, verts[x]) > far - 1e-6), at = mul(on.reduce<V>((s, x) => add(s, verts[x]), [0, 0, 0]), 1 / on.length)
    const x = unit(add(verts[on[0]], at, -1)), y = cross(o, x), angle = (v: V) => { const d = add(v, at, -1); return Math.atan2(dot(d, y), dot(d, x)) }
    const ring = on.sort((a, b) => angle(verts[a]) - angle(verts[b]))
    const reach = Math.min(...ring.map((a, z) => { const p = verts[a], e = unit(add(verts[ring[(z + 1) % ring.length]], p, -1)), d = add(at, p, -1); return len(add(d, e, -dot(d, e))) }))
    const top = pole ? ring.find(r => r < 2)! : ring[0], up = ring.length === 4 && !pole ? add(mul(add(verts[ring[0]], verts[ring[1]]), .5), at, -1) : add(verts[top], at, -1)
    out.push({ at, out: o, up: unit(up), ring, reach })
  }
  return out
}
const made = new Map<number, Solid | null>()
/** The die with this many results. Sizes with no usual shape get twice the sides, each number on two of them. Null when there is no sensible shape. */
export function solid(of: number): Solid | null {
  if (made.has(of)) return made.get(of)!
  const n = of === 2 || of === 3 ? 6 : of % 2 ? of * 2 : of, k = n / 2
  const verts = of === 4 ? [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as V[] : n === 6 ? signs([[1, 1, 1]]) : n === 12 ? DODECA : n === 20 && of === 20 ? ICOSA : n === 30 && of === 30 ? [...ICOSA, ...DODECA] : of < 2 || of > 30 || k > 15 ? null : k % 2 ? kites(k, k === 5 ? 1.05 : .95) : spikes(k)
  if (!verts) { made.set(of, null); return null }
  const big = Math.max(...verts.map(len)), v = verts.map(x => mul(x, 1 / big)), f = faces(v, ![4, 6, 12, 20, 30].includes(n) || n === 20 && of !== 20 || n === 30 && of !== 30)
  let labels: number[]
  if (of === 4) labels = [1, 2, 3, 4]
  else {
    // Opposite sides add up to one more than the highest number, as on real dice, and neighbors are kept far apart.
    labels = Array(f.length).fill(0); let i = 0
    const m = f.length / 2, hop = [7, 5, 3, 1].find(x => m % x || x === 1)!
    f.forEach((a, x) => { if (labels[x]) return; const y = f.findIndex(b => dot(a.out, b.out) < -.999), v = of === 2 ? 1 : (i * hop) % m + 1; labels[x] = i % 2 ? of + 1 - v : v; labels[y] = of + 1 - labels[x]; i++ })
  }
  const s = { verts: v, faces: f, labels, corners: of === 4 }; made.set(of, s); return s
}

/** Turns that carry the solid onto itself and put the wanted number where the die came down. */
function swaps(s: Solid, down: number, want: number): Q[] {
  const out: Q[] = [], same = (q: Q) => s.verts.every(v => { const t = turn(q, v); return s.verts.some(w => len(add(t, w, -1)) < 1e-3) })
  s.labels.forEach((l, i) => {
    if (l !== want) return
    const n = s.corners ? unit(s.verts[i]) : s.faces[i].out, n2 = s.corners ? unit(s.verts[down]) : s.faces[down].out
    const flat = (v: V, o: V) => unit(add(v, o, -dot(v, o))), from = s.corners ? s.verts.filter((_, x) => x !== i) : s.faces[i].ring.map(r => add(s.verts[r], s.faces[i].at, -1)), to = s.corners ? s.verts.filter((_, x) => x !== down) : s.faces[down].ring.map(r => add(s.verts[r], s.faces[down].at, -1))
    for (const t of to) { const q = frame(n, flat(from[0], n), n2, flat(t, n2)); if (same(q)) out.push(q) }
  })
  return out
}
/** What a die shows once it has stopped: the label on the side, or for a d4 the corner, that points up. */
export function showing(s: Solid, q: Q) {
  const l = s.corners ? s.verts : s.faces.map(f => f.out); let best = 0, high = -Infinity
  l.forEach((v, i) => { const y = turn(q, v)[1]; if (y > high) { high = y; best = i } })
  return best
}
export type Path = { p: V[]; q: Q[]; fix: Q; yaw: number; size: number }   // fix turns the drawn die inside the tumbling one, and yaw straightens the number as it rolls
export const STEP = 1 / 60
const SUB = 4, G = 62, BOUNCE = .42, GRIP = .32
/** Radius of each die. They are not all drawn to one scale: a d4 is all corners, so it needs a little more. */
export const sizeOf = (of: number) => of === 4 ? 1.16 : of < 4 || of === 6 ? 1.12 : 1.06

/** Throw dice into a box 2w by 2h and work out the whole tumble. Each ends on the number asked for. */
export function tumble(dice: { of: number; v: number }[], w: number, h: number, rnd: () => number = Math.random): Path[] {
  const s = dice.map(d => solid(d.of)!), r = dice.map(d => sizeOf(d.of)), n = dice.length
  let best: { path: Path[]; bad: number } | null = null
  for (let go = 0; go < (n > 10 ? 2 : 8); go++) {
    const side = rnd() < .5 ? -1 : 1, p: V[] = [], v: V[] = [], q: Q[] = [], o: V[] = [], hist: { p: V; q: Q }[][] = [], row = Math.max(1, Math.round(Math.sqrt(n)))
    for (let i = 0; i < n; i++) {
      const a = i % row, b = Math.floor(i / row)
      p.push([side * (w * .55 + a * 1.6) + rnd() * .6, 3 + rnd() * 2 + (b % 2) * 2.2, h + 1.5 + b * 1.6 + rnd()])
      const at: V = [(rnd() * 1.3 - .65) * w - side * w * .1, 0, (rnd() * .9 - .5) * h], pace = 1.25 + rnd() * .5
      v.push([(at[0] - p[i][0]) * pace, -4 - rnd() * 4, (at[2] - p[i][2]) * pace])
      o.push([(rnd() - .5) * 26 - 14, (rnd() - .5) * 18, (rnd() - .5) * 26 + side * 10]); q.push(qunit([rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5])); hist.push([])
    }
    const dt = STEP / SUB; let still = 0, t = 0
    for (; t < 200 && still < 5; t++) {
      for (let k = 0; k < SUB; k++) {
        for (let i = 0; i < n; i++) {
          v[i] = add(v[i], [0, -G * dt, 0]); p[i] = add(p[i], v[i], dt)
          const m = len(o[i]); if (m > 1e-6) q[i] = qunit(qmul(spin(o[i], m * dt), q[i]))
          // Every corner that has reached the table pushes back, and rubs.
          const inv = 1 / (.34 * r[i] * r[i]); let deep = 0, touch = 0
          for (const c of s[i].verts) {
            const a = mul(turn(q[i], c), r[i]), y = p[i][1] + a[1]; if (y > 0) continue
            deep = Math.min(deep, y); touch++
            const u = add(v[i], cross(o[i], a)); if (u[1] >= 0) continue
            const nn = cross(a, [0, 1, 0]), j = -u[1] * (1 + (u[1] < -2.2 ? BOUNCE : 0)) / (1 + dot(nn, nn) * inv)
            v[i] = add(v[i], [0, j, 0]); o[i] = add(o[i], nn, j * inv)
            const slide: V = [u[0], 0, u[2]], sp = len(slide); if (sp < 1e-4) continue
            const d = mul(slide, -1 / sp), dn = cross(a, d), f = Math.min(GRIP * j, sp / (1 + dot(dn, dn) * inv)); v[i] = add(v[i], d, f); o[i] = add(o[i], dn, f * inv)
          }
          if (deep < 0) p[i] = add(p[i], [0, -deep * .6, 0])
          if (touch) { o[i] = mul(o[i], .992); v[i] = [v[i][0] * .994, v[i][1], v[i][2] * .994] }
          for (const [x, lim] of [[0, w - r[i]], [2, h - r[i]]] as const) if (Math.abs(p[i][x]) > lim && p[i][x] * v[i][x] > 0) { v[i][x] *= -.5; o[i] = mul(o[i], .8) }
            else if (t > 30 && Math.abs(p[i][x]) > lim) v[i][x] -= Math.sign(p[i][x]) * 70 * dt   // one that stalled on its way in is drawn onto the table
        }
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const d = add(p[i], p[j], -1), gap = len(d), need = (r[i] + r[j]) * .94; if (gap >= need || !gap) continue
          const c = mul(d, 1 / gap), into = dot(add(v[i], v[j], -1), c); p[i] = add(p[i], c, (need - gap) * .25); p[j] = add(p[j], c, (gap - need) * .25)
          if (into < 0) { v[i] = add(v[i], c, -into * .7); v[j] = add(v[j], c, into * .7) }
        }
      }
      let calm = true
      for (let i = 0; i < n; i++) { hist[i].push({ p: p[i], q: q[i] }); if (len(v[i]) > .5 || len(o[i]) > .7) calm = false }
      still = calm ? still + 1 : 0
    }
    // Lay each die exactly flat, and choose the way round that leaves its number closest to upright.
    let bad = 0
    const path = dice.map((d, i): Path => {
      const top = showing(s[i], q[i]), face = turn(q[i], s[i].corners ? unit(s[i].verts[top]) : s[i].faces[top].out), lean = Math.acos(Math.min(1, face[1]))
      if (lean > .16) bad += 1
      if (Math.abs(p[i][0]) > w - r[i] * .8 || Math.abs(p[i][2]) > h - r[i] * .8) bad += 1
      const level = lean > 1e-4 ? spin(cross(face, [0, 1, 0]), lean) : [0, 0, 0, 1] as Q, last = qmul(level, q[i]), rest = -Math.min(...s[i].verts.map(c => turn(last, c)[1])) * r[i]
      let fix: Q = [0, 0, 0, 1], yaw = Infinity
      for (const f of swaps(s[i], top, d.v)) {
        const q2 = qmul(last, f), a = s[i].corners ? 0 : s[i].faces.findIndex((_, x) => s[i].labels[x] === d.v && turn(q2, s[i].faces[x].out)[1] > .99)
        // A d4 is read off its near side, so that side turns to face the reader. The rest are read from above.
        const u = s[i].corners ? s[i].faces.map(z => turn(q2, z.out)).filter(z => z[1] > 0).reduce((m, z) => z[2] > m[2] ? z : m, [0, 0, -9] as V) : turn(q2, s[i].faces[a].up)
        const y = s[i].corners ? Math.atan2(-u[0], u[2]) : Math.atan2(u[0], -u[2]); if (Math.abs(y) < Math.abs(yaw)) { yaw = y; fix = f }
      }
      const end = hist[i].length, ease = Math.min(10, end)
      hist[i].forEach((z, x) => { const k = Math.max(0, (x - end + ease + 1) / ease); if (k && lean > 1e-4) z.q = qmul(spin(cross(face, [0, 1, 0]), lean * k), z.q); if (k) z.p = [z.p[0], z.p[1] + (rest - p[i][1]) * k, z.p[2]] })
      return { p: hist[i].map(z => z.p), q: hist[i].map(z => z.q), fix, yaw: yaw + (rnd() - .5) * .3, size: r[i] }
    })
    if (!best || bad < best.bad) best = { path, bad }
    if (!bad) break
  }
  return best!.path
}
/** Where a die is and how it is turned at a moment of its throw, with the number's straightening worked in. */
export function pose(a: Path, at: number): { p: V; q: Q } {
  const last = a.p.length - 1, x = Math.min(last, Math.max(0, at)), i = Math.floor(x), j = Math.min(last, i + 1), k = x - i, near = a.q[i].reduce((s, v, z) => s + v * a.q[j][z], 0) < 0 ? -1 : 1
  const q = qunit(a.q[i].map((v, z) => v * (1 - k) + near * a.q[j][z] * k) as Q), m = x / last, soft = m * m * (3 - 2 * m)
  return { p: add(mul(a.p[i], 1 - k), a.p[j], k), q: qmul(qmul(spin([0, 1, 0], a.yaw * soft), q), a.fix) }
}
