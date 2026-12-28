import type { Ab } from './meta'
export type Scores = Record<Ab, number>
export type Entry = { name: string; text: string; uses?: number }
/** One thing worn or held. `id` is an SRD weapon or armor. `bonus` is a magic weapon's or armor's plus; `ac` and `saves` are for things like a Ring of Protection. */
export type Worn = { id?: string; name?: string; dice?: string; grip?: 1 | 2; bonus?: number; ac?: number; saves?: number }
/** Everything the player decided. Every number on the sheet is worked out from this. */
export type Character = {
  id: string; name: string; classId: string; level: number
  species: string; background: string
  method: 'array' | 'buy' | 'typed'; base: Scores
  picks: Record<string, string[]>                // `dm:allow` lists skills, languages, spells and trait ids the DM let in outside the usual rules
  notes: Record<string, Entry[]>                 // content typed in from the player's own books
  own: { species: string; speed: number; traits: string[]; background: string }
  hp: Record<number, number>                     // what each level's hit die gave; missing means the full die, our table's rule
  gear: { classPack: number; bgPack: number; extra: string[]; equipped?: Worn[] }     // equipped: missing means our suggestion, empty means nothing
  before?: string                                // the character as it was before the last level up
}
export const blank = (): Character => ({
  id: Math.random().toString(36).slice(2, 10), name: '', classId: '', level: 1, species: '', background: '', method: 'array',
  base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, picks: {}, notes: {},
  own: { species: '', speed: 30, traits: [], background: '' }, hp: {}, gear: { classPack: 0, bgPack: 0, extra: [] },
})
