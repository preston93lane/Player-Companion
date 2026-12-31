import type { Character } from '../rules/character'
import type { Guard, Part } from './harm'
/** An item as it sits in a bag, a shop or the library. Everything here may be read by players. */
export type Item = {
  id?: string; name: string; kind: string; text?: string; revealed?: string
  rarity?: string; att?: boolean; cp?: number; wt?: number
  base?: string                    // the SRD weapon or armor it counts as
  bonus?: number                   // to attack and damage, or to AC for armor and shields
  ac?: number; saves?: number; bare?: boolean   // worn magic such as a Ring of Protection; bare means only without armor or a shield
  dice?: string                    // a weapon's own damage dice, when not the usual ones for its base
  swap?: { dice: string; on: 'hit' | 'miss' | 'nat1' | 'nat20' | 'attack' | 'hitmiss' }   // a damage die that changes during play
  more?: string                    // extra dice on a hit, such as "2d6 fire"
  fx?: ItemFx                      // what it does by itself, when players know
  curse?: string                   // set once a curse has shown itself
}
/** One thing an item with uses can do. With atk, dmg or save it opens a roll. */
export type ItemAct = { name: string; cost?: number; atk?: boolean; dmg?: string; save?: { ab: string; dc: number; half: boolean }; hurt?: string; note?: string }
/** hits: how many hits it is good for, 1 when left out. lasts: every hit until the next rest instead. doses: how many times one of the item can be put on. edged: only for piercing and slashing weapons. */
export type Coat = { dice: string; type: string; hits?: number; lasts?: boolean; doses?: number; save?: { ab: string; dc: number }; edged?: boolean }
export type ItemFx = {
  hit?: { dice: string; type: string; beat?: number; save?: { ab: string; dc: number } }[]
  vs?: { on: 'save' | 'check' | 'init'; label: string }[]
  uses?: { n: number; rest: 'short' | 'long'; label?: string; acts?: ItemAct[] }
  note?: string
  drink?: { on: 'save' | 'check' | 'init'; label: string }[]
  coat?: Coat                      // it goes on a weapon, such as a poison or a blade oil
  keepConc?: boolean               // one use keeps a spell you would have lost
}
/** real is the true name of an item that players know by another one. Their name for it is the item's own name. */
export type DmNotes = { real?: string; hidden?: string; rules?: string; value?: string; fx?: ItemFx; curse?: { text?: string; stuck?: boolean; nat1?: { dice: string; type: string; unattune?: boolean } }; where?: string; holder?: string; quest?: string; section?: string; source?: string; mon?: Monster }
export type LibItem = { id: string; data: Item; dm: DmNotes }
export type Held = { id: string; player: string | null; item?: string | null; data: Item; qty: number; worn: boolean; attuned: boolean; note: string; grip?: 1 | 2 }   // grip is filled in on the player’s own screen, from what they last chose
/** free marks a spell cast without a slot; sk is its spell and src where it comes from. */
export type Counter = { n: string; max: number; u: number; rest: 'short' | 'long'; free?: boolean; sk?: string; src?: string }
/** What a paper sheet holds beyond the basics. The DM writes it, and only its own player reads it. */
export type Extra = { away?: boolean; party?: string; sc?: Record<string, number>; pi?: number; pv?: number; sdc?: number; spells?: string[]; mans?: { name: string; desc: string }[]; traits?: { name: string; note: string }[] }
export type LootTier = 'pocket' | 'salvage' | 'minor' | 'major'
export type Find = { v: LootTier; t: string; n: string; keep: boolean; used: boolean }
export type LootScene = { name: string; scene: string; kind: string; tier: string; items: Find[] }
/** atk counts the attacks made with this turn's action. on lists what else was done and with what, such as "dodge:action". ready is what a readied action is waiting for. */
export type Turn = { action?: boolean; bonus?: boolean; reaction?: boolean; move?: number; atk?: number; on?: string[]; ready?: string }
/** insp is Heroic Inspiration: either you have it or you don't. */
export type Used = Record<string, unknown> & { turn?: Turn; own?: Counter[]; insp?: boolean }
/** Other players only arrive with the first few fields. */
export type Player = {
  id: string; name: string; line: string; hp: number; max_hp: number; temp: number; conditions: string[]
  code?: string; ac?: number; init_bonus?: number; pp?: number; speed?: number; cp?: number; used?: Used; deaths?: { ok: number; bad: number }; sheet?: Character | null; extra?: Extra; seen_at?: string | null
}
export type Stock = { id: string; item?: string | null; data: Item; price: number; qty: number | null; hidden: boolean }
export type Shop = { id: string; name: string; blurb: string; open: boolean; pays: [common: number, uncommon: number, rare: number]; offers: boolean; cash?: number | null; purse?: number | null; stock: Stock[] }
export type Foe = {
  id: string; kind: 'monster' | 'player' | 'lair'; player_id: string | null; name: string; init: number | null; conditions: string[]
  state?: '' | 'down' | 'bloodied' | 'hurt' | 'fresh'      // what players get instead of hit points
  alias?: string; hidden?: boolean; ac?: number; max_hp?: number; hp?: number; temp?: number; init_bonus?: number; roll?: number | null; notes?: string; ref?: string; data?: Monster | null; guard?: Guard | null
}
/** What the DM's screen needs to change or finish something a log line records. Players never receive it. */
export type LogData = {
  hit?: { to: string; player: boolean; name: string; n: number; from?: string | null; dhp?: number; fight?: boolean }
  miss?: { to: string; from?: string | null; heal?: boolean }
  ask?: { ab: string; dc: number; by: number; half: boolean; what: string; to: string[]; parts?: Part[] }; done?: boolean
  recap?: { rounds: number; players: { id: string; name: string; dealt: number; biggest: number; healed: number; taken: number; hp?: number; max_hp?: number }[]; foes?: { id: string; name: string; hp: number; max_hp: number }[] }
  undone?: boolean                 // the DM took this hit back
}
export type LogLine = { id: number; at: string; player: string | null; kind: string; text: string; data?: LogData | null }
/** A line as the export gets it, with the round and whose turn it was. Fights from before the app noted those have neither. */
export type FightLine = LogLine & { round?: number | null; turn?: string | null }
export type Saved = { id: string; name: string; foes: Partial<Foe>[] }
/** The area attack lying on the 3D map this turn. who holds player ids and creature ids. */
export type Area = { id: string; shape: 'circle' | 'cone' | 'line' | 'square' | 'area'; feet: number; who: string[] }
export type PackRow = { item?: string; data?: Item; qty: number }
export type Pack = { id: string; name: string; cp: number; items: PackRow[] }
export type State = {
  role: 'dm' | 'player'; campaign: string; selfServe: boolean; newCode?: string; topic: string; rev: number; libRev: number; me: string | null; now: string; round: number; turn: string | null; fighting: boolean
  players: Player[]; inv: Held[]; shops: Shop[]; foes: Foe[]; log: LogLine[]; area?: Area | null; map?: { on: boolean; seen: string | null }; mapKey?: string; cleared?: number; saved?: Saved[]; packs?: Pack[]; loot?: Record<string, LootScene>; library?: LibItem[]
}
/** One backup in the DM's list: what is in it, without the backup itself. */
export type Backup = { id: string; at: string; why: 'daily' | 'fight' | 'asked' | 'restore'; fighting: boolean; items: number; shops: number; foes: number; players: { id: string; name: string; line: string; hp: number; max_hp: number; cp: number; things: number }[] }
export type Line = [name: string, text: string]
export type Monster = {
  id: string; name: string; size?: string; type?: string; align?: string; ac: number; hp: number; hd?: string; speed?: string; cr?: number; init?: number; ab?: number[]
  save?: Record<string, number>; skill?: Record<string, number>; vuln?: string; res?: string; imm?: string; sense?: string; lang?: string; src?: string; notes?: string
  traits?: Line[]; actions?: Line[]; bonus?: Line[]; reactions?: Line[]; legendary?: Line[]; lair?: Line[]
}
/** Sends one change. Resolves to false, with the reason already on screen, when the table says no. */
export type Act = (act: string, a?: object, undo?: { text: string; act: string; a: object }) => Promise<boolean>

/** Everyone not marked away. An away character is kept, but left out of payouts, fights and hand-out lists. */
export const present = (players: Player[]) => players.filter(p => !p.extra?.away)
