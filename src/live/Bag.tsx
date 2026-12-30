import { useEffect, useRef, useState } from 'react'
import type { Sheet } from '../ui/bits'
import { Part } from '../ui/folds'
import type { Character } from '../rules/character'
import { WEAPON } from '../rules/data'
import { armorClass } from '../rules/engine'
import { canWear, coins, copyOf, isArmor, isService, isShield, isWeapon, KINDS, sellsFor, srdItems, startingGear, swapsOut, slotOf, SLOT_NAME, type Slot } from './items'
import { ItemChips, ItemFacts, Money, PickRow, Section, itemLine, snug, tint, useFind, useLoad } from './parts'
import { Roller } from './Roller'
import { Doll, fill, fitsPlace, Square, useDrag } from './Doll'
import { CoatPick } from './Coat'
import { coatOf, coatOn, dosesLeft, lastsFor } from './magic'
import { dressed } from './Player'
import type { Act, Held, Item, Player, Shop, State, Stock } from './types'

type Props = { s: State; me: Player; c: Character | null; bag: Held[]; act: Act; show: (s: Sheet) => void; close: () => void; tab: string; setTab: (t: string) => void }
const count = (h: { qty: number }) => h.qty > 1 ? ` × ${h.qty}` : ''
/** What equipping or putting away something would change. extra is anything else to take off, such as what was in the slot it was dropped on. */
export const swapPlan = (bag: Held[], h: Held, c: Character | null, extra: Held[] = []) => {
  const off = h.worn ? [h] : [...new Map([...swapsOut(bag, h), ...extra.filter(x => x.id !== h.id)].map(x => [x.id, x])).values()], on = h.worn ? [] : [h], offIds = off.map(x => x.id), next = bag.map(x => offIds.includes(x.id) ? { ...x, worn: false } : x.id === h.id ? { ...x, worn: true } : x)
  return { off, on, offIds, ac: c && [bag, next].map(b => armorClass(dressed(c, b)).value) as [number, number] | null }
}
export const wear = (bag: Held[], h: Held, act: Act, c: Character | null, player?: string, extra: Held[] = []) => {
  const { off, on, offIds, ac } = swapPlan(bag, h, c, extra), gone = off.filter(x => x !== h).map(x => x.data.name)
  return act('wear', { player, on: on.map(x => x.id), off: offIds }, { text: [h.worn ? `${h.data.name} put away.` : `${h.data.name} equipped${gone.length ? `, ${gone.join(' and ')} put away` : ''}.`, ac && (ac[0] !== ac[1] ? `AC ${ac[0]} is now ${ac[1]}.` : (isArmor(h.data) || isShield(h.data) || h.data.ac) && `AC stays ${ac[0]}.`)].filter(Boolean).join(' '), act: 'wear', a: { player, on: offIds, off: on.map(x => x.id) } })
}
/** Everything that can be worn or held, one tap to swap. */
export function Gear({ bag, act, c, player }: { bag: Held[]; act: Act; c: Character | null; player?: string }) {
  const fits = bag.filter(h => canWear(h.data)), groups: [string, Held[]][] = [['Holding', fits.filter(h => isWeapon(h.data) || isShield(h.data))], ['Wearing', fits.filter(h => isArmor(h.data))], ['Magic', fits.filter(h => !h.data.base)]]
  return <div className="gear">{groups.map(([n, l]) => l.length > 0 && <div key={n}><h3>{n}</h3><div className="filters">{l.map(h => <button key={h.id} className="filter" aria-pressed={h.worn} onClick={() => void wear(bag, h, act, c, player)}>{h.data.name}{h.worn && h.data.att && !h.attuned ? ' (not attuned)' : ''}</button>)}</div></div>)}</div>
}
export function Bag(p: Props) {
  const { s, me, c, bag, act, show, close, tab, setTab } = p, stash = s.inv.filter(i => !i.player), all = useLoad(srdItems), [q, setQ] = useState(''), [dress, setDress] = useState(false)
  // A fresh kit goes on by itself: armor, shield, and the first weapon that leaves a hand for the shield.
  useEffect(() => { if (!dress || !bag.length) return; setDress(false); const armor = bag.find(h => isArmor(h.data)), shield = bag.find(h => isShield(h.data)), arms = bag.filter(h => isWeapon(h.data)), two = (h: Held) => !!WEAPON.get(h.data.base ?? '')?.props.includes('two-handed'), arm = (shield && arms.find(h => !two(h))) || arms[0]; const on = [armor, arm, !arm || !two(arm) ? shield : undefined].flatMap(h => h ? [h.id] : []); if (on.length) void act('wear', { on, off: [] }) }, [dress, bag, act])
  // Things of one kind sit together, so there is no need for a heading over each.
  const order = Object.keys(KINDS), at = (h: Held) => { const i = order.indexOf(h.data.kind); return i < 0 ? order.length : i }, sorted = (l: Held[]) => [...l].sort((a, b) => at(a) - at(b) || a.data.name.localeCompare(b.data.name))
  const words = q.trim().toLowerCase(), found = (h: Held) => h.data.name.toLowerCase().includes(words), on = sorted(bag.filter(h => h.worn)), rest = sorted(bag.filter(h => !h.worn && found(h)))
  const live = useRef(p); live.current = p
  const open = (h: Held) => show({ title: h.data.name, body: <One h={h} {...p} now={() => live.current} /> })
  // Which things the player put in the off hand or on the other ring finger. The table only knows that they are worn, so this device remembers where.
  const OFF = 'player-companion.offhand', [second, setSecond] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(OFF) ?? '[]') } catch { return [] } })
  const side = (id: string, other: boolean) => { const l = [...second.filter(x => x !== id), ...(other ? [id] : [])].slice(-20); setSecond(l); try { localStorage.setItem(OFF, JSON.stringify(l)) } catch { /* only the memory of it is lost */ } }
  const inSlot = (key: string) => fill(on, second).place[key]
  // What the last change did to Armor Class, shown under the body until the next one.
  const [was, setWas] = useState<{ name: string; from: number; to: number; dull: boolean } | null>(null)
  const put = (h: Held, key?: string) => {
    const there = key ? inSlot(key) : undefined, plan = swapPlan(bag, h, c, there && there.id !== h.id ? [there] : [])
    side(h.id, key === 'off' || key === 'ring2')
    if (h.worn && key && key !== 'bag') return     // already on, only moved to the other side
    setWas(plan.ac ? { name: h.data.name, from: plan.ac[0], to: plan.ac[1], dull: !h.worn && dull(h) } : null)
    void wear(bag, h, act, c, undefined, there && !h.worn ? [there] : [])
  }
  const { drag, lift, held } = useDrag((h, to) => { if (to === 'bag') { if (h.worn) put(h) } else if (fitsPlace(h, to)) put(h, to) })
  const preview = (() => {
    if (drag && drag.over && c) { const h = drag.h; if (drag.over === 'bag' && h.worn) return <Change label={`Put away ${h.data.name}`} ac={swapPlan(bag, h, c).ac!} />; if (fitsPlace(h, drag.over) && !h.worn) { const there = inSlot(drag.over); return <Change label={`Equip ${h.data.name}`} ac={swapPlan(bag, h, c, there ? [there] : []).ac!} /> } }
    if (drag) return <p className="help">Drop it on a lit place to equip it, or on your bag to put it away.</p>
    return was ? <><Change label={`${was.name}:`} ac={[was.from, was.to]} />{was.dull && <p className="help">Its magic does nothing until you attune to it. Tap it to attune.</p>}</> : <p className="help">Press and hold something, then drag it on or off. Tap it to see more.</p>
  })()
  const pickFor = (slot: Slot, key: string) => { const l = bag.filter(h => !h.worn && fitsPlace(h, key)); show({ title: SLOT_NAME[slot], body: l.length ? <ul className="rows">{l.map(h => { const ac = swapPlan(bag, h, c).ac; return <li key={h.id}><button onClick={() => { put(h, key); close() }}><span><b>{h.data.name}</b><small>{itemLine(h.data)}{ac && ac[0] !== ac[1] ? `. AC ${ac[0]} → ${ac[1]}` : ''}</small></span><strong className="tag">Equip</strong></button></li> })}</ul> : <p>Nothing in your bag goes here.</p> }) }
  const squares = (l: Held[]) => <ul className="squares">{l.map(h => <Square key={h.id} h={h} open={open} lift={lift} />)}</ul>
  const tabs = [['mine', 'My things'], ['stash', `Party loot${stash.length ? ` (${stash.length})` : ''}`], ...(s.shops.length || tab === 'shops' ? [['shops', s.shops.length > 1 ? 'Shops' : 'Shop']] : [])]
  const kit = s.selfServe && c && !bag.length && all ? startingGear(c, all) : null
  return <>
    <section className="hero purse"><div className="who"><h1>{coins(me.cp ?? 0)}</h1><p>{me.name}’s money</p></div><div className="filters"><button className="filter" onClick={() => show({ title: 'Your money', body: <Purse {...p} /> })}>{s.selfServe ? 'Add or spend' : 'Spend or give'}</button></div></section>
    <div className={'seg' + (tabs.length === 2 ? ' two' : '')}>{tabs.map(([id, n]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{n}</button>)}</div>
    {tab === 'mine' ? <>
      <Section className="on-body" title="Equipped" keep="b:worn" brief={`AC ${me.ac}`} side={<span>AC {me.ac}</span>}><Doll on={on} second={second} drag={drag} lift={lift} open={open} pick={pickFor} preview={preview}>{!c && <p className="help">Add your character to have your Armor Class change with your gear.</p>}</Doll></Section>
      <div data-drop={drag?.h.worn ? 'bag' : undefined} className={drag?.h.worn ? 'dropbag' + (drag.over === 'bag' ? ' over' : '') : undefined}><Section title="In your bag" keep="b:bag" brief={`${rest.length} ${rest.length === 1 ? 'thing' : 'things'}`} side={s.selfServe && <button onClick={() => show({ title: 'Add an item', body: <AddItem all={all} add={(data, qty) => { void act('add', { data: copyOf(data), qty }); close() }} /> })}>Add an item</button>}>
        {kit && kit.items.length > 0 && <><p>Your bag is empty. Want to start with your class and background kit?</p><button className="main wide" onClick={async () => { for (const i of kit.items) if (!await act('add', { data: copyOf(i.data), qty: i.qty })) return; setDress(true); if (!me.cp && kit.cp) await act('money', { by: kit.cp, why: 'starting gold' }) }}>Add my starting kit{!me.cp && kit.cp ? ` and ${coins(kit.cp)}` : ''}</button></>}
        {!bag.length && !kit && <p className="help">Nothing yet. {s.selfServe ? 'Your DM can hand you things, and you can add what is on your paper sheet.' : 'Your DM hands you things, and they show up here.'}</p>}
        {bag.length > 16 && <input type="search" aria-label="Search your bag" placeholder="Search your bag" value={q} onChange={e => setQ(e.target.value)} />}
        {rest.length ? squares(rest) : bag.length > 0 && <p className="help">{words ? 'Nothing here has that name.' : 'Everything you own is equipped.'}</p>}</Section></div></>
    : tab === 'stash' ? <Section title="Party loot"><p className="help">What’s in the Bag of Holding. Anyone in the party can take from it.</p>{stash.length ? squares(sorted(stash)) : <p>It is empty. Open one of your things to put it here.</p>}</Section>
    : <Shops {...p} />}
    {held}
  </>
}
const dull = (h: Held) => !!h.data.att && !h.attuned
/** Armor Class before and after. */
function Change({ label, ac: [a, b] }: { label: string; ac: [number, number] }) {
  const d = b - a
  return <p className={'acchange' + (d > 0 ? ' up' : d < 0 ? ' down' : '')} role="status"><span>{label}</span><b>AC {a === b ? `stays ${a}` : `${a} → ${b}`}</b>{d !== 0 && <em>{d > 0 ? '+' : '−'}{Math.abs(d)}</em>}</p>
}
function Purse({ s, me, act, close }: Props) {
  const others = s.players.filter(p => p.id !== me.id), [to, setTo] = useState(others[0]?.id ?? '')
  return <><p>You have <b>{coins(me.cp ?? 0)}</b>. Type amounts like 12 gp 5 sp.</p>{s.selfServe && <><h3>Found or earned</h3><Money label="Amount to add" verb="Add" go={by => { void act('money', { by }); close() }} /></>}<h3>Spent</h3><Money label="Amount spent" verb="Spend" go={n => { void act('money', { by: -n }); close() }} />
    {others.length > 0 && <><h3>Give to</h3><div className="filters">{others.map(o => <button key={o.id} className="filter" aria-pressed={to === o.id} onClick={() => setTo(o.id)}>{o.name}</button>)}</div><Money label="Amount to give" verb="Give" go={cp => { void act('pay', { to, cp }); close() }} /></>}</>
}
function One({ h, s, me, c, bag, act, close, now }: Props & { h: Held; now: () => Pick<Props, 'me' | 's'> }) {
  const plan = canWear(h.data) && h.player === me.id ? swapPlan(bag, h, c) : null
  const mine = h.player === me.id, [qty, setQty] = useState(1), [note, setNote] = useState(h.note), heal = h.data.text?.match(/regains? (\d+d\d+(?: ?\+ ?\d+)?) Hit Points/i)?.[1], [drink, setDrink] = useState(false), coat = mine ? coatOf(h.data) : undefined, [coating, setCoating] = useState(false), on = mine ? coatOn(h, me.used) : null
  const run = (act_: string, a: object) => { void act(act_, a); close() }, others = s.players.filter(p => p.id !== me.id)
  if (drink) return <Roller ask={{ title: h.data.name, dmg: `${heal} healing`, extras: [], note: 'Drinking it takes a Bonus Action.', apply: n => void act('hp', { by: n }) }} tell={text => void act('roll', { text })} done={() => run('drop', { inv: h.id, qty: 1, why: 'used' })} />
  if (coating) return <CoatPick h={h} bag={bag} now={now} act={act} close={close} />
  return <><ItemFacts i={h.data} />{on && <p className="lasting"><b>Coated with {on.name}.</b> +{on.dice} {on.type} on {lastsFor(on)}.</p>}
    {!mine ? <button className="main wide" onClick={() => run('give', { inv: h.id, qty, to: me.id })}>Take {qty === h.qty && qty > 1 ? 'all' : qty}</button> : <div className="stack">
      {canWear(h.data) && <button className="main" onClick={() => { void wear(bag, h, act, c); close() }}>{h.worn ? 'Put it away' : 'Equip it'}</button>}
      {plan?.ac && (plan.ac[0] !== plan.ac[1] || isArmor(h.data) || isShield(h.data) || !!h.data.ac) && <Change label={h.worn ? 'If you put it away:' : 'If you equip it:'} ac={plan.ac} />}
      {!h.worn && dull(h) && canWear(h.data) && <p className="help">Its magic does nothing until you attune to it.</p>}
      {h.data.att && (h.attuned ? <button className="quiet" onClick={() => run('item', { inv: h.id, attuned: false })}>End attunement</button> : <p className="help">To attune, pick it when you take a short rest ({bag.filter(x => x.attuned).length} of 3 used).</p>)}
      {heal ? <button className="main" onClick={() => setDrink(true)}>Drink one</button> : coat ? <button className="main" onClick={() => setCoating(true)}>Put it on a weapon <small>{dosesLeft(h, me.used)} left</small></button> : !canWear(h.data) && <button className="quiet" onClick={() => run('drop', { inv: h.id, qty: 1, why: 'used' })}>Use one</button>}</div>}
    {h.qty > 1 && <><h3>How many?</h3><div className="filters">{[...new Set([1, 5, 10, Math.floor(h.qty / 2), h.qty])].filter(n => n > 0 && n <= h.qty).sort((a, b) => a - b).map(n => <button key={n} className="filter" aria-pressed={qty === n} onClick={() => setQty(n)}>{n === h.qty ? `All ${n}` : n}</button>)}</div></>}
    {mine && <><h3>Give {qty > 1 ? qty : 'it'} to</h3><div className="filters">{others.map(o => <button key={o.id} className="filter" onClick={() => run('give', { inv: h.id, qty, to: o.id })}>{o.name}</button>)}<button className="filter" onClick={() => run('give', { inv: h.id, qty, to: null })}>Party loot</button></div>
      <label className="field">Your note<input value={note} onChange={e => setNote(e.target.value)} onBlur={() => note !== h.note && void act('item', { inv: h.id, note })} placeholder="Where it came from, what you plan to do" /></label>
      <button className="quiet danger wide" onClick={() => { void act('drop', { inv: h.id, qty }, s.selfServe ? { text: `${h.data.name} removed.`, act: 'add', a: { data: h.data, qty } } : undefined); close() }}>Remove {qty > 1 ? qty : 'it'} from my bag</button></>}</>
}
/** Look something up, or write it down in a few words. */
export function AddItem({ all, add, look }: { all: Item[] | null; add: (i: Item, qty: number) => void; look?: (i: Item) => void }) {
  const { q, setQ, hits } = useFind(all), [qty, setQty] = useState('1'), n = Math.max(1, +qty || 1), t = q.trim()
  return <><div className="oneline"><input type="search" autoFocus aria-label="Item name" placeholder="Rope, longsword, potion…" value={q} onChange={e => setQ(e.target.value)} /><input className="num" aria-label="How many" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))} /></div>
    {t && <ul className="rows">{hits.slice(0, 30).map(i => look ? <PickRow key={i.id} i={i} look={() => look(i)} add={() => add(i, n)} verb={`Add${n > 1 ? ` ${n}` : ''}`} /> : <li key={i.id}><button onClick={() => add(i, n)}><span><b>{i.name}</b><small>{itemLine(i)}</small></span><strong className="tag">Add{n > 1 ? ` ${n}` : ''}</strong></button></li>)}<li><button onClick={() => add({ name: t[0].toUpperCase() + t.slice(1), kind: 'gear' }, n)}><span><b>{t}</b><small>Write it down just like this</small></span><strong className="tag">Add{n > 1 ? ` ${n}` : ''}</strong></button></li></ul>}</>
}
function Shops({ s, me, bag, act, show, close }: Props) {
  const [q, setQ] = useState(''), [selling, setSelling] = useState(false), t = q.trim().toLowerCase(), work = (x: Shop) => x.stock.filter(isService), goods = (x: Shop) => x.stock.filter(k => !isService(k))
  // A big shop is sorted onto shelves by kind, each of which opens by itself.
  const shelves = (x: Shop) => { const l = goods(x), by = new Map<string, Stock[]>(); for (const k of l) by.set(k.data.kind, [...by.get(k.data.kind) ?? [], k]); return l.length > 12 ? [...by] : [] }
  const card = (k: Stock) => { const out = k.qty === 0, dear = (me.cp ?? 0) < k.price; return <li key={k.id}><button className="card split" disabled={out} onClick={() => show({ title: k.data.name, body: <Buy k={k} cp={me.cp ?? 0} buy={qty => { void act('buy', { stock: k.id, qty }).then(ok => ok && close()) }} /> })}><b className="card-name">{k.data.name}</b><ItemChips i={k.data} more={[k.qty !== null && k.qty > 0 && `${k.qty} left`]} /><strong className={'price' + (dear || out ? ' dear' : '')}>{out ? 'Sold out' : coins(k.price)}</strong></button></li> }
  if (!s.shops.length) return <Section title="Shops"><p>No shop is open right now. Your DM opens one when you visit it.</p></Section>
  return <><div className="seg two"><button aria-pressed={!selling} onClick={() => setSelling(false)}>Buy</button><button aria-pressed={selling} onClick={() => setSelling(true)}>Sell</button></div>
    {s.shops.map(shop => selling ? <Section key={shop.id} title={`Sell to ${shop.name}`} keep={'sell:' + shop.id}>{!shop.offers ? <SellList shop={shop} bag={bag} act={act} show={show} close={close} /> : <p>Offers only. Tell your DM what you want to sell, and they will name a price.</p>}</Section> : <Section key={shop.id} title={shop.name} keep={'shop:' + shop.id} brief={[work(shop).length && `${work(shop).length} ${work(shop).length === 1 ? 'service' : 'services'}`, `${goods(shop).length} for sale`].filter(Boolean).join(', ')}>{shop.blurb && <p className="help">{shop.blurb}</p>}{work(shop).length > 0 && <><Part title="Services" keep={`shop:${shop.id}:services`} brief={work(shop).map(k => k.data.name).join(', ')}><ul className="cards">{work(shop).map(card)}</ul></Part>{goods(shop).length > 0 && !shelves(shop).length && <h3>For sale</h3>}</>}{goods(shop).length > 12 && <input type="search" aria-label={`Search ${shop.name}`} placeholder="Search this shop" value={q} onChange={e => setQ(e.target.value)} />}
    {!t && shelves(shop).map(([kind, l]) => <Part key={kind} title={KINDS[kind] ?? 'Other things'} keep={`shop:${shop.id}:${kind}`} tucked brief={`${l.length} for sale`}><ul className="cards">{l.map(card)}</ul></Part>)}
    {(t || !shelves(shop).length) && <ul className="cards">{goods(shop).filter(k => !t || goods(shop).length <= 12 || k.data.name.toLowerCase().includes(t)).map(card)}</ul>}{!shop.stock.length && <p>The shelves are empty.</p>}</Section>)}</>
}
function SellList({ shop, bag, act, show, close }: Pick<Props, 'bag' | 'act' | 'show' | 'close'> & { shop: Shop }) {
  const can = bag.filter(h => sellsFor(shop, h.data, h.qty) > 0), cannot = bag.length - can.length
  return <><ul className="cards">{can.map(h => <li key={h.id}><button className="card split" onClick={() => show({ title: h.data.name, body: <Sell h={h} shop={shop} sell={qty => { void act('drop', { inv: h.id, qty, shop: shop.id }).then(ok => ok && close()) }} /> })}><b className="card-name">{h.data.name}{count(h)}</b><ItemChips i={h.data} more={[h.worn && 'Equipped', h.attuned && 'Attuned']} /><strong className="price">{coins(sellsFor(shop, h.data, h.qty))}</strong></button></li>)}</ul>
    {!can.length && <p>Nothing in your bag has a set price here.</p>}{cannot > 0 && <p className="help">{cannot} {cannot === 1 ? 'thing has' : 'things have'} no set price. Ask your DM what the shop would pay.</p>}</>
}
function Sell({ h, shop, sell }: { h: Held; shop: Shop; sell: (n: number) => void }) {
  const [n, setN] = useState(1), get = sellsFor(shop, h.data, n)
  return <><ItemFacts i={h.data} />{h.worn && <p>You have this equipped.</p>}
    {h.qty > 1 && <span className="step"><button aria-label="One less" disabled={n <= 1} onClick={() => setN(n - 1)}>−</button><output>{n}</output><button aria-label="One more" disabled={n >= h.qty} onClick={() => setN(n + 1)}>+</button></span>}
    <button className="main wide" disabled={!get} onClick={() => sell(n)}>{get ? `Sell ${n > 1 ? `${n} ` : ''}for ${coins(get)}` : 'Not worth a copper on its own'}</button></>
}
function Buy({ k, cp, buy }: { k: Stock; cp: number; buy: (n: number) => void }) {
  const [n, setN] = useState(1), max = Math.min(k.qty ?? 999, k.price ? Math.floor(cp / k.price) : 999)
  return <>{isService(k) ? <p>{k.data.text}</p> : <ItemFacts i={k.data} />}<p>You have {coins(cp)}. {max > 0 ? `After this you will have ${coins(cp - k.price * n)}.` : `You need ${coins(k.price - cp)} more.`}</p>
    {isService(k) && <p>Pay here, and your DM takes care of the work.</p>}{max > 1 && !isService(k) && <span className="step"><button aria-label="One less" disabled={n <= 1} onClick={() => setN(n - 1)}>−</button><output>{n}</output><button aria-label="One more" disabled={n >= max} onClick={() => setN(n + 1)}>+</button></span>}
    <button className="main wide" disabled={max < 1} onClick={() => buy(n)}>{isService(k) ? 'Pay' : 'Buy'} {n > 1 ? `${n} ` : ''}{isService(k) ? '' : 'for '}{coins(k.price * n)}</button></>
}
