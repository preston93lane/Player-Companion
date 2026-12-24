import type { Character } from '../rules/character'
import { abilities, mod, prof, save, sign, skill } from '../rules/engine'
import { ABILITIES, SKILLS, abName } from '../rules/meta'
import type { Player } from './types'

/** One thing to roll a d20 for. `floor` is the least the d20 can count for, and `adv` is where Advantage starts out. */
export type Check = { id: string; kind: 'skill' | 'save' | 'check'; name: string; title: string; hit: number; trained: boolean; adv: number; note: string; floor?: number }
const FAILS = ['paralyzed', 'petrified', 'stunned', 'unconscious']
/** What conditions do to this roll, in words, and whether they give Disadvantage. */
function burden(kind: Check['kind'], ab: string, on: string[]) {
  const out: string[] = [], has = (c: string) => on.includes(c); let bad = false
  if (kind !== 'save' && has('poisoned')) { bad = true; out.push('Disadvantage, because you are Poisoned.') }
  if (kind !== 'save' && has('frightened')) { bad = true; out.push('Disadvantage while you can see what frightens you. If you can’t, pick Normal.') }
  if (kind === 'save' && ab === 'dex' && has('restrained')) { bad = true; out.push('Disadvantage, because you are Restrained.') }
  if (kind === 'save' && (ab === 'str' || ab === 'dex')) { const c = FAILS.find(has); if (c) out.push(`You fail this save without rolling, because you are ${c[0].toUpperCase() + c.slice(1)}.`) }
  if (has('exhausted')) out.push('Take 2 off for each level of exhaustion.')
  return { bad, out }
}
/** Every skill, save and plain ability check, with the bonuses already in. From a paper sheet only the ability scores are known. */
export function checks(c: Character | null, me: Pick<Player, 'extra' | 'conditions'>): Check[] {
  const ab = c && abilities(c), of = (a: string) => ab ? mod(ab[a as keyof typeof ab].value) : me.extra?.sc?.[a] === undefined ? 0 : mod(me.extra.sc[a])
  const paper = c ? '' : me.extra?.sc ? 'Only your ability modifier is in. Add your proficiency bonus if you have it.' : 'Your bonus is not in the app. Add it to the total yourself.'
  const make = (kind: Check['kind'], id: string, a: string, name: string, title: string, hit: number, trained = false, own = '', floor?: number): Check => {
    const b = burden(kind, a, me.conditions), good = /\bAdvantage\b/.test(own), bad = b.bad || /\bDisadvantage\b/.test(own)
    return { id: `${kind}:${id}`, kind, name, title, hit, trained, adv: +good - +bad, note: [own, ...b.out, paper].filter(Boolean).join(' '), floor }
  }
  const jack = c?.classId === 'bard' && c.level >= 2 ? Math.floor(prof(c.level) / 2) : 0
  return [
    ...Object.entries(SKILLS).map(([id, [name, a]]) => { const x = c && skill(c, id); return make('skill', id, a, name, name, x ? x.value : of(a), !!x?.trained, x?.note, x?.trained && c!.classId === 'rogue' && c!.level >= 7 ? 10 : undefined) }),
    ...ABILITIES.map(({ id }) => { const x = c && save(c, id); return make('save', id, id, abName(id), `${abName(id)} save`, x ? x.value : of(id), !!x?.trained, x?.note) }),
    ...ABILITIES.map(({ id }) => make('check', id, id, abName(id), `${abName(id)} check`, of(id) + jack, false, jack ? `Jack of All Trades adds ${sign(jack)}.` : '')),
  ]
}
