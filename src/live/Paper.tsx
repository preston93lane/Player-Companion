import type { Sheet } from '../ui/bits'
import { Rules } from '../ui/bits'
import { Section } from './parts'
import { Numbers, SpellText } from './PcSheet'
import { useKnown } from './spells'
import type { Player } from './types'
/** What the DM has on file for someone who plays from a paper sheet: read-only here, one tap for the rules. */
export function Paper({ me, show }: { me: Player; show: (s: Sheet) => void }) {
  const e = me.extra ?? {}, known = useKnown(e.spells ?? [])
  if (!e.sc && !known.length && !e.mans?.length && !e.traits?.length) return null
  return <>{e.sc && <Section title="Your numbers" keep="numbers"><div className="stat"><Numbers x={me} c={null} /></div></Section>}
    {!!e.traits?.length && <Section title="Remember" keep="traits" brief={e.traits.map(t => t.name).join(', ')}><ul className="rows">{e.traits.map(t => <li key={t.name} className="res"><span><b>{t.name}</b><small>{t.note}</small></span></li>)}</ul></Section>}
    {!!e.mans?.length && <Section title="Maneuvers" keep="maneuvers" brief={e.mans.map(m => m.name).join(', ')}><ul className="cards">{e.mans.map(m => <li key={m.name}><button className="card" onClick={() => show({ title: m.name, body: <Rules text={m.desc || 'No description yet.'} /> })}><b className="card-name">{m.name}</b><small>{m.desc}</small></button></li>)}</ul></Section>}
    {known.length > 0 && <Section title="Your spells" keep="spells" brief={known.map(s => s.name).join(', ')}><ul className="cards">{known.map(s => <li key={s.key}><button className="card" onClick={() => show({ title: s.name, body: <SpellText x={s} /> })}><b className="card-name">{s.name}</b><span className="chips"><span>{s.lv ? `Level ${s.lv}` : 'Cantrip'}</span>{s.time && <span>{s.time}</span>}{s.conc && <span>Concentration</span>}</span></button></li>)}</ul></Section>}</>
}
