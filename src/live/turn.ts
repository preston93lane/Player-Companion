import type { Character } from '../rules/character'
import { features } from '../rules/engine'
import type { Turn } from './types'

/** How many attacks one Attack action gives. */
export function attacksPer(c: Character) { const has = (id: string) => features(c).some(f => f.id.endsWith('_' + id)); return has('three-extra-attacks') ? 4 : has('two-extra-attacks') ? 3 : has('extra-attack') ? 2 : 1 }
/** Attacks still to make with the action already being used. */
export const attacksLeft = (t: Turn, per: number) => t.action && t.atk ? Math.max(0, per - t.atk) : 0
/** Mark one thing used. An action spent on anything but attacks leaves no attacks to finish. */
export const spent = (t: Turn, k: 'action' | 'bonus' | 'reaction', on = true): Turn => { const n = { ...t, [k]: on }; if (k === 'action') delete n.atk; return n }
/** What an attack uses up. Off your turn it is your reaction. A second attack with Extra Attack finishes the same action. */
export function attacked(t: Turn, per: number, { off = false, with: w, spell = false }: { off?: boolean; with?: string; spell?: boolean } = {}): Turn {
  if (off || w === 'reaction') return spent(t, 'reaction')
  const n = w === 'bonus' ? spent(t, 'bonus') : t
  if (spell) return spent(n, 'action')
  return { ...n, action: true, atk: !t.action ? 1 : attacksLeft(t, per) ? t.atk! + 1 : per }
}
