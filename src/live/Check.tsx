import { useState } from 'react'
import type { Character } from '../rules/character'
import { sign } from '../rules/engine'
import { checks, type Check } from './checks'
import { Roller } from './Roller'
import type { Player } from './types'

const GROUPS: [Check['kind'], string][] = [['skill', 'Skills'], ['save', 'Saving throws'], ['check', 'Plain ability checks']]
/** Everything the DM might ask for: pick it, and the roll opens with the bonus already in. */
export function CheckPad({ me, c, tell, close, insp }: { me: Player; c: Character | null; tell: (t: string) => void; close: () => void; insp?: () => void }) {
  const [at, setAt] = useState<Check | null>(null), list = checks(c, me)
  if (at) return <><button className="link" onClick={() => setAt(null)}>Pick something else</button><h3>{at.title}</h3><Roller ask={{ title: at.title, hit: at.hit, adv: at.adv, floor: at.floor, note: at.note, extras: [] }} insp={insp} tell={tell} done={close} /></>
  return <>{GROUPS.map(([k, name]) => <div key={k}><h3>{name}</h3><div className="checks">{list.filter(x => x.kind === k).map(x => <button key={x.id} className={x.trained ? 'good-at' : undefined} aria-label={`${x.title}, ${sign(x.hit)}${x.trained ? ', proficient' : ''}`} onClick={() => setAt(x)}><span>{x.name}</span><b>{sign(x.hit)}</b></button>)}</div></div>)}
    {c && <p className="help">Gold edges mark what you are proficient in.</p>}</>
}
