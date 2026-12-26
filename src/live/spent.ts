import { useSyncExternalStore } from 'react'
import type { Move } from './moves'

/** What a creature has used up. The DM's computer remembers it, because players must never learn it and the fight itself doesn't need it. */
export type Spent = { used: Record<string, number>; atk: number; react: boolean; leg: number; last?: string; round?: number; due: string[]; back: Record<string, number> }   // due: moves whose recharge roll the DM has yet to make this turn. back: what those rolls were
export const NONE: Spent = { used: {}, atk: 0, react: false, leg: 0, due: [], back: {} }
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

/** Its turn starts: attacks, Reaction and legendary actions come back, and each spent recharge move is due a d6, which the DM rolls. Going back a turn and on again changes nothing. */
export function startTurn(s: Spent, round: number, moves: Move[]): Spent {
  if (s.round !== undefined && s.round >= round) return s
  return { ...s, due: moves.filter(m => m.limit?.at && s.used[m.name]).map(m => m.name), back: {}, atk: 0, react: false, leg: 0, round }
}
/** The recharge roll for one move. */
export function recharge(s: Spent, m: Move, roll: number): Spent {
  const { [m.name]: _, ...rest } = s.used
  return { ...s, used: roll >= (m.limit?.at ?? 7) ? rest : s.used, due: s.due.filter(n => n !== m.name), back: { ...s.back, [m.name]: roll } }
}
/** A fight that is over: turns count from the start again, but what was used stays used. */
export const endFight = (s: Spent): Spent => s.round === undefined ? s : { ...s, round: undefined, atk: 0, react: false, leg: 0, due: [], back: {} }
