import { useState } from 'react'
import { AddItem } from './Bag'
import type { DmProps } from './Dm'
import { sound, Thing } from './DmParty'
import { useOpened } from './DmFight'
import { canWear, coins, copyOf, KINDS, realName, rowsOf } from './items'
import { itemLine, Money } from './parts'
import { PcSheet } from './PcSheet'
import type { Held, Player } from './types'

/** Every bag side by side, the way the players carry them, with the party loot at the end. */
export function DmBags(p: DmProps) {
  const [q, setQ] = useState(''), t = q.trim().toLowerCase(), opened = useOpened(), [sheet, setSheet] = useState(''), x = p.s.players.find(y => y.id === sheet)
  const find = (h: Held) => !t || `${h.data.name} ${realName(p.s.library, h.item) ?? ''}`.toLowerCase().includes(t)
  return <>
    <div className="dm-bar"><input type="search" aria-label="Find an item in any bag" placeholder="Who has the…" value={q} onChange={e => setQ(e.target.value)} /><span className="help">Tap an item to read it, move it or take it away.</span></div>
    {x && <section className="panel"><h2>{x.name}’s character sheet<span className="side"><button onClick={() => setSheet('')}>Close</button></span></h2><div className="panel-body"><PcSheet x={x} c={sound(x, p.s.inv.filter(i => i.player === x.id))} opened={opened} {...p} /></div></section>}
    <div className="bags">{p.s.players.map(y => <Column key={y.id} who={y} find={find} finding={!!t} sheet={sheet === y.id} setSheet={setSheet} {...p} />)}<Column find={find} finding={!!t} {...p} /></div>
  </>
}
function Column({ who, find, finding, sheet, setSheet, ...p }: DmProps & { who?: Player; find: (h: Held) => boolean; finding: boolean; sheet?: boolean; setSheet?: (id: string) => void }) {
  const { s, act, show, close, srd } = p, bag = s.inv.filter(i => (i.player ?? undefined) === who?.id), hits = bag.filter(find), name = who?.name ?? 'Party loot', target = who ? { player: who.id } : {}
  const on = hits.filter(h => h.worn), rest = hits.filter(h => !h.worn), groups = [...Object.entries(KINDS).map(([k, n]) => [n, rest.filter(h => h.data.kind === k)] as const), ['Other things', rest.filter(h => !(h.data.kind in KINDS))] as const].filter(g => g[1].length)
  const list = (l: Held[]) => <ul className="rows tight">{l.map(h => { const real = realName(s.library, h.item); return <li key={h.id} className="bagrow"><button onClick={() => show({ title: real ?? h.data.name, body: <Thing h={h} {...p} /> })}><span><b>{real ?? h.data.name}{h.qty > 1 && ` × ${h.qty}`}</b>{real && <small className="as">Players see: {h.data.name}</small>}<small>{[h.attuned && 'Attuned', itemLine(h.data)].filter(Boolean).join(', ')}</small></span></button>
    {!canWear(h.data) && !/\(\d+\)$/.test(h.data.name) && <button className="small" aria-label={`Use one ${h.data.name}`} onClick={() => void act('drop', { inv: h.id, qty: 1, why: 'used' }, { text: `One ${h.data.name} used.`, act: 'add', a: { ...target, qty: 1, ...(h.item ? { item: h.item } : { data: h.data }) } })}>Use 1</button>}</li> })}</ul>
  return <section className="panel" aria-label={who ? `${name}’s bag` : name}><h2>{name}<span className="side">{who && <b className="gold">{coins(who.cp ?? 0)}</b>}</span></h2><div className="panel-body">
    <div className="filters"><button className="filter" onClick={() => show({ title: who ? `Give ${name} an item` : 'Add to the party loot', body: <AddItem all={[...rowsOf(s.library), ...(srd ?? [])]} add={(d, qty) => { void act('add', { ...target, qty, ...(d.id?.startsWith('own:') ? { item: d.id.slice(4) } : { data: copyOf(d) }) }); close() }} /> })}>Add an item</button>
      {who && <><button className="filter" onClick={() => show({ title: `${name}’s money`, body: <><p>Has {coins(who.cp ?? 0)}.</p><h3>Give</h3><Money label="Amount to give" verb="Give" go={by => { void act('money', { ...target, by }); close() }} /><h3>Take</h3><Money label="Amount to take" verb="Take" go={n => { void act('money', { ...target, by: -n }); close() }} /></> })}>Money</button>
        <button className="filter" aria-expanded={sheet} onClick={() => { setSheet?.(sheet ? '' : who.id); scrollTo(0, 0) }}>Character sheet</button></>}</div>
    {!who && <p className="help">What’s in the Bag of Holding. Any player can take from it.</p>}
    {on.length > 0 && <><h3>Equipped</h3>{list(on)}</>}{groups.map(([n, l]) => <div key={n}><h3>{n}</h3>{list(l)}</div>)}
    {!hits.length && <p className="help">{finding ? 'Nothing matches.' : 'Empty.'}</p>}</div></section>
}
