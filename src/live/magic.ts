import { WEAPON } from '../rules/data'
import { canWear } from './items'
import type { Coat, Held, Item, Used } from './types'

/** Magic works once attuned, if it asks for that, and while worn or in hand, if it is something you can put on. */
export const working = (h: Held) => (!h.data.att || h.attuned) && (h.worn || !canWear(h.data))
/** One-tap Advantage that items and drinks give on a kind of roll, such as "Against fire (Safety Goggles)". */
export function itemVs(bag: Held[], used: Used | undefined, on: 'save' | 'check' | 'init'): string[] {
  const from = bag.filter(working).flatMap(h => (h.data.fx?.vs ?? []).filter(v => v.on === on).map(v => `${v.label} (${h.data.name})`))
  return [...from, ...drunk(used).filter(d => d.on === on).map(d => `${d.label} (${d.name})`)]
}
type Drunk = { on: 'save' | 'check' | 'init'; label: string; name: string }
export const drunk = (used: Used | undefined): Drunk[] => read<Drunk[]>(used?.drunk, [])
/** What an item puts on a weapon. The DM sets it, and Basic Poison says it in its own rules text. */
export function coatOf(i: Item): Coat | undefined {
  if (i.fx?.coat) return i.fx.coat
  const t = i.text ?? '', m = !isArm(i) && /\bcoat one weapon\b/i.test(t) && t.match(/\bextra (\d+d\d+) (\w+) damage/i)
  return m ? { dice: m[1], type: m[2].toLowerCase(), ...(/piercing or slashing/i.test(t) ? { edged: true } : {}) } : undefined
}
const isArm = (i: Item) => WEAPON.has(i.base ?? '')
export const takesCoat = (k: Coat, w: Item) => isArm(w) && (!k.edged || /piercing|slashing/i.test(WEAPON.get(w.base!)!.type))
export const coatKey = (h: Pick<Held, 'id'>) => `coat:${h.id}`
export const doseKey = (h: Pick<Held, 'id'>) => `dose:${h.id}`
export type OnWeapon = Coat & { name: string }
/** What a weapon is coated with right now. */
export const coatOn = (h: Pick<Held, 'id'>, used: Used | undefined) => read<OnWeapon | null>(used?.[coatKey(h)], null)
/** How many more times this can be put on a weapon, counting the one already opened. */
export const dosesLeft = (h: Held, used: Used | undefined) => Math.max(0, h.qty * (coatOf(h.data)?.doses ?? 1) - Number(used?.[doseKey(h)] ?? 0))
/** What is left on the weapon after a hit, ready to save. null means it is used up. */
export const coatAfter = (k: OnWeapon): string | null => k.lasts ? JSON.stringify(k) : (k.hits ?? 1) > 1 ? JSON.stringify({ ...k, hits: k.hits! - 1 }) : null
export const lastsFor = (k: Coat) => k.lasts ? 'every hit until you rest' : (k.hits ?? 1) > 1 ? `your next ${k.hits} hits` : 'your next hit'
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
export const shows = (i: Item) => !!(i.fx || i.curse || coatOf(i))
/** A plain line for each thing an item does by itself. */
export function says(fx: NonNullable<Item['fx']>): string[] {
  const out = (fx.hit ?? []).map(h => `+${h.dice} ${h.type} damage on a hit${h.beat ? ` when you beat their AC by ${h.beat} or more` : ''}${h.save ? ` if they fail a DC ${h.save.dc} ${h.save.ab.toUpperCase()} save` : ''}. It applies itself.`)
  if (fx.coat) out.push(`Goes on a weapon: +${fx.coat.dice} ${fx.coat.type} damage on ${fx.coat.lasts ? 'every hit until a rest' : (fx.coat.hits ?? 1) > 1 ? `the next ${fx.coat.hits} hits` : 'the next hit'}${fx.coat.save ? `, unless they pass a DC ${fx.coat.save.dc} ${fx.coat.save.ab.toUpperCase()} save` : ''}.${fx.coat.doses ? ` Each one is enough for ${fx.coat.doses} uses.` : ''}`)
  return [...out, ...(fx.vs ?? []).map(v => `Advantage: ${v.label}.`), ...(fx.note ? [fx.note] : [])]
}
