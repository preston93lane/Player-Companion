import { Fragment, useState } from 'react'
import { resources, slots } from '../rules/engine'
import { ask, int } from './Ask'
import { importBackup } from './backup'
import { AddItem, Gear, wear } from './Bag'
import { conditionSheet, type DmProps } from './Dm'
import { Give } from './DmBags'
import { inBag, ItemPage, rowOf } from './DmItem'
import { canWear, coins, copyOf, realName, rowsOf, sellsFor } from './items'
import { useOpened } from './DmFight'
import { Quick } from './Mine'
import { Numbers, PcSheet, Traits, numbers } from './PcSheet'
import { FoldAll, Section, Tools } from '../ui/folds'
import { Bar, Guard, Money, Star, condName } from './parts'
import { HpPad } from './Play'
import { dressed } from './Player'
import { present, type Act, type Held, type Player } from './types'

export const joinLink = (code: string) => `${location.origin}${location.pathname}#join=${code}`
export function DmParty(p: DmProps) {
  const { s, act, show, close, say, srd } = p, [name, setName] = useState(''), [busy, setBusy] = useState(false)
  const opened = useOpened(), bring = async (text: string) => { close(); setBusy(true); try { say(`${await importBackup(text, act, s)} brought in.`) } catch (e) { say(e instanceof SyntaxError ? 'That file is not a DM Screen backup.' : (e as Error).message) } setBusy(false) }
  return <>
    <div className="dm-bar"><Tools label="Add players and settings" keep="dm:partytools" open={!s.players.length}><form className="oneline" onSubmit={async e => { e.preventDefault(); if (name.trim() && await act('player', { name: name.trim() })) setName('') }}><input aria-label="New player's character name" placeholder="Character name" value={name} onChange={e => setName(e.target.value)} /><button className="main" disabled={!name.trim()}>Add player</button></form>
      <button className="quiet" disabled={busy} onClick={() => show({ title: 'Import from your DM Screen', body: <Import go={t => void bring(t)} /> })}>{busy ? 'Bringing it in…' : 'Import from DM Screen'}</button><span className="push" /><button className="quiet" aria-pressed={s.selfServe} title="When this is off, only you can add gold and items" onClick={() => void act('selfserve', { on: !s.selfServe }).then(ok => ok && say(s.selfServe ? 'Only you can add gold and items now.' : 'Players can add their own gold and items until you turn this off.'))}>{s.selfServe ? 'Players can add gold and items: on' : 'Players can add gold and items: off'}</button><button className="quiet" disabled={!present(s.players).length} onClick={() => show({ title: 'Give everyone money', body: <><p>Each player gets this much.</p><Money label="Amount each" verb="Give each" go={async by => { close(); for (const x of present(s.players)) await act('money', { player: x.id, by }) }} /></> })}>Pay everyone</button></Tools><FoldAll /></div>
    {!s.players.length && <section className="panel"><h2>Add your players</h2><div className="panel-body"><p>Add each character by name, or import the backup from your DM Screen’s Parties tab. Each one gets a code to join with on a phone or iPad.</p></div></section>}
    <div className="party">{present(s.players).map(x => <Guard key={x.id} name={x.name}><Card x={x} opened={opened} {...p} /></Guard>)}</div>
    {s.players.some(x => x.extra?.away) && <section className="panel"><h2>Away</h2><ul className="rows panel-body">{s.players.filter(x => x.extra?.away).map(x => <li key={x.id} className="res"><span><b>{x.name}</b></span><button className="filter" onClick={() => void act('extra', { player: x.id, set: { away: null } }).then(ok => ok && say(`${x.name} is back.`))}>Bring back</button></li>)}</ul></section>}
  </>
}
/** Gives Heroic Inspiration and tells that player, or takes it back. */
export const inspire = async (act: Act, x: Player) => { const on = !x.used?.insp; if (await act('used', { player: x.id, set: { insp: on || null } }) && on) await act('say', { player: x.id, text: x.name + ' has Heroic Inspiration. Spend it to reroll a die.' }) }
/** The character, or nothing if what the player saved cannot be worked out. One bad sheet must never blank this screen. */
export function sound(x: Player, bag: Held[]) { try { const c = x.sheet ? dressed(x.sheet, bag) : null; if (c) { slots(c); resources(c) } return c } catch { return null } }
/** The DM Screen hands its backup over as copied text or as a file, so both work. */
export function Import({ go, brew }: { go: (t: string) => void; brew?: boolean }) {
  const [t, setT] = useState('')
  return <><p>{brew ? 'On your DM Screen, open Homebrew and choose Copy entries. Paste them here, or pick the file. Monsters that are already here are left alone.' : 'On your DM Screen, open Parties and choose Copy backup. Paste it here, or pick the file. Players, encounters and loot scenes that are already here are left alone. Homebrew monsters are copied separately, on the Homebrew tab.'}</p><form onSubmit={e => { e.preventDefault(); go(t) }}><label className="field">{brew ? 'Paste your monsters' : 'Paste your backup'}<textarea rows={5} autoFocus value={t} onChange={e => setT(e.target.value)} /></label><button className="main wide" disabled={!t.trim()}>Bring it in</button></form><label className="quiet wide file">Choose a file<input type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; if (f) void f.text().then(go) }} /></label></>
}
function Card({ x, opened, ...p }: DmProps & { x: Player; opened: ReturnType<typeof useOpened> }) {
  const { s, act, show, close, say, srd } = p, bag = s.inv.filter(i => i.player === x.id), c = sound(x, bag), used = x.used ?? {}, target = { player: x.id }
  const left = [...(c ? [...slots(c).map(k => [`Level ${k.lv}`, k.n, Number(used[`slot:${k.lv}`] ?? 0)] as const), ...resources(c).map(r => [r.name.replace(/ \(.*/, ''), r.max, Number(used['res:' + r.name] ?? 0)] as const)] : []), ...(used.own ?? []).map(o => [o.n, o.max, o.u] as const)]
  const code = () => show({ title: `${x.name} joins with`, body: <Code x={x} act={act} close={close} /> })
  return <Section className="person" title={x.name} keep={'person:' + x.id} tucked brief={`${x.hp}/${x.max_hp} HP, AC ${x.ac}${x.conditions.length ? ', ' + x.conditions.map(condName).join(', ') : ''}`} side={<button onClick={code}>{x.seen_at ? x.code : 'Invite'}</button>}>
    <p className="help">{x.line || 'No class yet'}</p>
    <button className="life" onClick={() => show({ title: `${x.name}: hit points`, body: <HpPad me={x} go={(a, v) => { void act(a, { ...target, ...v }); close() }} /> })}><span><b>{x.hp}</b> / {x.max_hp}{x.temp > 0 && ` +${x.temp}`}</span><Bar hp={x.hp} max={x.max_hp} temp={x.temp} /></button>
    <dl className="trio"><div><dt>AC</dt><dd>{x.ac}</dd></div><div><dt>Passive</dt><dd>{x.pp}</dd></div><div><dt>Money</dt><dd>{coins(x.cp ?? 0)}</dd></div></dl>
    <Numbers x={x} c={c} /><Traits x={x} {...p} />
    {left.length > 0 && <p className="left">{left.map(([n, m, u]) => <span key={n}>{n} <b>{Math.max(0, m - u)}/{m}</b></span>)}</p>}
    <div className="filters"><Star className="filter" name={`${x.name}: `} on={!!used.insp} flip={() => void inspire(act, x)} /><button className="filter" onClick={() => show(conditionSheet(`${x.name}: conditions`, x.conditions, list => void act('conditions', { ...target, list })))}>{x.conditions.map(condName).join(', ') || 'Conditions'}</button>
      <button className="filter" onClick={() => show({ title: `${x.name}’s money`, body: <><p>Has {coins(x.cp ?? 0)}.</p><h3>Give</h3><Money label="Amount to give" verb="Give" go={by => { void act('money', { ...target, by }); close() }} /><h3>Take</h3><Money label="Amount to take" verb="Take" go={n => { void act('money', { ...target, by: -n }); close() }} /></> })}>Money</button>
      <button className="filter" onClick={() => show({ title: `Give ${x.name} an item`, body: <AddItem look={i => show({ title: i.name, body: <Give i={i} {...p} /> })} all={[...rowsOf(s.library), ...(srd ?? [])]} add={(d, qty) => { void act('add', d.id?.startsWith('own:') ? { ...target, item: d.id.slice(4), qty } : { ...target, data: copyOf(d), qty }); close() }} /> })}>Give an item</button>
      <button className="filter" aria-expanded={opened.has('p' + x.id)} onClick={() => opened.flip('p' + x.id)}>{opened.has('p' + x.id) ? 'Hide' : 'Show'} character sheet</button>
      {!c && <button className="filter" onClick={() => { const n = numbers(x, null); ask(p, `${x.name}: abilities and passives`, [...n.sc.map(([k, v]) => ({ k, label: k.toUpperCase(), type: 'number' as const, value: v ?? 10 })), { k: 'pp', label: 'Passive Perception', type: 'number', value: n.pp }, { k: 'pi', label: 'Passive Insight', type: 'number', value: n.pi ?? 10 }, { k: 'pv', label: 'Passive Investigation', type: 'number', value: n.pv ?? 10 }, { k: 'sdc', label: 'Spell save DC (blank if none)', type: 'number', value: n.sdc ?? '' }], 'Save', d => { if (int(d.pp, 10) !== n.pp) void act('stats', { ...target, pp: int(d.pp, 10) }); void act('extra', { ...target, set: { sc: Object.fromEntries(n.sc.map(([k]) => [k, int(d[k], 10)])), pi: int(d.pi, 10), pv: int(d.pv, 10), sdc: d.sdc.trim() ? int(d.sdc) : null } }) }) }}>Abilities</button>}
      <button className="filter" onClick={async () => { if (!await act('extra', { ...target, set: { away: true } })) return; for (const f of s.foes.filter(f => f.player_id === x.id)) await act('delfoe', { id: f.id }); say(`${x.name} is marked away.`) }}>Mark away</button>
      <button className="filter" onClick={() => show({ title: x.name, body: <><Quick me={x} save={a => void act('stats', { ...target, ...a })} />{x.sheet && <p className="help">{x.name} has a full character sheet, so these numbers follow it. Changes here last until their app next updates.</p>}<button className="quiet danger wide" onClick={() => show({ title: `Remove ${x.name}?`, body: <><p>This deletes {x.name}, their bag and their money from the campaign. It can’t be undone.</p><button className="quiet danger wide" onClick={() => { void act('delplayer', target); close() }}>Delete {x.name} for good</button></> })}>Remove this player</button></> })}>Edit</button></div>
    {opened.has('p' + x.id) && <PcSheet x={x} c={c} opened={opened} {...p} />}
    <h3>Bag</h3>{bag.some(h => h.worn) && <p className="help">Equipped: {bag.filter(h => h.worn).map((h, i) => { const name = realName(s.library, h.item) ?? h.data.name; return <Fragment key={h.id}>{i > 0 && ', '}<button className="link inline" onClick={() => show({ title: name, body: <Thing h={h} {...p} /> })}>{name}</button></Fragment> })}</p>}<button className="quiet wide" onClick={() => p.go('bags')}>Open the bags ({bag.length} {bag.length === 1 ? 'thing' : 'things'})</button></Section>
}
function Code({ x, act, close }: { x: Player; act: DmProps['act']; close: () => void }) {
  const [ok, setOk] = useState(''), link = joinLink(x.code!)
  return <><p className="code">{x.code}</p><p>On their phone or iPad, {x.name} opens this link, or opens the app and types the code. Adding the page to the Home Screen makes it work like an app.</p><input readOnly aria-label="Join link" value={link} onFocus={e => e.target.select()} />
    <button className="main wide" onClick={() => navigator.clipboard.writeText(link).then(() => setOk('Copied. Paste it into a message to them.'), () => setOk('Select the link above and copy it.'))}>Copy the link</button><p role="status">{ok}</p><button className="link" onClick={() => { void act('newcode', { player: x.id }); close() }}>Make a new code, so the old one stops working</button></>
}
export function Thing({ h, ...p }: DmProps & { h: Held }) {
  const { s, act, close } = p, row = rowOf(s, h.item), who = s.players.find(x => x.id === h.player), bag = s.inv.filter(i => i.player === h.player), run = (a: string, v: object) => { void act(a, v); close() }, [n, setN] = useState(1), qty = Math.min(n, h.qty), [at, setAt] = useState(''), shop = s.shops.find(x => x.id === at) ?? s.shops.find(x => x.open) ?? s.shops[0], worth = shop ? sellsFor(shop, h.data, qty) : 0
  return <ItemPage i={row ?? h.data} place={inBag(p, h)} {...p}>{h.note && <p>Their note: {h.note}</p>}
    {h.qty > 1 && <><h3>How many?</h3><span className="step"><button aria-label="One less" disabled={qty <= 1} onClick={() => setN(qty - 1)}>−</button><output>{qty}</output><button aria-label="One more" disabled={qty >= h.qty} onClick={() => setN(qty + 1)}>+</button></span></>}
    <h3>Move {h.qty > 1 ? qty : 'it'} to</h3><div className="filters">{present(s.players).filter(x => x.id !== h.player).map(x => <button key={x.id} className="filter" onClick={() => run('give', { inv: h.id, qty, to: x.id })}>{x.name}</button>)}{h.player && <button className="filter" onClick={() => run('give', { inv: h.id, qty, to: null })}>Party loot</button>}</div>
    {who && <>{canWear(h.data) && <><h3>Equipped</h3><Gear bag={bag.filter(x => x.id === h.id)} act={(a, v, u) => a === 'wear' ? wear(bag, h, act, null, who.id) : act(a, v, u)} c={null} player={who.id} /></>}{shop && <><h3>Sell {h.qty > 1 ? qty : 'it'} to a shop</h3>{s.shops.length > 1 && <select aria-label="Which shop buys it" value={shop.id} onChange={e => setAt(e.target.value)}>{s.shops.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      {worth > 0 && <button className="main wide" disabled={worth > (shop.cash ?? 0)} onClick={() => run('drop', { inv: h.id, qty, shop: shop.id, price: worth })}>Sell for {coins(worth)}</button>}<Money label="Another price" verb="Sell for" go={price => run('drop', { inv: h.id, qty, shop: shop.id, price })} /><p className="help">{shop.name} has {coins(shop.cash ?? 0)} left to spend.</p></>}</>}
    <button className="quiet danger wide" onClick={() => { void act('drop', { inv: h.id, qty }, { text: `${h.data.name} taken away.`, act: 'add', a: { player: h.player ?? undefined, qty, ...(h.item ? { item: h.item } : { data: h.data }) } }); close() }}>Take {h.qty > 1 ? qty : 'it'} away</button></ItemPage>
}
