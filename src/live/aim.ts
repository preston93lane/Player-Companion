import { useSyncExternalStore } from 'react'
import type { Part } from './harm'
import type { Area, State } from './types'

/** Someone a roll can be pointed at. adv says why attacks on them have Advantage, and note what else to know. */
export type Target = { id: string; name: string; ally: boolean; adv: string[]; note: string[] }
/** area says the spell covers a space, so whoever the 3D map shows inside it starts out picked. */
export type Aim = { heal: boolean; many: boolean; area?: boolean; targets: Target[]; pre?: string[]; mark?: 'guiding-bolt'; sculpt?: number; save?: { ab: string; dc: number; half: boolean }; send: (hits: { id: string; by: number; parts?: Part[] }[], at: string[]) => void }
const OPEN: Record<string, string> = { 'faerie-fire': 'Faerie Fire', 'guiding-bolt': 'Guiding Bolt', restrained: 'Restrained', stunned: 'Stunned', paralyzed: 'Paralyzed', unconscious: 'Unconscious', blinded: 'Blinded', petrified: 'Petrified' }
export function look(id: string, name: string, ally: boolean, conditions: string[]): Target {
  const c = conditions.map(x => x.split(':')[0])
  return { id, name, ally, adv: c.filter(x => OPEN[x]).map(x => OPEN[x]), note: [c.includes('prone') && `${name} is Prone: Advantage from within 5 feet, Disadvantage from farther away.`, c.includes('invisible') && `${name} is Invisible: Disadvantage.`].filter(Boolean) as string[] }
}
/** The creatures a player can see in the fight. */
export const enemies = (s: Pick<State, 'fighting' | 'foes'>) => s.fighting ? s.foes.filter(f => f.kind === 'monster' && f.state !== 'down').map(f => look(f.id, f.name, false, f.conditions)) : []
export const friends = (s: Pick<State, 'players'>, me: string) => s.players.map(p => look(p.id, p.id === me ? 'Yourself' : p.name, true, p.conditions))

/** Whether a spell covers an area with several creatures in it, going by its text. Spells that need an attack roll pick their targets. */
export const isArea = (x: { atk: boolean; text: string }) => !x.atk && /\d+-foot[^.]{0,30}?\b(radius|cone|cube|line|emanation|sphere|square|cylinder)|feet (long|wide|square)/i.test(x.text) && /\b(each|any|every|other|the) (\w+ )?creatures?\b[^.]*\b(in|within|of your choice|enters|takes?)\b|creatures? (in|within)\b/i.test(x.text)
/** What the area on the 3D map is, such as "20 ft circle". */
export const areaName = (a: Area) => `${a.feet ? `${a.feet} ft ` : ''}${a.shape}`
// A roll that is already open has to notice when the DM lays the shape down, and pop-ups keep the props they opened with.
let lying: Area | null = null; const ears = new Set<() => void>()
export function setArea(a: Area | null) { if (JSON.stringify(a) === JSON.stringify(lying)) return; lying = a; ears.forEach(f => f()) }
export const useArea = () => useSyncExternalStore(f => { ears.add(f); return () => { ears.delete(f) } }, () => lying)
