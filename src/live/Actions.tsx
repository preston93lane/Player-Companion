import { useState } from 'react'
import { Pop } from '../ui/bits'
import { Menu, SLOT, type Pick } from './Menu'
import { Section } from './parts'
import { useTurn, type Props } from './Play'
import { attacksLeft } from './turn'

const HALVES = [['action', 'Actions'], ['bonus', 'Bonus actions']] as const
/** Just what the character can do with an action and a bonus action, as a table that stays on screen. */
export function Actions(p: Props) {
  const { s } = p, t = useTurn(p), [at, setAt] = useState<{ k: 'action' | 'bonus'; pick: Pick } | null>(null), shut = () => setAt(null)
  // Outside a fight there is no turn to use up, so nothing gets marked.
  const turn = s.fighting ? t.turn : {}, use = (set: Record<string, unknown>) => { if (s.fighting) return t.use(set); const { turn: _, ...rest } = set; return Object.keys(rest).length ? t.use(rest) : Promise.resolve(true) }
  const more = t.m ? attacksLeft(turn, t.m.per) : 0, gone = (k: 'action' | 'bonus') => !!turn[k] && !(k === 'action' && more)
  const menu = { ...p, ...t, turn, use }
  return <div className="acts">
    {HALVES.map(([k, title]) => <Section key={k} title={title} keep={'acts:' + k} className={gone(k) ? 'spent' : ''} brief={gone(k) ? 'Used this turn' : undefined}>
      {/* The reminder that it is not your turn yet stands over the actions, and once is enough. */}
      <Menu {...menu} k={k} mine={t.mine || k === 'bonus'} close={shut} pick={pick => setAt({ k, pick })} /></Section>)}
    <Pop sheet={at ? { title: SLOT[at.k], body: <Menu {...menu} k={at.k} close={shut} start={at.pick} /> } : null} close={shut} />
  </div>
}
