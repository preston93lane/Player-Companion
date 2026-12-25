import type { Character } from '../rules/character'
import { features } from '../rules/engine'
import type { Turn } from './types'

export type Slot = 'action' | 'bonus' | 'reaction'
/** How many attacks one Attack action gives. */
export function attacksPer(c: Character) { const has = (id: string) => features(c).some(f => f.id.endsWith('_' + id)); return has('three-extra-attacks') ? 4 : has('two-extra-attacks') ? 3 : has('extra-attack') ? 2 : 1 }
/** Attacks still to make with the action already being used. */
export const attacksLeft = (t: Turn, per: number) => t.action && t.atk ? Math.max(0, per - t.atk) : 0
/** Mark one thing used. An action spent on anything but attacks leaves no attacks to finish. */
export const spent = (t: Turn, k: Slot, on = true): Turn => { const n = { ...t, [k]: on }; if (k === 'action') delete n.atk; return n }
/** Mark a part of the turn used, and remember what for when that matters until later. */
export const did = (t: Turn, k: Slot, what?: string): Turn => ({ ...spent(t, k), ...(what ? { on: [...t.on ?? [], `${what}:${k}`] } : {}) })
export const unready = (t: Turn): Turn => { const n = { ...t, on: t.on?.filter(x => !x.startsWith('ready:')) }; delete n.ready; return n }
/** Take back what was marked, along with whatever it did. */
export const undo = (t: Turn, k: Slot): Turn => { const n = t.on?.includes(`ready:${k}`) ? unready(t) : t; return { ...spent(n, k, false), on: n.on?.filter(x => !x.endsWith(':' + k)) } }
/** Each Dash adds your Speed once more. */
export const dashes = (t: Turn) => t.on?.filter(x => x.startsWith('dash:')).length ?? 0
/** What is still going on because of something this turn, as a name and what it means. */
export function lasting(t: Turn, mine: boolean): [string, string][] {
  const has = (id: string) => t.on?.some(x => x.startsWith(id + ':')), out: [string, string][] = []
  if (has('shield')) out.push(['Shield', '+5 Armor Class until your next turn starts, and Magic Missile can’t hurt you.'])
  if (has('dodge')) out.push(['Dodging', 'Attacks against you have Disadvantage until your next turn.'])
  if (has('disengage') && mine) out.push(['Disengaged', 'Walk away freely this turn. Nobody gets an opportunity attack.'])
  if (has('hide')) out.push(['Hiding', 'If you got 15 or more, you’re hidden until you attack, make noise or get found.'])
  if (has('ready')) out.push(['Readied', t.ready || 'Use your reaction when it happens.'])
  return out
}
/** What an attack uses up. Off your turn it is your reaction, and with a second Light weapon it is your bonus action. A second attack with Extra Attack finishes the same action. */
export function attacked(t: Turn, per: number, { off = false, with: w, spell = false }: { off?: boolean; with?: string; spell?: boolean } = {}): Turn {
  if (off || w === 'reaction') return spent(t, 'reaction')
  const n = w === 'bonus' ? spent(t, 'bonus') : t
  if (w === 'offhand') return spent(t, 'bonus')
  if (spell) return spent(n, 'action')
  return { ...n, action: true, atk: !t.action ? 1 : attacksLeft(t, per) ? t.atk! + 1 : per }
}
