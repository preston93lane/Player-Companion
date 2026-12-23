import type { DmProps } from './Dm'
import { Form } from './DmItems'
import { KIND_ONE, type Row } from './items'
import { have, type Draft } from './scribe'

/** New items from Session Scribe, each waiting for the DM to check its name and what players will read. */
export function DmScribe({ s, act, show, close, say, drafts }: DmProps) {
  const { list, drop } = drafts; if (!list.length) return null
  const check = (d: Draft) => {
    const { real } = d.dm, i = { ...d.data, ...(real ? { name: real, as: d.data.name } : {}), id: d.id } as Row
    show({ title: `Add ${real ?? d.data.name}`, body: <><p>Check the name and what players read. They see those once you hand it over. The rest stays with you.</p><Form key={d.id} i={i} dm={d.dm} done="Add to your items" save={(data, dm) => { void act('saveitem', { data, dm }).then(ok => { if (ok) { drop(d.id); say(`${dm.real ?? data.name} added.`) } }); close() }} /></> })
  }
  return <section className="panel scribe"><h2>{list.length} new {list.length === 1 ? 'item' : 'items'} from Session Scribe</h2><ul className="list panel-body">{list.map(d => { const got = have(s.library, d); return <li key={d.id}><b>{d.dm.real ?? d.data.name}</b>{d.dm.real && <small className="as">Players see: {d.data.name}</small>}<small>{got ? 'You already have an item with this name.' : `${KIND_ONE[d.data.kind] ?? 'Gear'}. ${d.data.text ?? 'Nothing for players to read yet.'}`}</small><div className="filters">{!got && <button className="filter" onClick={() => check(d)}>Check and add</button>}<button className="link" onClick={() => drop(d.id)}>{got ? 'Clear' : 'Skip'}</button></div></li> })}</ul></section>
}
