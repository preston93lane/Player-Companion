import { useState } from 'react'
import type { Character } from '../rules/character'
import { sign } from '../rules/engine'
import { boons, boost, spendBoons, type Boon } from './boons'
import { checks, type Check } from './checks'
import { lucky, versus } from './powers'
import { Roller, type RollAsk } from './Roller'
import { itemVs } from './magic'
import type { Held, Player } from './types'

const GROUPS: [Check['kind'], string][] = [['skill', 'Skills'], ['save', 'Saving throws'], ['check', 'Plain ability checks']]
/** Everything the DM might ask for: pick it, and the roll opens with the bonus already in. */
export function CheckPad({ bag, me, c, tell, close, insp, given, use, mind }: { bag: Held[]; mind?: () => RollAsk['mind']; me: Player; c: Character | null; tell: (t: string) => void; close: () => void; insp?: () => void; given: Boon[]; use: (set: Record<string, unknown>) => void }) {
  const [at, setAt] = useState<Check | null>(null), list = checks(c, me)
  if (at) {
    const kind = at.kind === 'save' ? 'save' : 'check', b = boost(given, kind, { conditions: me.conditions, turn: me.used?.turn, ability: at.id.split(':')[1] })
    return <><button className="link" onClick={() => setAt(null)}>Pick something else</button><h3>{at.title}</h3><Roller key={at.id} ask={{ title: at.title, hit: at.hit, adv: Math.min(1, at.adv + +b.adv), floor: at.floor, note: [at.note, ...b.why].filter(Boolean).join(' '), extras: [], auto: b.auto, offer: b.offer, luck: lucky(c), versus: [...(kind === 'save' ? versus(c) : []), ...itemVs(bag, me.used, kind)], mind: kind === 'check' ? mind?.() : undefined }} insp={insp} tell={tell} done={used => { const set = spendBoons(given, kind, used); if (Object.keys(set).length) use(set); close() }} /></>
  }
  return <>{GROUPS.map(([k, name]) => <div key={k}><h3>{name}</h3><div className="checks">{list.filter(x => x.kind === k).map(x => <button key={x.id} className={x.trained ? 'good-at' : undefined} aria-label={`${x.title}, ${sign(x.hit)}${x.trained ? ', proficient' : ''}`} onClick={() => setAt(x)}><span>{x.name}</span><b>{sign(x.hit)}</b></button>)}</div></div>)}
    {c && <p className="help">Gold edges mark what you are proficient in.</p>}</>
}
