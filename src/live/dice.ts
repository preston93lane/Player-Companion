/** How a player's dice look, and the one door every roll goes through to be thrown on screen. The 3D itself is in dice3d.ts, loaded only when it is wanted. */
export type Finish = 'solid' | 'metal' | 'marble' | 'gem'
export type Look = { die: string; num: string; edge: string; finish: Finish }
/** own holds the dice that look different from the rest, by size. on is missing until the player has chosen. */
export type DiceSet = Look & { own?: Record<string, Look>; glow: boolean; on?: boolean }
export type Thrown = { of: number; v: number; out?: boolean }   // out marks a die that does not count, such as the lower one with Advantage

export const FINISHES: [Finish, string][] = [['solid', 'Solid'], ['metal', 'Metal'], ['marble', 'Marble'], ['gem', 'Gem']]
/** The dice that can each have a look of their own. Odd sizes borrow from the one they are shaped most like. */
export const DICE = [4, 6, 8, 10, 12, 20]
export const READY: (Look & { name: string })[] = [
  { name: 'Black and gold', die: '#15141b', num: '#e8c46a', edge: '#c9a24c', finish: 'solid' },
  { name: 'Dragon’s hoard', die: '#d9a52e', num: '#2a1204', edge: '#ffe08a', finish: 'metal' },
  { name: 'Arcane', die: '#4b2a8f', num: '#f3e9ff', edge: '#b79df2', finish: 'marble' },
  { name: 'Frost', die: '#1670cc', num: '#ffffff', edge: '#d5f1ff', finish: 'gem' },
  { name: 'Emberheart', die: '#d4200f', num: '#fff0c4', edge: '#ffb35c', finish: 'gem' },
  { name: 'Knight’s steel', die: '#aeb6c2', num: '#10131a', edge: '#eef2f8', finish: 'metal' },
  { name: 'Old bone', die: '#e6dbc0', num: '#3b2413', edge: '#a88b5c', finish: 'marble' },
  { name: 'Deep forest', die: '#14523a', num: '#e9f3d2', edge: '#7fc08a', finish: 'solid' },
]
export const PLAIN: DiceSet = { die: READY[0].die, num: READY[0].num, edge: READY[0].edge, finish: READY[0].finish, glow: true }

const color = (v: unknown, or: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : or
const look = (x: Partial<Look> | undefined, or: Look): Look => ({ die: color(x?.die, or.die), num: color(x?.num, or.num), edge: color(x?.edge, or.edge), finish: FINISHES.some(f => f[0] === x?.finish) ? x!.finish! : or.finish })
/** Reads what was saved with the character. Anything unreadable falls back to black and gold. */
export function readDiceSet(t: unknown): DiceSet {
  try {
    const x = typeof t === 'string' ? JSON.parse(t) : null; if (!x || typeof x !== 'object') return PLAIN
    const all = look(x, PLAIN), own = Object.fromEntries(DICE.filter(d => x.own?.[d]).map(d => [d, look(x.own[d], all)]))
    return { ...all, ...(Object.keys(own).length ? { own } : {}), glow: x.glow !== false, ...(typeof x.on === 'boolean' ? { on: x.on } : {}) }
  } catch { return PLAIN }
}
const DM = 'player-companion.dm-dice'
/** The DM has no character to keep a look with, so this computer remembers theirs. */
export const dmDice = () => { try { return readDiceSet(localStorage.getItem(DM)) } catch { return PLAIN } }
export const saveDmDice = (s: DiceSet) => { try { localStorage.setItem(DM, JSON.stringify(s)) } catch { /* they last until this page closes */ } }
/** Two d20s when there is Advantage or Disadvantage, with the one that doesn't count marked, or else just the first. */
export const d20s = (two: number[], way: number): Thrown[] => way ? two.map((v, i) => ({ of: 20, v, out: i !== two.indexOf(way > 0 ? Math.max(...two) : Math.min(...two)) })) : [{ of: 20, v: two[0] }]
/** Which of the six usual dice a size is closest to. */
export const kin = (of: number) => DICE.includes(of) ? of : of === 100 ? 10 : of < 4 ? 6 : of < 10 ? 10 : of < 16 ? 12 : 20
export const lookOf = (s: DiceSet, of: number): Look => s.own?.[kin(of)] ?? s
/** Whether the numbers stand out enough from the die to read across a table. */
export function readable({ die, num }: Look) {
  const light = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const [a, b] = [light(die), light(num)].sort((x, y) => y - x); return (a + .05) / (b + .05) >= 2.5
}
/** A phone set to reduce motion starts with the animation off, until its owner turns it on. */
export const moving = (s: DiceSet) => s.on ?? !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)

let mine: DiceSet = { ...PLAIN, on: false }, busy = false, skip: (() => void) | null = null
/** Whether a throw will be seen, or its numbers will just appear. */
export const throwing = () => moving(mine)
export const load3d = () => import('./dice3d')
/** Called with the player's own dice while their screen is open, and with nothing when it closes. */
export function setDice(s: DiceSet | null) { mine = s ?? { ...PLAIN, on: false }; if (s && moving(s)) void load3d().catch(() => undefined) }
/**
 * Throw dice that have already been rolled, then carry on. The numbers are settled before anything moves, so what is on screen never decides a roll.
 * With the animation off, or when a phone can't draw it, it carries on at once. False means it was a second tap and nothing will happen.
 */
export function toss(dice: Thrown[], then: () => void, as: DiceSet = mine): boolean {
  if (busy && !skip) return false   // a second tap before the first throw has appeared
  skip?.(); if (!dice.length || !moving(as)) { then(); return true }
  busy = true; let over = false
  const end = () => { if (over) return; over = true; busy = false; skip = null; then() }
  // A slow connection should not hold up a fight: if the 3D is not here soon, the number just shows.
  const late = setTimeout(end, 2500)
  load3d().then(m => { if (over) return; clearTimeout(late); return m.throwDice(dice, as, end).then(f => { if (!over) skip = f }) }).catch(() => { clearTimeout(late); end() })
  return true
}
