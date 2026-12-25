import type { State } from './types'

/** Someone a roll can be pointed at. adv says why attacks on them have Advantage, and note what else to know. */
export type Target = { id: string; name: string; ally: boolean; adv: string[]; note: string[] }
export type Aim = { heal: boolean; many: boolean; targets: Target[]; pre?: string[]; mark?: 'guiding-bolt'; send: (hits: { id: string; by: number }[], at: string[]) => void }
const OPEN: Record<string, string> = { 'faerie-fire': 'Faerie Fire', 'guiding-bolt': 'Guiding Bolt', restrained: 'Restrained', stunned: 'Stunned', paralyzed: 'Paralyzed', unconscious: 'Unconscious', blinded: 'Blinded', petrified: 'Petrified' }
function look(id: string, name: string, ally: boolean, conditions: string[]): Target {
  const c = conditions.map(x => x.split(':')[0])
  return { id, name, ally, adv: c.filter(x => OPEN[x]).map(x => OPEN[x]), note: [c.includes('prone') && `${name} is Prone: Advantage from within 5 feet, Disadvantage from farther away.`, c.includes('invisible') && `${name} is Invisible: Disadvantage.`].filter(Boolean) as string[] }
}
/** The creatures a player can see in the fight. */
export const enemies = (s: Pick<State, 'fighting' | 'foes'>) => s.fighting ? s.foes.filter(f => f.kind === 'monster' && f.state !== 'down').map(f => look(f.id, f.name, false, f.conditions)) : []
export const friends = (s: Pick<State, 'players'>, me: string) => s.players.map(p => look(p.id, p.id === me ? 'Yourself' : p.name, true, p.conditions))
