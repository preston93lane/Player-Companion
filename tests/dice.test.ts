import { expect, test } from 'vitest'
import { d20s, kin, lookOf, moving, PLAIN, readable, readDiceSet, READY, toss } from '../src/live/dice'
import { dot, pose, showing, solid, tumble, turn, unit } from '../src/live/dice-shapes'
import { afterRest } from '../src/live/Play'

const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 30]
const seeded = (s: number) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

test('every size the item editor offers has a fair shape with every number on it', () => {
  for (const of of SIZES) {
    const s = solid(of)!, n = new Map<number, number>(); s.labels.forEach(l => n.set(l, (n.get(l) ?? 0) + 1))
    expect([...n.keys()].sort((a, b) => a - b), `d${of}`).toEqual(Array.from({ length: of }, (_, i) => i + 1)); expect(new Set(n.values()).size, `d${of}`).toBe(1)
    const far = s.faces.map(f => dot(f.out, f.at)); expect(Math.max(...far) - Math.min(...far), `d${of}`).toBeLessThan(1e-6)
    if (of !== 4) s.faces.forEach((f, i) => { const j = s.faces.findIndex(g => dot(f.out, g.out) < -.999); expect(s.labels[i] + s.labels[j], `d${of}`).toBe(of + 1) })
  }
  expect(solid(6)!.faces).toHaveLength(6); expect(solid(20)!.faces).toHaveLength(20); expect(solid(7)!.faces).toHaveLength(14); expect(solid(30)!.faces).toHaveLength(30)
})
test('a thrown die always comes down on the number that was rolled, flat, upright and inside the screen', () => {
  const rnd = seeded(7)
  for (const of of SIZES) for (let v = 1; v <= of; v++) {
    const [a] = tumble([{ of, v }], 4.4, 7, rnd), s = solid(of)!, e = pose(a, 1e9), up = showing(s, e.q)
    expect(s.labels[up], `d${of} for ${v}`).toBe(v); expect(turn(e.q, s.corners ? unit(s.verts[up]) : s.faces[up].out)[1], `d${of} flat`).toBeGreaterThan(.9999)
    expect(Math.min(...s.verts.map(c => turn(e.q, c)[1])) * a.size + e.p[1], `d${of} on the table`).toBeCloseTo(0, 3)
    expect(Math.abs(e.p[0])).toBeLessThan(4.4); expect(Math.abs(e.p[2])).toBeLessThan(7)
    if (!s.corners) expect(-turn(e.q, s.faces[up].up)[2], `d${of} upright`).toBeGreaterThan(.95)
    expect(a.p.length / 60).toBeLessThan(3.4)
  }
})
test('a handful does not land in a heap', () => {
  const l = tumble(Array.from({ length: 12 }, (_, i) => ({ of: [6, 8, 20][i % 3], v: i % 6 + 1 })), 5.5, 9, seeded(3)), e = l.map(a => pose(a, 1e9).p)
  for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) expect(Math.hypot(e[i][0] - e[j][0], e[i][2] - e[j][2])).toBeGreaterThan(1.5)
})
test('even a full throw stays on the screen and shows every number asked for', () => {
  const rnd = seeded(11), ask = Array.from({ length: 24 }, (_, i) => ({ of: [6, 20, 10, 4][i % 4], v: i % 4 + 1 }))
  for (let go = 0; go < 3; go++) tumble(ask, 4.6, 7.5, rnd).forEach((a, i) => { const e = pose(a, 1e9), s = solid(ask[i].of)!; expect(Math.abs(e.p[0])).toBeLessThan(4.6); expect(Math.abs(e.p[2])).toBeLessThan(7.5); expect(s.labels[showing(s, e.q)]).toBe(ask[i].v) })
})
test('saved dice are read back safely', () => {
  expect(readDiceSet(undefined)).toEqual(PLAIN); expect(readDiceSet('{nope')).toEqual(PLAIN); expect(readDiceSet('[]')).toEqual(PLAIN)
  const s = readDiceSet(JSON.stringify({ die: '#FF0000', num: 'url(x)', edge: 5, finish: 'gem', glow: false, on: false, own: { 20: { die: '#00ff00', finish: 'wood' }, 7: { die: '#123456' } } }))
  expect(s).toEqual({ die: '#ff0000', num: PLAIN.num, edge: PLAIN.edge, finish: 'gem', glow: false, on: false, own: { 20: { die: '#00ff00', num: PLAIN.num, edge: PLAIN.edge, finish: 'gem' } } })
  expect(lookOf(s, 20).die).toBe('#00ff00'); expect(lookOf(s, 6).die).toBe('#ff0000'); expect([3, 5, 7, 100, 14, 30].map(kin)).toEqual([6, 10, 10, 10, 12, 20])
  for (const r of READY) expect(readable(r), r.name).toBe(true)
  expect(readable({ ...PLAIN, num: '#222222' })).toBe(false)
})
test('dice survive a rest, and a roll with the animation off happens at once', () => {
  expect(afterRest({ dice: '{}', 'slot:1': 1 }, null, true)).toEqual({ dice: '{}' }); expect(afterRest({ dice: '{}' }, null, false).dice).toBe('{}')
  expect(moving({ ...PLAIN, on: false })).toBe(false); let n = 0; toss([{ of: 20, v: 3 }], () => { n++ }); expect(n).toBe(1)
})
test('the d20 that does not count is marked, and equal ones leave exactly one standing', () => {
  expect(d20s([4, 17], 0)).toEqual([{ of: 20, v: 4 }]); expect(d20s([4, 17], 1).map(x => x.out)).toEqual([true, false]); expect(d20s([4, 17], -1).map(x => x.out)).toEqual([false, true]); expect(d20s([9, 9], 1).map(x => x.out)).toEqual([false, true])
})
