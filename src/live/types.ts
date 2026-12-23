import type { Character } from '../rules/character'
/** An item as it sits in a bag, a shop or the library. Everything here may be read by players. */
export type Item = {
  id?: string; name: string; kind: string; text?: string; revealed?: string
  rarity?: string; att?: boolean; cp?: number; wt?: number
  base?: string                    // the SRD weapon or armor it counts as
  bonus?: number                   // to attack and damage, or to AC for armor and shields
  ac?: number; saves?: number; bare?: boolean   // worn magic such as a Ring of Protection; bare means only without armor or a shield
  more?: string                    // extra dice on a hit, such as "2d6 fire"
}
export type DmNotes = { hidden?: string; rules?: string; value?: string; where?: string; holder?: string; quest?: string; section?: string; source?: string; mon?: Monster }
export type LibItem = { id: string; data: Item; dm: DmNotes }
export type Held = { id: string; player: string | null; item?: string | null; data: Item; qty: number; worn: boolean; attuned: boolean; note: string }
export type Counter = { n: string; max: number; u: number; rest: 'short' | 'long' }
export type Turn = { action?: boolean; bonus?: boolean; reaction?: boolean; move?: number }
export type Used = Record<string, unknown> & { turn?: Turn; own?: Counter[] }
/** Other players only arrive with the first few fields. */
export type Player = {
  id: string; name: string; line: string; hp: number; max_hp: number; temp: number; conditions: string[]
  code?: string; ac?: number; init_bonus?: number; pp?: number; speed?: number; cp?: number; used?: Used; deaths?: { ok: number; bad: number }; sheet?: Character | null; seen_at?: string | null
}
export type Stock = { id: string; item?: string | null; data: Item; price: number; qty: number | null }
export type Shop = { id: string; name: string; blurb: string; open: boolean; stock: Stock[] }
export type Foe = {
  id: string; kind: 'monster' | 'player' | 'lair'; player_id: string | null; name: string; init: number | null; conditions: string[]
  state?: '' | 'down' | 'bloodied' | 'hurt' | 'fresh'      // what players get instead of hit points
  alias?: string; hidden?: boolean; ac?: number; max_hp?: number; hp?: number; temp?: number; init_bonus?: number; notes?: string; ref?: string; data?: Monster | null
}
export type LogLine = { id: number; at: string; player: string | null; kind: string; text: string }
export type Saved = { id: string; name: string; foes: Partial<Foe>[] }
export type State = {
  role: 'dm' | 'player'; campaign: string; selfServe: boolean; newCode?: string; topic: string; rev: number; libRev: number; me: string | null; now: string; round: number; turn: string | null; fighting: boolean
  players: Player[]; inv: Held[]; shops: Shop[]; foes: Foe[]; log: LogLine[]; saved?: Saved[]; library?: LibItem[]
}
export type Line = [name: string, text: string]
export type Monster = {
  id: string; name: string; size?: string; type?: string; align?: string; ac: number; hp: number; hd?: string; speed?: string; cr?: number; init?: number; ab?: number[]
  save?: Record<string, number>; skill?: Record<string, number>; vuln?: string; res?: string; imm?: string; sense?: string; lang?: string; src?: string; notes?: string
  traits?: Line[]; actions?: Line[]; bonus?: Line[]; reactions?: Line[]; legendary?: Line[]
}
/** Sends one change. Resolves to false, with the reason already on screen, when the table says no. */
export type Act = (act: string, a?: object, undo?: { text: string; act: string; a: object }) => Promise<boolean>
