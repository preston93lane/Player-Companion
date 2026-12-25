import type { Extra } from './Roller'
import type { Player, Turn, Used } from './types'

/** Something another character has given you that changes a roll. */
export type BoonKind = 'bardic' | 'bless' | 'guidance' | 'help'
export type Boon = { kind: BoonKind; from: string; fromName: string; die: string }
export const BOON: Record<BoonKind, { name: string; line: (die: string) => string }> = {
  bardic: { name: 'Bardic Inspiration', line: d => `Add a ${d} to one d20 roll. It is one tap on the roll, even after you see the d20.` },
  bless: { name: 'Bless', line: () => 'Add a d4 to every attack roll and saving throw.' },
  guidance: { name: 'Guidance', line: () => 'Add a d4 to ability checks, skills included.' },
  help: { name: 'Advantage from help', line: () => 'Advantage on your next attack or ability check.' },
}
const CONCENTRATION: BoonKind[] = ['bless', 'guidance']
/** What is on this character right now. A spell ends when its caster stops concentrating. */
export function boons(me: Pick<Player, 'id' | 'used' | 'conditions'>, players: Pick<Player, 'id' | 'conditions'>[]): Boon[] {
  return (Object.keys(BOON) as BoonKind[]).flatMap(kind => {
    const v = me.used?.['buff:' + kind]; if (typeof v !== 'string') return []
    const [from, fromName, die] = v.split('|'), caster = from === me.id ? me : players.find(p => p.id === from)
    return CONCENTRATION.includes(kind) && !caster?.conditions.includes('concentrating') ? [] : [{ kind, from, fromName, die }]
  })
}
export type RollKind = 'attack' | 'save' | 'check'
export type Boost = { adv: boolean; dis: boolean; why: string[]; auto: Extra[]; offer: Extra[] }
/** What the boosts and the state of this character do to one roll. */
export function boost(list: Boon[], kind: RollKind, me: { conditions: string[]; turn?: Turn; ability?: string }): Boost {
  const out: Boost = { adv: false, dis: false, why: [], auto: [], offer: [] }, has = (k: BoonKind) => list.find(b => b.kind === k), done = (id: string) => !!me.turn?.on?.some(x => x.startsWith(id + ':'))
  const from = (b: Boon) => b.fromName
  const help = kind !== 'save' && has('help'); if (help) { out.adv = true; out.why.push(`Advantage, because ${from(help)} is helping you.`) }
  if (kind === 'attack' && me.conditions.includes('invisible')) { out.adv = true; out.why.push('Advantage, because you are Invisible.') }
  if (kind === 'attack') {
    for (const [id, name] of [['poisoned', 'Poisoned'], ['prone', 'Prone'], ['restrained', 'Restrained'], ['blinded', 'Blinded']]) if (me.conditions.includes(id)) { out.dis = true; out.why.push(`Disadvantage, because you are ${name}.`) }
    if (me.conditions.includes('frightened')) { out.dis = true; out.why.push('Disadvantage while you can see what frightens you. If you can’t, pick Normal.') }
    if (me.conditions.includes('exhausted')) out.why.push('Take 2 off for each level of exhaustion.')
  }
  if (kind === 'attack' && done('hide')) out.why.push('If your Hide worked and you are still hidden, pick Advantage.')
  if (kind === 'save' && me.ability === 'dex' && done('dodge')) { out.adv = true; out.why.push('Advantage, because you are Dodging.') }
  const bless = kind !== 'check' && has('bless'), guide = kind === 'check' && has('guidance'), bard = has('bardic')
  if (bless) out.auto.push({ label: 'Bless', dice: '1d4' })
  if (guide) out.auto.push({ label: 'Guidance', dice: '1d4' })
  if (bard) out.offer.push({ label: 'Bardic Inspiration', dice: '1' + bard.die })
  return out
}
/** Where the Advantage switch starts: one of each cancels out. */
export const startAt = (b: Boost, also = false) => +(b.adv || also) - +b.dis
/** What is gone once a roll is made. used lists the extra dice that went on it. */
export function spendBoons(list: Boon[], kind: RollKind, used: { label: string }[]): Used {
  const out: Used = {}
  if (used.some(e => e.label === 'Bardic Inspiration')) out['buff:bardic'] = null
  if (kind !== 'save' && list.some(b => b.kind === 'help')) out['buff:help'] = null
  return out
}
