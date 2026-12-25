// How a subclass from one of the books is written down. The words in these files are our own short summaries. Do not paste book text into them.
import type { ClassData } from '../data'
import type { Ab } from '../meta'
/** What a number can depend on: level, proficiency bonus, and an ability modifier that is never less than 1. */
export type At = { L: number; p: number; M: (a: Ab) => number }
export type Back = 'long' | 'short' | 'one'                       // one: one use back on a short rest, all on a long rest
export type Uses = { name?: string | ((x: At) => string); n: number | ((x: At) => number); back: Back; what?: string; from?: number }
export type Power = { lv: number; name: string; line: string; text: string; uses?: Uses; spends?: string; cost?: number }
export type Book = {
  cls: string; id: string; name: string; about: string; powers: Power[]
  spells?: Record<number, string>                                 // always ready, by level
  free?: Record<string, (x: At) => number>                        // ready spells with free casts each long rest
  pools?: Uses[]                                                  // dice or points several powers share
  hits?: (x: At) => { label: string; dice: string; fist?: boolean }[]   // extra damage offered on a weapon hit, or an unarmed one
  casts?: Ab                                                      // a third-caster, such as the Eldritch Knight
  tools?: string[]
  spellAb?: Ab                                                    // what powers its spells when the class has none of its own
  save?: { lv: number; ab: Ab; alt: Ab[] }                         // a trained save, or another if it already was
  bare?: { ab: Ab; label: string; shield: boolean }               // Armor Class with no armor on
  trains?: Train[]                                                // armor and weapons it teaches
  asks?: Ask[]                                                    // questions with a fixed list of answers
  skills?: { key: string; lv: number; title: string; help: string; count: number; from: string[]; rec: string[]; expert?: boolean }[]
  learns?: { key: string; lv: number; title: string; help: string; count: number; list: string; level: number; rec: string[] }[]      // spells of the player's choice
  grants?: (got: (k: string) => string[], L: number) => string[]             // spells that depend on an answer
  knows?: string[]; masters?: string[]                             // skills it trains, and skills whose bonus counts twice
  init?: { ab?: Ab; prof?: boolean; lv?: number; label: string }  // added to Initiative
  pace?: { lv: number; n: number; label: string }                 // added to Speed
  plate?: { lv: number; n: number; label: string }                // added to Armor Class in heavy armor
  lists?: string[]                                                // classes whose spells it can pick from as well as its own
  styles?: { lv: number; from: string[] }                         // a fighting style, from a short list
  many?: Many[]                                                   // picks that add up over the levels, such as runes
  arms?: (x: At, got: (k: string) => string[]) => Arm[]           // weapons that come from the subclass itself
}
/** `blade` is every martial melee weapon that is neither heavy nor two-handed. */
export type Train = 'light' | 'medium' | 'heavy' | 'shield' | 'martial' | 'martial-ranged' | 'blade'
export type Ask = { key: string; lv: number; title: string; help: string; rec: string[]; opts: [id: string, name: string, line: string][] }
/** `lvs` is how many to pick at each level. An option can need a level of its own. */
export type Many = { key: string; lvs: Record<number, number>; title: string; help: string; rec: string[]; each?: Uses; opts: [id: string, name: string, line: string, text: string, lv?: number][] }
export type Arm = { id: string; ab: Ab; dice: string; plus?: number; note?: string; mastery?: string }
export const slugify = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const p = (lv: number, name: string, line: string, text: string, more: Partial<Power> = {}): Power => ({ lv, name, line, text, ...more })
export const asClass = (b: Book): ClassData['subclass'] => ({ id: b.id, name: b.name, text: b.about, features: b.powers.map(f => ({ id: `${b.id}_${slugify(f.name)}`, name: f.name, levels: [f.lv], text: f.text })) })
/** Dice that grow with level, shared by the Psi Warrior and the Soulknife. */
export const psiDie = (L: number) => L >= 17 ? 12 : L >= 11 ? 10 : L >= 5 ? 8 : 6
export const psiDice = (L: number) => L >= 17 ? 12 : L >= 13 ? 10 : L >= 9 ? 8 : L >= 5 ? 6 : 4
