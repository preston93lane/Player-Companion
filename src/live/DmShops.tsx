import { useMemo, useState } from 'react'
import type { DmProps } from './Dm'
import { coins, copyOf, KINDS, readCoins } from './items'
import { Edit, itemLine, useFind } from './parts'
import type { Item, Shop } from './types'

const KITS: [string, (i: Item) => boolean][] = [
  ['General store', i => ['gear', 'tool', 'ammo'].includes(i.kind) && !i.rarity && (i.cp ?? 0) <= 2500],
  ['Blacksmith', i => ['weapon', 'armor'].includes(i.kind) && !i.rarity],
  ['Alchemist', i => (i.kind === 'potion' && (!i.rarity || ['common', 'uncommon'].includes(i.rarity))) || ['Acid', 'Alchemist\'s Fire', 'Antitoxin', 'Oil', 'Healer\'s Kit', 'Herbalism Kit', 'Holy Water', 'Poison, Basic', 'Vial'].includes(i.name)],
  ['Stable', i => i.kind === 'mount' && (i.cp ?? 0) <= 50000]]
export function DmShops(p: DmProps) {
  const { s, act, srd } = p, [name, setName] = useState(''), [sel, setSel] = useState<string | null>(null), shop = s.shops.find(x => x.id === sel) ?? s.shops[0]
  const make = async (n: string, pick?: (i: Item) => boolean) => { const had = new Set(s.shops.map(x => x.id)); if (!await act('shop', { name: n })) return; setName(''); setFill({ had, pick }) }
  const [fill, setFill] = useState<{ had: Set<string>; pick?: (i: Item) => boolean } | null>(null), fresh = fill && s.shops.find(x => !fill.had.has(x.id))
  if (fill && fresh) { setFill(null); setSel(fresh.id); if (fill.pick && srd) void act('stock', { shop: fresh.id, items: srd.filter(fill.pick).map(i => ({ data: copyOf(i), price: i.cp ?? 0, qty: null })) }) }
  return <>
    <div className="dm-bar"><form className="oneline" onSubmit={e => { e.preventDefault(); if (name.trim()) void make(name.trim()) }}><input aria-label="New shop name" placeholder="Shop name" value={name} onChange={e => setName(e.target.value)} /><button className="main" disabled={!name.trim()}>Add empty shop</button></form><span>or start stocked:</span>{KITS.map(([n, f]) => <button key={n} className="quiet" disabled={!srd} onClick={() => void make(name.trim() || n, f)}>{n}</button>)}</div>
    {!shop ? <section className="panel"><h2>Build your first shop</h2><div className="panel-body"><p>Stock it with rulebook items or your own, set the prices, then open it when the party walks in. Players see it on their phones and buy with the money in their purse.</p></div></section>
      : <div className="split shops"><nav className="panel" aria-label="Shops"><h2>Shops</h2><ul className="rows pick panel-body">{s.shops.map(x => <li key={x.id} className={x.id === shop.id ? 'sel' : ''}><button aria-current={x.id === shop.id ? 'true' : undefined} onClick={() => setSel(x.id)}><span><b>{x.name}</b><small>{x.stock.length} {x.stock.length === 1 ? 'item' : 'items'}</small></span><strong className={'tag' + (x.open ? '' : ' shut')}>{x.open ? 'Open' : 'Closed'}</strong></button></li>)}</ul></nav><One key={shop.id} shop={shop} {...p} /></div>}
  </>
}
function One({ shop, s, act, srd, say }: DmProps & { shop: Shop }) {
  const mine = useMemo(() => (s.library ?? []).filter(i => !i.dm.mon).map(i => ({ ...i.data, id: 'own:' + i.id })), [s.library]), all = useMemo(() => [...mine, ...(srd ?? [])], [mine, srd]), [kind, setKind] = useState(''), { q, setQ, hits } = useFind(all, kind), [pct, setPct] = useState('')
  const has = new Set(shop.stock.map(k => k.data.name)), add = (i: Item) => { const own = i.id?.startsWith('own:') ? s.library!.find(x => 'own:' + x.id === i.id) : undefined; void act('stock', { shop: shop.id, items: [own ? { item: own.id, price: i.cp ?? readCoins(own.dm.value ?? '') ?? 0, qty: 1 } : { data: copyOf(i), price: i.cp ?? 0, qty: null }] }) }
  const scale = async () => { const f = +pct / 100; if (!f) return; setPct(''); for (const k of shop.stock) if (!await act('stock', { id: k.id, price: Math.max(1, Math.round(k.price * f)) })) return; say(`Prices are now ${Math.round(f * 100)}% of what they were.`) }
  return <div className="shop"><section className="panel"><h2>{shop.name}<span className="side"><button aria-pressed={shop.open} onClick={() => void act('shop', { id: shop.id, open: !shop.open })}>{shop.open ? 'Close the shop' : 'Open to players'}</button></span></h2><div className="panel-body">
    <div className="quick"><label>Name<Edit label="Shop name" value={shop.name} save={name => void act('shop', { id: shop.id, name })} /></label><label className="wide">What players read when they walk in<Edit label="Description" value={shop.blurb} placeholder="Hot coals, hammer blows, and a smith who does not look up." save={blurb => void act('shop', { id: shop.id, blurb })} /></label></div>
    {shop.stock.length ? <table className="stock"><thead><tr><th>Item</th><th>Price</th><th>In stock</th><th /></tr></thead><tbody>{shop.stock.map(k => <tr key={k.id} className={k.qty === 0 ? 'out' : ''}><td><b>{k.data.name}</b><small>{itemLine(k.data)}</small></td>
      <td><Edit label={`Price of ${k.data.name}`} value={coins(k.price)} save={v => { const n = readCoins(v); if (n === undefined) say('Type the price like 12 gp 5 sp.'); else void act('stock', { id: k.id, price: n }) }} /></td><td><Edit label={`How many ${k.data.name}`} value={k.qty ?? ''} placeholder="No limit" type="number" save={v => void act('stock', { id: k.id, qty: v === '' ? null : Math.max(0, Math.round(+v)) })} /></td>
      <td><button className="link" onClick={() => void act('delstock', { id: k.id }, { text: `${k.data.name} is off the shelf.`, act: 'stock', a: { shop: shop.id, items: [{ ...(k.item ? { item: k.item } : { data: k.data }), price: k.price, qty: k.qty }] } })}>Remove</button></td></tr>)}</tbody></table> : <p>The shelves are empty. Add items from the list.</p>}
    <div className="dm-bar plainbar">{shop.stock.length > 0 && <form className="oneline" onSubmit={e => { e.preventDefault(); void scale() }}><input aria-label="Change every price, percent" inputMode="numeric" placeholder="Percent, like 90" value={pct} onChange={e => setPct(e.target.value.replace(/\D/g, '').slice(0, 4))} /><button className="quiet" disabled={!+pct}>Change all prices</button></form>}<span className="push" /><button className="link" onClick={() => void act('delshop', { id: shop.id })}>Delete this shop</button></div>
    <h3>Who can pay</h3><p className="left">{s.players.map(x => <span key={x.id}>{x.name} <b>{coins(x.cp ?? 0)}</b></span>)}</p></div></section>
    <section className="panel"><h2>Add to the shelves</h2><div className="panel-body"><div className="oneline"><input type="search" aria-label="Search items to sell" placeholder="Search items" value={q} onChange={e => setQ(e.target.value)} /><select aria-label="Kind" value={kind} onChange={e => setKind(e.target.value)}><option value="">Every kind</option>{Object.entries(KINDS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
      <ul className="rows pick">{hits.slice(0, 80).map(i => <li key={i.id}><button disabled={has.has(i.name)} onClick={() => add(i)}><span><b>{i.name}</b><small>{i.id?.startsWith('own:') ? 'Yours. ' : ''}{itemLine(i)}</small></span><strong className="price">{has.has(i.name) ? 'On sale' : i.cp ? coins(i.cp) : 'Add'}</strong></button></li>)}</ul></div></section></div>
}
