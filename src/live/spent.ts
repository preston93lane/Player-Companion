import { useSyncExternalStore } from 'react'
import type { Move } from './moves'

/** What a creature has used up. The DM's computer remembers it, because players must never learn it and the fight itself doesn't need it. */
export type Spent = { used: Record<string, number>; atk: number; action?: boolean; bonus?: boolean; react: boolean; leg: number; did?: string; on?: string[]; last?: string; round?: number; back: Record<string, number> }   // back: what this turn's recharge rolls were. did: a basic action that lasts, such as Dodge. on: reasons for Advantage the DM has ticked, and ones with a ">" end with the turn
export const NONE: Spent = { used: {}, atk: 0, react: false, leg: 0, back: {} }
/** How many legendary actions a creature gets each round. */
export const LEG = 3
const KEY = 'player-companion.monster-turns'
const read = (): Record<string, Spent> => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} } catch { return {} } }
let all: Record<string, Spent> | undefined; const ears = new Set<() => void>(), now = () => all ??= read()
export const spentOf = (id: string): Spent => now()[id] ?? NONE
export function setSpent(id: string, next: (s: Spent) => Spent) {
  const { [id]: was = NONE, ...rest } = now(); all = Object.fromEntries([...Object.entries(rest).slice(-200), [id, next(was)]])
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* only the memory of it is lost */ }
  ears.forEach(f => f())
}
export const useSpent = (id: string) => useSyncExternalStore(f => { ears.add(f); return () => { ears.delete(f) } }, () => spentOf(id))
/** Everyone's at once, for the reminder about other creatures. */
export const useAllSpent = () => useSyncExternalStore(f => { ears.add(f); return () => { ears.delete(f) } }, now)

const FRESH = { atk: 0, action: false, bonus: false, react: false, leg: 0, did: undefined, back: {} }
/** Its turn starts: its action, bonus action, Reaction and legendary actions come back, and each spent recharge move rolls its d6 by itself. Going back a turn and on again changes nothing. */
export function startTurn(s: Spent, round: number, moves: Move[], die = () => 1 + Math.floor(Math.random() * 6)): Spent {
  if (s.round !== undefined && s.round >= round) return s
  const used = { ...s.used }, back: Record<string, number> = {}
  for (const m of moves) if (m.limit?.at && used[m.name]) { back[m.name] = die(); if (back[m.name] >= m.limit.at) delete used[m.name] }
  return { ...s, ...FRESH, used, back, on: s.on?.filter(k => !k.includes('>')), round }
}
/** A fight that is over: turns count from the start again, but what was used stays used. */
export const endFight = (s: Spent): Spent => s.round === undefined ? s : { ...s, ...FRESH, on: [], round: undefined }
