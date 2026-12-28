import { canWear } from './items'
import type { Held, Item, Used } from './types'

/** Magic works once attuned, if it asks for that, and while worn or in hand, if it is something you can put on. */
export const working = (h: Held) => (!h.data.att || h.attuned) && (h.worn || !canWear(h.data))
/** One-tap Advantage that items and drinks give on a kind of roll, such as "Against fire (Safety Goggles)". */
export function itemVs(bag: Held[], used: Used | undefined, on: 'save' | 'check' | 'init'): string[] {
  const from = bag.filter(working).flatMap(h => (h.data.fx?.vs ?? []).filter(v => v.on === on).map(v => `${v.label} (${h.data.name})`))
  return [...from, ...drunk(used).filter(d => d.on === on).map(d => `${d.label} (${d.name})`)]
}
type Drunk = { on: 'save' | 'check' | 'init'; label: string; name: string }
export const drunk = (used: Used | undefined): Drunk[] => read<Drunk[]>(used?.drunk, [])
export const coating = (used: Used | undefined) => read<{ name: string; dice: string; type: string; lasts?: boolean } | null>(used?.coat, null)
function read<T>(v: unknown, or: T): T { try { return typeof v === 'string' ? JSON.parse(v) : or } catch { return or } }
export const usesKey = (h: Held) => `item:${h.id}:${h.data.fx?.uses?.rest ?? 'long'}`
export const swapKey = (h: Held) => `swap:${h.id}`
/** How many hands the player last put on a versatile weapon. */
export const gripKey = (h: Held) => `grip:${h.id}`
/** The bag as it stands now: a weapon whose die has changed carries its other one, and a versatile one is held the way the player chose. */
export const swapped = (bag: Held[], used: Used | undefined) => bag.map(h => { const grip = used?.[gripKey(h)], x = grip === 1 || grip === 2 ? { ...h, grip: grip as 1 | 2 } : h
  return h.data.swap && used?.[swapKey(h)] ? { ...x, data: { ...h.data, dice: h.data.swap.dice } } : x })
/** Whether the other die is in force after this attack. */
export function swapAfter(on: NonNullable<Item['swap']>['on'], now: boolean, landed: boolean, nat: number | undefined): boolean {
  if (on === 'hitmiss') return landed
  return on === 'attack' || (on === 'hit' && landed) || (on === 'miss' && !landed) || (on === 'nat1' && nat === 1) || (on === 'nat20' && nat === 20) ? !now : now
}
export const attunable = (bag: Held[]) => bag.filter(h => h.data.att && !h.attuned)
/** Whether there is anything for the Play screen to show about this item. */
export const shows = (i: Item) => !!(i.fx || i.curse)
/** A plain line for each thing an item does by itself. */
export function says(fx: NonNullable<Item['fx']>): string[] {
  const out = (fx.hit ?? []).map(h => `+${h.dice} ${h.type} damage on a hit${h.beat ? ` when you beat their AC by ${h.beat} or more` : ''}${h.save ? ` if they fail a DC ${h.save.dc} ${h.save.ab.toUpperCase()} save` : ''}. It applies itself.`)
  return [...out, ...(fx.vs ?? []).map(v => `Advantage: ${v.label}.`), ...(fx.note ? [fx.note] : [])]
}
