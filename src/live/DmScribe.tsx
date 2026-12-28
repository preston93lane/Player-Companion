import { useState } from 'react'
import type { DmProps } from './Dm'
import { Form } from './DmItems'
import { Section } from '../ui/folds'
import { KIND_ONE, type Row } from './items'
import { have, type Draft } from './scribe'

/** New items from Session Scribe, each waiting for the DM to check its name and what players will read. */
export function DmScribe({ s, act, show, close, say, drafts }: DmProps) {
  const { list, drop } = drafts; if (!list.length) return null
  const check = (d: Draft) => {
    const { real } = d.dm, i = { ...d.data, ...(real ? { name: real, as: d.data.name } : {}), id: d.id } as Row
    show({ title: `Add ${real ?? d.data.name}`, body: <><p>Check the name and what players read. They see those once you hand it over. The rest stays with you.</p><Form key={d.id} i={i} dm={d.dm} done="Add to your items" save={(data, dm) => { void act('saveitem', { data, dm }).then(ok => { if (ok) { drop(d.id); say(`${dm.real ?? data.name} added.`) } }); close() }} /></> })
  }
  return <Section className="scribe" title={`${list.length} new ${list.length === 1 ? 'item' : 'items'} from Session Scribe`} keep="dm:scribe"><ul className="list">{list.map(d => { const got = have(s.library, d); return <li key={d.id}><b>{d.dm.real ?? d.data.name}</b>{d.dm.real && <small className="as">Players see: {d.data.name}</small>}<small>{got ? 'You already have an item with this name.' : `${KIND_ONE[d.data.kind] ?? 'Gear'}. ${d.data.text ?? 'Nothing for players to read yet.'}`}</small><div className="filters">{!got && <button className="filter" onClick={() => check(d)}>Check and add</button>}<button className="link" onClick={() => drop(d.id)}>{got ? 'Clear' : 'Skip'}</button></div></li> })}</ul></Section>
}

/** A link can't open an app saved to an iPhone's Home Screen, so items also come over by copy and paste. */
export function PasteItems({ show, close, say, drafts }: DmProps) {
  const done = (n: number) => { close(); say(`${n} ${n === 1 ? 'item' : 'items'} brought over. Check each one before you add it.`) }
  const go = async () => {
    const text = await navigator.clipboard?.readText().catch(() => '') ?? '', n = text ? await drafts.paste(text) : 0   // phones ask first, with a small Paste button
    if (n) done(n); else show({ title: 'Paste from Session Scribe', body: <ByHand paste={drafts.paste} done={done} /> })
  }
  return <button className="quiet" onClick={() => void go()}>Paste from Session Scribe</button>
}
function ByHand({ paste, done }: { paste: (t: string) => Promise<number>; done: (n: number) => void }) {
  const [bad, setBad] = useState(false), take = async (t: string) => { const n = t.trim() ? await paste(t) : 0; if (n) done(n); else setBad(!!t.trim()) }
  return <><p>In Session Scribe, open Lore changes and tap Copy. Then paste here.</p><label className="field">Copied items<textarea rows={3} value="" onChange={e => void take(e.target.value)} /></label>{bad && <p className="reason" role="alert">There are no Session Scribe items in that. Tap Copy there again, then paste here.</p>}</>
}
