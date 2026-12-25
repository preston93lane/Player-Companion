import { useMemo, useState, type DragEvent, type HTMLAttributes, type ReactNode } from 'react'
import { AddItem, wear } from './Bag'
import type { DmProps } from './Dm'
import { EditButton } from './DmItems'
import { sound, Thing } from './DmParty'
import { useOpened } from './DmFight'
import { canWear, coins, copyOf, KINDS, realName, rowsOf, type Row } from './items'
import { itemLine, ItemFacts, Money, useFind } from './parts'
import { numbers, PcSheet } from './PcSheet'
import type { Held, Item, Player } from './types'

const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'], tint = (i: Item) => ' r-' + (i.rarity ?? 'common').replace(' ', '-')
/** Long words get smaller letters, so a square never splits Quarterstaff in two. */
const snug = (name: string) => { const n = Math.max(...name.split(/[\s-]+/).map(w => w.length)); return n > 10 ? ' snugger' : n > 8 ? ' snug' : '' }
/** What the mouse is carrying: something from a bag, or a fresh one from the item list. */
type Load = { h: Held } | { i: Item }
/** A place to drop things. zone names it, so only the one under the mouse lights up. */
type Hand = { load: Load | null; lift: (l: Load) => HTMLAttributes<HTMLElement>; spot: (zone: string, drop: (l: Load) => void) => HTMLAttributes<HTMLElement> & { 'data-over'?: true } }
function useHand(): Hand {
  const [load, setLoad] = useState<Load | null>(null), [over, setOver] = useState('')
  return { load,
    lift: l => ({ draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', 'h' in l ? l.h.data.name : l.i.name); e.dataTransfer.effectAllowed = 'copyMove'; setTimeout(() => setLoad(l)) }, onDragEnd: () => { setLoad(null); setOver('') } }),   // Chrome ends a drag whose start changes the page at once
    spot: (zone, drop) => ({ onDragOver: e => { if (!load) return; e.preventDefault(); e.stopPropagation(); if (over !== zone) setOver(zone) }, onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(o => o === zone ? '' : o) }, onDrop: e => { if (!load) return; e.preventDefault(); e.stopPropagation(); setLoad(null); setOver(''); drop(load) }, ...(load && over === zone ? { 'data-over': true as const } : {}) }) }
}
const fresh = (i: Item) => i.id?.startsWith('own:') ? { item: i.id.slice(4) } : { data: copyOf(i) }
const same = (h: Held) => h.item ? { item: h.item } : { data: h.data }

/** Every bag at once as small squares, with every item there is on the right. Drag to give, move, equip or take away; clicking does the same with buttons. */
export function DmBags(p: DmProps) {
  const { s, act, srd } = p, opened = useOpened(), hand = useHand(), [sheet, setSheet] = useState(''), x = s.players.find(y => y.id === sheet), [kind, setKind] = useState(''), [rarity, setRarity] = useState(''), [mine, setMine] = useState(false)
  const all = useMemo(() => [...rowsOf(s.library), ...(mine ? [] : srd ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [s.library, srd, mine]), { q, setQ, hits } = useFind(all, kind, rarity), words = q.trim().toLowerCase().split(/\s+/)
  const dim = (h: Held) => !!q.trim() && !words.every(w => `${h.data.name} ${realName(s.library, h.item) ?? ''}`.toLowerCase().includes(w))
  const takeAway = (l: Load) => { if ('h' in l) void act('drop', { inv: l.h.id, qty: l.h.qty }, { text: `${l.h.data.name} taken away.`, act: 'add', a: { player: l.h.player ?? undefined, qty: l.h.qty, ...same(l.h) } }) }
  return <>
    {x && <section className="panel"><h2>{x.name}’s character sheet<span className="side"><button onClick={() => setSheet('')}>Close</button></span></h2><div className="panel-body"><PcSheet x={x} c={sound(x, s.inv.filter(i => i.player === x.id))} opened={opened} {...p} /></div></section>}
    <div className="bagboard"><div className="lanes">{s.players.map(y => <Lane key={y.id} who={y} dim={dim} hand={hand} sheet={sheet === y.id} setSheet={setSheet} {...p} />)}<Lane dim={dim} hand={hand} {...p} /></div>
      <section className="panel finder" aria-label="Items to give"><h2>Items</h2><div className="panel-body">
        <input type="search" aria-label="Search items" placeholder="Search items" value={q} onChange={e => setQ(e.target.value)} />
        <div className="oneline"><select aria-label="Kind" value={kind} onChange={e => setKind(e.target.value)}><option value="">Every kind</option>{Object.entries(KINDS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><select aria-label="Rarity" value={rarity} onChange={e => setRarity(e.target.value)}><option value="">Any rarity</option>{RARITIES.map(r => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select><button className="filter" aria-pressed={mine} onClick={() => setMine(!mine)}>My items</button></div>
        <p className="help">{q.trim() ? 'Bags light up where someone already has it.' : 'Drag one into a bag, or click it to choose who gets it and how many.'}</p></div>
        <Stock key={`${q}|${kind}|${rarity}|${mine}`} hits={hits} hand={hand} {...p} />
        {hand.load && 'h' in hand.load && <div className="bin" {...hand.spot('bin', takeAway)}><b>Drop here to take it away</b><span>{realName(s.library, hand.load.h.item) ?? hand.load.h.data.name}{hand.load.h.qty > 1 && `, all ${hand.load.h.qty}`}</span></div>}</section></div>
  </>
}
function Stock({ hits, hand, ...p }: DmProps & { hits: Item[]; hand: Hand }) {
  const [n, setN] = useState(80)
  return <ul className="picks">{hits.slice(0, n).map(i => <li key={i.id}><Press className={'pickable' + tint(i)} {...hand.lift({ i })} go={() => p.show({ title: i.name, body: <Give i={i} {...p} /> })}><b>{i.name}</b><small>{itemLine(i)}</small>{(i as Row).as && <small className="as">Players see: {(i as Row).as}</small>}</Press></li>)}
    {hits.length > n && <li className="all"><button className="quiet wide" onClick={() => setN(n + 200)}>Show more ({hits.length - n} left)</button></li>}{!hits.length && <li className="all"><p className="help">{p.srd ? 'Nothing matches.' : 'Loading…'}</p></li>}</ul>
}
/** Firefox will not drag a real button, so this is a box that acts like one. */
const Press = ({ go, children, ...rest }: HTMLAttributes<HTMLDivElement> & { go: () => void; children: ReactNode }) => <div role="button" tabIndex={0} onClick={go} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go() } }} {...rest}>{children}</div>
const Step = ({ n, max, set }: { n: number; max: number; set: (n: number) => void }) => <span className="step"><button aria-label="One less" disabled={n <= 1} onClick={() => set(n - 1)}>−</button><output>{n}</output><button aria-label="One more" disabled={n >= max} onClick={() => set(n + 1)}>+</button></span>
function Give({ i, ...p }: DmProps & { i: Item }) {
  const { s, act, close } = p, [n, setN] = useState(1), dm = (i as Row).lib?.dm, to = (player?: string) => { void act('add', { player, qty: n, ...fresh(i) }); close() }
  return <>{(i as Row).as && <p className="asname">Players see: {(i as Row).as}</p>}<ItemFacts i={i} />{dm && (dm.hidden || dm.rules) && <div className="secret"><b>Only you see this</b>{dm.hidden && <p>{dm.hidden}</p>}{dm.rules && <p>{dm.rules}</p>}</div>}
    <h3>How many?</h3><Step n={n} max={999} set={setN} /><h3>Give {n > 1 ? n : 'it'} to</h3><div className="filters">{s.players.map(x => <button key={x.id} className="filter" onClick={() => to(x.id)}>{x.name}</button>)}<button className="filter" onClick={() => to()}>Party loot</button></div><EditButton item={(i as Row).lib?.id} {...p} /></>
}
function HowMany({ max, verb, go }: { max: number; verb: string; go: (n: number) => void }) {
  const [n, setN] = useState(max)
  return <><Step n={n} max={max} set={setN} /><button className="main wide" onClick={() => go(n)}>{verb} {n === max ? `all ${n}` : n}</button>{n > 1 && <button className="quiet wide" onClick={() => go(1)}>{verb} just 1</button>}</>
}
function Lane({ who, dim, hand, sheet, setSheet, ...p }: DmProps & { who?: Player; dim: (h: Held) => boolean; hand: Hand; sheet?: boolean; setSheet?: (id: string) => void }) {
  const { s, act, show, close, say, srd } = p, id = who?.id ?? 'party', name = who?.name ?? 'Party loot', target = who ? { player: who.id } : {}, called = (h: Held) => realName(s.library, h.item) ?? h.data.name
  const bag = s.inv.filter(i => (i.player ?? undefined) === who?.id).sort((a, b) => called(a).localeCompare(called(b))), on = bag.filter(h => h.worn), rest = bag.filter(h => !h.worn)
  const str = who && numbers(who, sound(who, bag)).sc.find(([k]) => k === 'str')?.[1], load = bag.reduce((n, h) => n + (h.data.wt ?? 0) * h.qty, 0), unknown = bag.filter(h => h.data.wt === undefined).length, most = (str ?? 0) * 15
  const take = (equip: boolean) => (l: Load) => {
    if ('i' in l) return void act('add', { ...target, qty: 1, ...fresh(l.i) })
    const { h } = l; if ((h.player ?? undefined) !== who?.id) { const give = (qty: number) => { void act('give', { inv: h.id, qty, to: who?.id ?? null }); close() }; return h.qty > 1 ? show({ title: `Move ${called(h)} to ${name}`, body: <HowMany max={h.qty} verb="Move" go={give} /> }) : give(1) }
    if (!who || h.worn === equip) return
    if (equip && !canWear(h.data)) return say(`${called(h)} can’t be equipped.`); void wear(bag, h, act, null, who.id) }
  const tile = (h: Held) => <li key={h.id} className={'sq' + tint(h.data) + (dim(h) ? ' dim' : '') + snug(called(h))}><Press aria-label={`${called(h)}${h.qty > 1 ? `, ${h.qty}` : ''}`} title={[called(h), realName(s.library, h.item) && `Players see: ${h.data.name}`, itemLine(h.data)].filter(Boolean).join('\n')} {...hand.lift({ h })} go={() => show({ title: called(h), body: <Thing h={h} {...p} /> })}><b>{called(h)}</b><span>{h.attuned && <i>Attuned</i>}{realName(s.library, h.item) && <i className="as">Disguised</i>}</span>{h.qty > 1 && <em>×{h.qty}</em>}</Press>
    {!canWear(h.data) && !/\(\d+\)$/.test(h.data.name) && <button className="use" aria-label={`Use one ${called(h)}`} onClick={() => void act('drop', { inv: h.id, qty: 1, why: 'used' }, { text: `One ${h.data.name} used.`, act: 'add', a: { ...target, qty: 1, ...same(h) } })}>Use 1</button>}</li>
  return <section className="panel lane" aria-label={who ? `${name}’s bag` : name}><h2>{name}</h2>
    <div className="lane-top">{who ? <><small>{who.line || 'No class yet'}</small><span className="filters"><button className="filter gold" title="Give or take money" onClick={() => show({ title: `${name}’s money`, body: <><p>Has {coins(who.cp ?? 0)}.</p><h3>Give</h3><Money label="Amount to give" verb="Give" go={by => { void act('money', { ...target, by }); close() }} /><h3>Take</h3><Money label="Amount to take" verb="Take" go={n => { void act('money', { ...target, by: -n }); close() }} /></> })}>{coins(who.cp ?? 0)}</button><button className="filter" aria-expanded={sheet} onClick={() => { setSheet?.(sheet ? '' : who.id); scrollTo(0, 0) }}>Sheet</button></span></> : <small>What’s in the Bag of Holding. Any player can take from it.</small>}</div>
    <div className="lane-body" {...hand.spot(id, take(false))}>
      {who && <div className="worn" {...hand.spot(id + ' on', take(true))}><h3>Equipped <small>{on.length}</small></h3>{on.length ? <ul className="squares">{on.map(tile)}</ul> : <p className="help">Drag armor or a weapon here.</p>}</div>}
      {who && <h3>Bag <small>{rest.length}</small></h3>}<ul className="squares">{rest.map(tile)}<li className="sq"><button className="plus" aria-label={who ? `Give ${name} an item` : 'Add to the party loot'} onClick={() => show({ title: who ? `Give ${name} an item` : 'Add to the party loot', body: <AddItem all={[...rowsOf(s.library), ...(srd ?? [])]} add={(d, qty) => { void act('add', { ...target, qty, ...fresh(d) }); close() }} /> })}>Add</button></li></ul></div>
    {most > 0 && <p className={'carry' + (load > most ? ' over' : '')} title={unknown ? `${unknown} of these have no weight set, so they count as 0.` : undefined}><span>Carrying</span><b>{Math.round(load * 10) / 10} of {most} lb</b><i style={{ width: `${Math.min(100, load / most * 100)}%` }} /></p>}</section>
}
