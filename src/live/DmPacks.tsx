import { useMemo, useState } from 'react'
import { Part } from '../ui/folds'
import type { DmProps } from './Dm'
import { ItemPage, rowOf } from './DmItem'
import { coins, copyOf, readCoins, rowsOf, type Row } from './items'
import { Edit, PickRow, useFind } from './parts'
import { present, type Item, type Pack, type PackRow } from './types'

/** Bundles of loot built ahead of time and handed out in one tap. */
export function DmPacks(p: DmProps) {
  const { s, act, srd, say } = p, packs = s.packs ?? [], [name, setName] = useState(''), [sel, setSel] = useState<string | null>(null), pack = packs.find(x => x.id === sel) ?? packs[0]
  const make = async () => { const id = 'p' + Date.now().toString(36); if (await act('pack', { id, name: name.trim(), cp: 0, items: [] })) { setName(''); setSel(id) } }
  const mine = useMemo(() => rowsOf(s.library), [s.library]), all = useMemo(() => [...mine, ...((srd ?? []) as Row[])], [mine, srd]), { q, setQ, hits } = useFind(all)
  const save = (x: Pack) => void act('pack', x)
  const what = (r: PackRow) => r.item ? mine.find(x => x.lib!.id === r.item)?.name ?? 'An item you deleted' : r.data!.name
  const add = (i: Item) => { const own = i.id?.startsWith('own:') ? i.id.slice(4) : undefined, row: PackRow = own ? { item: own, qty: 1 } : { data: copyOf(i), qty: 1 }, at = pack.items.findIndex(r => own ? r.item === own : r.data?.name === i.name)
    save({ ...pack, items: at < 0 ? [...pack.items, row] : pack.items.map((r, j) => j === at ? { ...r, qty: r.qty + 1 } : r) }); setQ('') }
  const read = (r: PackRow, at: number) => { const i = r.item ? rowOf(s, r.item) : r.data; if (i) p.show({ title: i.name, body: <ItemPage i={i} place={async id => { const x = p.now().packs?.find(y => y.id === pack.id); return !!x && x.items[at]?.data?.name === r.data?.name && act('pack', { ...x, items: x.items.map((y, j) => j === at ? { item: id, qty: y.qty } : y) }) }} {...p} /> }) }
  const look = (i: Item) => p.show({ title: i.name, body: <ItemPage i={i} {...p}><button className="main wide" onClick={() => { add(i); p.close() }}>Add to {pack.name}</button></ItemPage> })
  const give = (to?: string, who = 'the party') => void act('givepack', { id: pack.id, ...(to ? { to } : {}) }).then(ok => ok && say(`${pack.name} went to ${who}.`))
  return <>
    <div className="dm-bar"><form className="oneline" onSubmit={e => { e.preventDefault(); if (name.trim()) void make() }}><input aria-label="New pack name" placeholder="Pack name" value={name} onChange={e => setName(e.target.value)} /><button className="main" disabled={!name.trim()}>New loot pack</button></form></div>
    {!pack ? <section className="panel"><h2>Build a loot pack</h2><div className="panel-body"><p>Gather the items and coins ahead of time, such as what is in a chest. Hand it all out in one tap when they find it. Players never see your packs.</p></div></section>
      : <div className="split shops"><nav className="panel" aria-label="Loot packs"><h2>Packs</h2><ul className="rows pick panel-body">{packs.map(x => <li key={x.id} className={x.id === pack.id ? 'sel' : ''}><button aria-current={x.id === pack.id ? 'true' : undefined} onClick={() => setSel(x.id)}><span><b>{x.name}</b><small>{[`${x.items.length} ${x.items.length === 1 ? 'item' : 'items'}`, x.cp > 0 && coins(x.cp)].filter(Boolean).join(', ')}</small></span></button></li>)}</ul></nav>
        <div className="shop" key={pack.id}><section className="panel"><h2>{pack.name}</h2><div className="panel-body">
          <div className="quick"><label>Name<Edit label="Pack name" value={pack.name} save={v => v.trim() && save({ ...pack, name: v.trim() })} /></label><label>Coins<Edit label="Coins in the pack" value={coins(pack.cp)} save={v => { const n = readCoins(v); if (n === undefined) say('Type the amount like 120 gp.'); else save({ ...pack, cp: n }) }} /></label></div>
          <h3>Hand it out</h3><div className="filters"><button className="main" disabled={!pack.items.length && !pack.cp} onClick={() => give()}>To the party</button>{present(s.players).map(x => <button key={x.id} className="filter" disabled={!pack.items.length && !pack.cp} onClick={() => give(x.id, x.name)}>{x.name}</button>)}</div>
          <p className="help">To the party puts the items in the party loot and splits the coins between everyone. The pack stays here, so you can hand it out again.</p>
          <Part title="In the pack" keep="pk:in" brief={`${pack.items.length}`}>{!pack.items.length && <p className="help">Nothing yet. Search below to add things.</p>}
          <ul className="rows">{pack.items.map((r, i) => <li key={(r.item ?? r.data?.name) + String(i)} className="res"><button className="link name" disabled={!!r.item && !rowOf(s, r.item)} onClick={() => read(r, i)}><b>{what(r)}</b></button><span className="step"><button aria-label={`One fewer ${what(r)}`} onClick={() => save({ ...pack, items: r.qty > 1 ? pack.items.map((x, j) => j === i ? { ...x, qty: x.qty - 1 } : x) : pack.items.filter((_, j) => j !== i) })}>−</button><output>{r.qty}</output><button aria-label={`One more ${what(r)}`} onClick={() => save({ ...pack, items: pack.items.map((x, j) => j === i ? { ...x, qty: x.qty + 1 } : x) })}>+</button></span></li>)}</ul></Part>
          <h3>Add to it</h3><input type="search" aria-label="Search items to add" placeholder="Search your items and the rulebook" value={q} onChange={e => setQ(e.target.value)} />
          {q.trim() && <ul className="rows pick">{(hits as Row[]).slice(0, 20).map(i => <PickRow key={i.id} i={i} look={() => look(i)} add={() => add(i)} verb="Add" />)}</ul>}
          <button className="link" onClick={() => void act('delpack', { id: pack.id }, { text: `${pack.name} deleted.`, act: 'pack', a: pack })}>Delete this pack</button>
        </div></section></div></div>}
  </>
}
