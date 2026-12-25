import type { Character } from '../rules/character'
import { SPELL, WEAPON } from '../rules/data'
import { abilities, hasFeat, mod, prof, type Attack } from '../rules/engine'
import { attacksLeft } from './turn'
import type { Turn } from './types'

/** The weapon properties and features that happen around an attack, so nobody has to remember them. */
const weapon = (a: Attack) => WEAPON.get(a.id)
export const isLight = (a: Attack) => !!weapon(a)?.props.includes('light')
/** The weapons that can make the extra attack after attacking with this one. */
export function partners(c: Character, list: Attack[], first: Attack) {
  if (!isLight(first)) return []
  const dual = hasFeat(c, 'dual-wielder')
  return list.filter(a => { const w = weapon(a); return !!w && a.key !== first.key && (isLight(a) || dual && !w.ranged && !w.props.includes('two-handed')) })
}
export const nicks = (a: Attack, b: Attack) => a.mastery === 'Nick' || b.mastery === 'Nick'
/** The first Light weapon swung this turn, while the extra attack it earns is still unmade. */
export function firstSwung(t: Turn, list: Attack[]) {
  if (!t.action || t.on?.some(x => x.startsWith('extra:'))) return undefined
  return list.find(a => t.on?.includes(`light.${a.key}:action`))
}
/** Which weapons are still owed the extra attack this turn, and whether each is free through Nick or takes the bonus action. */
export function owed(c: Character, list: Attack[], t: Turn) {
  const first = firstSwung(t, list)
  return first ? partners(c, list, first).map(a => ({ a, nick: nicks(first, a) })).filter(x => x.nick || !t.bonus) : []
}
/** How an attack picked from the list counts, when it can only be the extra one. */
export function asExtra(c: Character, list: Attack[], t: Turn, a: Attack, per: number): 'nick' | 'offhand' | undefined {
  const x = attacksLeft(t, per) ? undefined : owed(c, list, t).find(o => o.a.key === a.key)
  return x && (x.nick ? 'nick' : 'offhand')
}
export const mark = (t: Turn, what: string): Turn => ({ ...t, on: [...t.on ?? [], what] })

/** The ability modifier an attack uses. */
export const abilityOf = (a: Attack) => a.hit?.why[0]?.n ?? 0
/** What to do or tell the DM after a hit, by mastery or by cantrip. */
export function onHit(c: Character, a: Attack, target: string): string | undefined {
  const who = target || 'the target'
  if (SPELL.has(a.id)) return ({ 'shocking-grasp': `${who} can’t make opportunity attacks until its next turn.`, 'ray-of-frost': `${who} is 10 feet slower until your next turn.`, 'starry-wisp': `${who} sheds light and can’t turn Invisible until your next turn.`, 'vicious-mockery': `If it failed the save, ${who} has Disadvantage on its next attack.`, 'chill-touch': `${who} can’t regain Hit Points until your next turn.` } as Record<string, string>)[a.id]
  switch (a.mastery) {
    case 'Vex': return `Vex: your next attack on ${who} has Advantage.`
    case 'Slow': return `Slow: ${who} is 10 feet slower until your next turn.`
    case 'Sap': return `Sap: ${who} has Disadvantage on its next attack.`
    case 'Push': return `Push: you can shove ${who} 10 feet away, if it is no bigger than Large.`
    case 'Topple': return `Topple: ${who} makes a Constitution save, DC ${8 + prof(c.level) + mod(abilities(c).str.value)}, or falls Prone.`
    case 'Cleave': return 'Cleave: you can attack a second creature within 5 feet of the first, once a turn.'
  }
}
/** What still happens on a miss: Graze, or an Evoker's Potent Cantrip. amount is null until it can be known. */
export function onMiss(c: Character, a: Attack, features: { id: string }[]): { why: string; amount: (dealt?: number) => number | null } | undefined {
  if (a.mastery === 'Graze' && abilityOf(a) > 0) return { why: 'Graze', amount: () => abilityOf(a) }
  if (SPELL.get(a.id)?.lv === 0 && features.some(f => f.id === 'evoker_potent-cantrip')) return { why: 'Potent Cantrip', amount: d => d === undefined ? null : Math.floor(d / 2) }
}
/** Vex is remembered as "round|target id|target name"; round 0 means outside a fight. It lasts to the end of your next turn. */
export function vexed(v: unknown, fighting: boolean, round: number) {
  if (typeof v !== 'string') return undefined
  const [r, id, name] = v.split('|'), at = +r
  return (fighting ? at > 0 && round - at >= 0 && round - at <= 1 : at === 0) ? { id, name } : undefined
}
