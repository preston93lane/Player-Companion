import { useEffect, useMemo, useRef, useState } from 'react'
import { abName } from '../rules/meta'
import { areaName } from './aim'
import { GroupSave } from './DmSave'
import { ask, int } from './Ask'
import type { DmProps } from './Dm'
import { srdMonsters } from './items'
import { bigList, crText, homebrew, rollHp } from './monsters'
import { onPhone, Tools } from '../ui/folds'
import { CONDITIONS, Edit, Star, condName, useLoad } from './parts'
import { PcSheet, Traits, slotSum } from './PcSheet'
import { dressed } from './Player'
import { dmDice, saveDmDice, toss } from './dice'
import { diceSheet } from './DicePick'
import { LairSheet, MonsterSheet, OffTurn } from './DmTurn'
import { readMoves } from './moves'
import { guardOf, sameGuard } from './harm'
import { savesDue } from './powers'
import { endFight, setSpent, spentOf, startTurn } from './spent'
import { inspire } from './DmParty'
import { present, type Foe, type LogLine, type Monster, type Player, type Saved, type State } from './types'

/** The ten the DM Screen has, in its order. Others a player sets on their phone show up after them. */
const TEN: [id: string, icon: string][] = [['concentrating', '🧠'], ['prone', '⬇️'], ['poisoned', '🤢'], ['restrained', '🕸️'], ['stunned', '💫'], ['blinded', '🙈'], ['charmed', '💘'], ['frightened', '😱'], ['paralyzed', '🧊'], ['invisible', '👻']]
export const pack = (m: Monster, hp = m.hp): object => ({ name: m.name, ac: m.ac, max_hp: hp, init_bonus: m.init ?? 0, ref: m.src === '5.5e' ? 'srd:' + m.id : m.id, ...(m.src === '5.5e' || m.id.startsWith('own:') ? {} : { data: m }) })
/** What is folded open, remembered on this computer. A card on the board starts open, so there an "f" key means the opposite: folded to its name. */
export function useOpened() {
  const KEY = 'player-companion.dm-open', [set, setSet] = useState(() => { try { return new Set<string>(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return new Set<string>() } })
  return { has: (k: string) => set.has(k), flip: (k: string, on = !set.has(k)) => { if (on === set.has(k)) return; setSet(was => { const n = new Set(was); on ? n.add(k) : n.delete(k); try { localStorage.setItem(KEY, JSON.stringify([...n].slice(-300))) } catch { /* only the memory of it is lost */ } return n }) } }
}
type Opened = ReturnType<typeof useOpened>
/** On a phone it is the other way round: every card starts as its name, and "g" marks the ones left open. */
const cardShut = (o: Opened, id: string) => onPhone() ? !o.has('g' + id) : o.has('f' + id)
const shutCard = (o: Opened, id: string, shut: boolean) => onPhone() ? o.flip('g' + id, !shut) : o.flip('f' + id, shut)

/** The DM Screen's tracker: same bar, same cards, same order of work. What the live table adds sits in one line under the bar. */
export function DmFight(p: DmProps) {
  const { s, act, show, close, say } = p, mon = useMonsters(p), opened = useOpened(), [pick, setPick] = useState(''), saved = s.saved ?? [], fight = saved.find(x => x.id === pick)
  const block = (f: Foe) => f.data ?? (f.ref ? mon.list.find(m => (m.src === '5.5e' ? 'srd:' + m.id : m.id) === f.ref) ?? s.library?.find(i => i.dm.mon?.id === f.ref)?.dm.mon : undefined)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof Element && e.target.closest('input,textarea,select,button,dialog,summary')) return; if (e.key === 'n') void act('next'); if (e.key === 'b') void act('back') }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [act])
  // A creature's turn starting brings back its action and Reaction, and rolls for anything that recharges.
  const now = s.foes.find(f => f.id === s.turn), sheet = now && block(now)
  useEffect(() => { if (!now || now.kind === 'player') return; const next = startTurn(spentOf(now.id), s.round, sheet ? readMoves(sheet, [...sheet.traits ?? [], ...sheet.actions ?? [], ...sheet.bonus ?? [], ...sheet.reactions ?? []]) : []); if (next === spentOf(now.id)) return; setSpent(now.id, () => next); toss(Object.values(next.back).map(v => ({ of: 6, v })), () => undefined) }, [now?.id, s.round, !!sheet])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!s.turn) for (const f of s.foes) if (spentOf(f.id).round !== undefined) setSpent(f.id, endFight) }, [s.turn, s.foes])
  const hp = () => { const dice: { of: number; v: number }[] = [], list = s.foes.filter(f => f.kind === 'monster' && block(f)?.hd).map(f => ({ id: f.id, hp: rollHp(block(f)!.hd, 0, dice) })).filter(x => x.hp); if (!list.length) return say('No hit dice found.'); toss(dice, () => void act('foehp', { list }).then(ok => ok && say(`Rolled HP for ${list.length}.`))) }
  // The table rolls initiative itself, so these dice show what it rolled.
  const [inits, setInits] = useState(0); useEffect(() => { if (inits) toss(s.foes.flatMap(f => f.kind === 'monster' && f.roll ? [{ of: 20, v: f.roll }] : []), () => undefined) }, [inits])   // eslint-disable-line react-hooks/exhaustive-deps
  const copy = () => { const t = `## Combat Encounter (Round ${s.round})\n\n| Init | Name | HP | AC | Notes |\n| :--- | :--- | :--- | :--- | :--- |\n` + s.foes.map(f => { const x = who(s, f); return `| ${f.init ?? 0} | ${f.name} | ${f.kind === 'lair' ? '-' : `${x?.hp ?? f.hp}/${x?.max_hp ?? f.max_hp}`} | ${f.kind === 'lair' ? '-' : x?.ac ?? f.ac} | ${(f.notes ?? '').replace(/\n/g, ' ')} |\n` }).join(''); navigator.clipboard.writeText(t).then(() => say('Encounter copied.'), () => show({ title: 'Copy this text', body: <textarea readOnly rows={10} value={t} onFocus={e => e.target.select()} /> })) }
  const player = () => ask(p, 'New player', [{ k: 'name', label: 'Name' }, { k: 'ac', label: 'AC', type: 'number', value: 14 }, { k: 'hp', label: 'Max HP', type: 'number', value: 20 }, { k: 'ib', label: 'Initiative bonus', type: 'number', value: 0 }, ...['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => ({ k, label: k.toUpperCase(), type: 'number' as const, value: 10 })), { k: 'pp', label: 'Passive Perception', type: 'number', value: 10 }, { k: 'pi', label: 'Passive Insight', type: 'number', value: 10 }, { k: 'pv', label: 'Passive Investigation', type: 'number', value: 10 }, { k: 'sdc', label: 'Spell save DC (blank if none)', type: 'number' }], 'Add player', d => {
    if (!d.name.trim()) return; const sc = Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => [k, int(d[k], 10)]))
    void act('player', { name: d.name.trim(), ac: int(d.ac, 10), max_hp: Math.max(1, int(d.hp, 1)), init_bonus: int(d.ib), pp: int(d.pp, 10), extra: { sc, pi: int(d.pi, 10), pv: int(d.pv, 10), ...(d.sdc.trim() ? { sdc: int(d.sdc) } : {}) } }).then(ok => { if (ok) setJoin(d.name.trim()) }) }, 'They join your party too. Their join code is on the Party screen.')
  // A new player is saved first, then stepped onto the board once their id is known.
  const [join, setJoin] = useState(''), sent = useRef('')
  useEffect(() => { const x = join && [...s.players].reverse().find(y => y.name === join); if (x && sent.current !== x.id) { sent.current = x.id; setJoin(''); void act('party', { ids: [x.id] }) } }, [join, s.players, act])
  const around = present(s.players), names = [...new Set(around.map(x => x.extra?.party ?? ''))], party = () => { if (!around.length) return say('No players yet. Use + Player, or import your backup under Party.'); if (around.every(x => s.foes.some(f => f.player_id === x.id))) return say('Everyone is already on the board.'); if (names.length < 2) return void act('party', { ids: around.map(x => x.id) })
    ask(p, 'Party', [{ k: 'n', label: 'Party', type: 'select', opts: names.map(n => [n, `${n || 'No party name'} (${around.filter(x => (x.extra?.party ?? '') === n).length})`]) }], 'Add to board', d => void act('party', { ids: around.filter(x => (x.extra?.party ?? '') === d.n).map(x => x.id) })) }
  const custom = () => ask(p, 'Custom monster', [{ k: 'name', label: 'Name', value: 'Custom Monster' }, { k: 'ac', label: 'AC', type: 'number', value: 10 }, { k: 'hp', label: 'HP', type: 'number', value: 15 }, { k: 'ib', label: 'Initiative bonus', type: 'number', value: 0 }], 'Add monster', d => { if (d.name.trim()) void act('foes', { list: [{ name: d.name.trim(), ac: int(d.ac, 10), max_hp: Math.max(1, int(d.hp, 1)), init_bonus: int(d.ib) }] }) })
  const load = (f: Saved) => {
    const go = (hp: boolean) => { close(); void act('foes', { list: f.foes, exact: true, hp }) }, off = f.foes.flatMap(x => { const y = x.kind === 'player' && s.players.find(z => z.id === x.player_id || z.name.toLowerCase() === x.name?.toLowerCase()); return y && x.hp !== undefined && Math.min(x.hp, y.max_hp) !== y.hp ? [[y, x.hp] as const] : [] })
    if (!off.length) return go(false)
    show({ title: `Load ${f.name}`, body: <><p>It was saved with different hit points for your players.</p><ul className="rows">{off.map(([y, h]) => <li key={y.id} className="res"><span><b>{y.name}</b></span><span>{y.hp} now, {h} when saved</span></li>)}</ul><div className="stack"><button className="main" onClick={() => go(false)}>Keep their hit points as they are now</button><button className="quiet" onClick={() => go(true)}>Go back to the saved hit points</button></div></> })
  }
  const del = () => fight && show({ title: `Delete encounter “${fight.name}”?`, body: <button className="quiet danger wide" onClick={() => { close(); setPick(''); void act('delsaved', { id: fight.id }) }}>Delete</button> })
  const save = () => s.foes.length ? ask(p, 'Save encounter', [{ k: 'n', label: 'Encounter name', value: fight?.name ?? '' }], 'Save', d => { if (d.n.trim()) void act('savefight', { name: d.n.trim() }).then(ok => ok && say(`Saved ${d.n.trim()}.`)) }) : say('Board is empty.')
  const groupSave = (line?: LogLine) => show({ title: line?.data?.ask?.what || 'Group save', body: <GroupSave key={line?.id ?? 0} s={s} block={block} from={line?.data?.ask} log={line?.id} act={act} close={close} /> })
  // Players' hits are worked out by the database, so it has to know what each creature resists. Their phones never do.
  const unread = s.foes.flatMap(f => { const m = f.kind === 'monster' && f.guard !== undefined ? block(f) : undefined, guard = m && guardOf(m); return guard && !sameGuard(f.guard, guard) ? [{ id: f.id, guard }] : [] }), told = useRef(''), news = JSON.stringify(unread)
  useEffect(() => { if (news !== '[]' && told.current !== news) { told.current = news; void act('guard', { list: JSON.parse(news) }) } else if (news === '[]') told.current = '' }, [news, act])
  const owe = s.players.flatMap(x => { const q = savesDue(x); return q.length ? [{ x, q }] : [] })
  const asks = s.log.filter(l => l.data?.ask && !l.data.done).reverse()
  const allShut = s.foes.every(f => cardShut(opened, f.id))
  const waiting = s.fighting ? s.foes.filter(f => f.kind === 'player' && f.init === null) : []
  return <>
    <div className="dm-bar track"><span className="round">Round <b>{s.round}</b></span><button title="Back to round 1, no active turn" onClick={() => void act('resetround')}>↺ Reset round</button>
      <button className="main" onClick={() => s.foes.length && void act('next')}>⏭ Next turn</button><button title="Rolls for the monsters. Players are asked on their phones." onClick={() => void act('rollinit', { all: true }).then(ok => ok && setInits(n => n + 1))}>🎲 Init</button><Tools label="Set up and tools" keep="dm:fighttools" open={!s.foes.length}><button title="Rolls each monster’s hit dice" onClick={hp}>🎲 HP</button><button onClick={() => s.foes.length && void act('sort')}>⬇ Sort</button><button onClick={copy}>📋 Export</button><button title="How your dice look, and whether they’re thrown on screen" onClick={() => show(diceSheet(dmDice(), saveDmDice))}>🎲 Your dice</button>
      <Picker list={mon.list} busy={mon.busy} add={m => void act('foes', { list: [pack(m)] })} say={say} />
      <button title="One saving throw for many at once" onClick={() => groupSave()}>🛡 Group save</button>
      <button onClick={player}>+ Player</button><button onClick={party}>+ Party</button><button onClick={custom}>+ Custom</button><button onClick={() => void act('foes', { list: [{ name: 'Lair Action', kind: 'lair', init: 20 }] })}>+ Lair</button>
      <span className="group"><select aria-label="Saved encounters" value={fight?.id ?? ''} onChange={e => setPick(e.target.value)}><option value="">Saved encounters…</option>{saved.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button disabled={!fight} onClick={() => fight && load(fight)}>Load</button><button onClick={save}>💾 Save</button><button className="danger" aria-label="Delete the saved encounter" disabled={!fight} onClick={del}>🗑</button></span></Tools>
      {owe.length > 0 && <div className="owe-line" role="status"><span>🛡 Waiting for {owe.map(({ x, q }) => <button key={x.id} title="Stop waiting for this save" aria-label={`Stop waiting for ${x.name}’s save`} onClick={() => void act('used', { player: x.id, set: { saves: q.length > 1 ? JSON.stringify(q.slice(1)) : null } })}><b>{x.name}</b> {abName(q[0].ab)} DC {q[0].dc} ✕</button>)}</span></div>}</div>
    {s.foes.length > 0 && <div className="live-line"><button aria-pressed={s.fighting} onClick={() => void act('showfight', { on: !s.fighting })}>📱 {s.fighting ? 'Players can see this fight' : 'Players can’t see this yet'}</button><span>{waiting.length ? `Waiting for ${waiting.map(f => f.name).join(', ')} to roll initiative.` : !s.fighting ? 'Init, Sort or Next turn shows it on their phones.' : ''}</span><span className="push" /><button title={allShut ? 'Show everything on every card' : 'Show only names. Whoever’s turn it is stays open.'} onClick={() => s.foes.forEach(f => shutCard(opened, f.id, !allShut))}>{allShut ? 'Expand all' : 'Collapse all'}</button>{s.turn && <button onClick={() => void act('back')}>Back a turn</button>}
      <button onClick={() => show({ title: 'End the fight?', body: <><p>Players keep their hit points.</p><div className="stack"><button className="main" onClick={() => { close(); void act('end', { clear: true }) }}>End it and clear the board</button><button className="quiet" onClick={() => { close(); void act('end') }}>End it and keep the monsters</button></div></> })}>End fight</button></div>}
    {asks.map(l => { const q = l.data!.ask!; return <div key={l.id} className="live-line ask-line" role="status"><span><b>{s.players.find(x => x.id === l.player)?.name ?? 'A player'}: {q.what}.</b> {abName(q.ab)} save, DC {q.dc}, {q.by} damage.</span><span className="push" /><button className="main" onClick={() => groupSave(l)}>Roll the saves</button><button onClick={() => void act('save', { log: l.id, ab: q.ab, dc: q.dc })}>Dismiss</button></div> })}
    {s.area && s.area.who.length > 0 && <div className="live-line area-line"><span>🗺 In the {areaName(s.area)} on the map: <b>{caught(s).map(t => t.name + (t.hidden ? ' (hidden)' : '')).join(', ')}</b></span><span className="push" /><button onClick={() => show({ title: `Damage in the ${areaName(s.area!)}`, body: <AreaHit list={caught(s)} go={hits => { close(); void Promise.all(hits.map(h => act('hp', { ...h.to, by: -h.by }))).then(r => r.every(Boolean) && say(`Damage applied to ${hits.length}.`)) }} /> })}>Damage them</button><button onClick={() => groupSave()}>Ask for saves</button></div>}
    <div className="board">{s.foes.map(f => <Card key={f.id} f={f} m={block(f)} block={block} opened={opened} {...p} />)}{!s.foes.length && <p className="help">Board is empty. Add a monster, a player, or load a saved encounter.</p>}</div>
  </>
}
const who = (s: State, f: Foe) => s.players.find(x => x.id === f.player_id)
/** Everyone in the area on the 3D map, hidden creatures too. */
type Caught = { id: string; name: string; hidden: boolean; to: { player: string } | { foe: string } }
const caught = (s: State): Caught[] => (s.area?.who ?? []).flatMap((id): Caught[] => { const x = s.players.find(p => p.id === id), f = s.foes.find(y => y.id === id); return x ? [{ id, name: x.name, hidden: false, to: { player: id } }] : f ? [{ id, name: f.name, hidden: !!f.hidden, to: { foe: id } }] : [] })
/** One amount for everyone, then full, half or none for each. Nothing happens until the last button. */
function AreaHit({ list, go }: { list: Caught[]; go: (hits: { to: Caught['to']; by: number }[]) => void }) {
  const [t, setT] = useState(''), [own, setOwn] = useState<Record<string, string>>({}), n = (v: string) => v.replace(/\D/g, '').slice(0, 3), by = (id: string) => own[id] ?? t, hits = list.map(x => ({ to: x.to, by: +by(x.id) || 0 })).filter(h => h.by > 0)
  return <><label className="field">Full damage<input autoFocus inputMode="numeric" value={t} onChange={e => { setT(n(e.target.value)); setOwn({}) }} /></label>
    <ul className="amounts">{list.map(x => <li key={x.id}><span>{x.name}{x.hidden && ' (hidden)'}</span><input inputMode="numeric" aria-label={`Amount for ${x.name}`} value={by(x.id)} onChange={e => setOwn({ ...own, [x.id]: n(e.target.value) })} /><button className="filter" disabled={!t} onClick={() => setOwn({ ...own, [x.id]: String(Math.floor(+t / 2)) })}>Half</button><button className="filter" onClick={() => setOwn({ ...own, [x.id]: '0' })}>None</button></li>)}</ul>
    <button className="main wide" disabled={!hits.length} onClick={() => go(hits)}>Apply the damage</button></>
}
/** Search as you type, tap a name to choose it, then + Monster. Enter adds the best match. */
function Picker({ list, busy, add, say }: { list: Monster[]; busy: boolean; add: (m: Monster) => void; say: (t: string) => void }) {
  const [q, setQ] = useState(''), [on, setOn] = useState(false), [pick, setPick] = useState<Monster | null>(null), box = useRef<HTMLDivElement>(null)
  const hits = useMemo(() => on ? findMonsters(list, q).slice(0, 60) : [], [list, q, on])
  useEffect(() => { const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOn(false) }; document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out) }, [])
  const go = () => { const m = pick ?? (q.trim() ? findMonsters(list, q)[0] : undefined); if (!m) return say('Monster not found.'); add(m); setQ(''); setPick(null); setOn(false) }
  return <form className="group" onSubmit={e => { e.preventDefault(); go() }}><div className="picker" ref={box}><input aria-label="Search monsters" placeholder={busy ? 'Loading your monster list…' : 'Search monsters…'} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} value={q} onFocus={() => setOn(true)} onChange={e => { setQ(e.target.value); setPick(null); setOn(true) }} onKeyDown={e => { if (e.key === 'Escape') setOn(false) }} />
    {on && hits.length > 0 && <ul>{hits.map((m, i) => <li key={m.src + m.id + i}><button type="button" onClick={() => { setPick(m); setQ(m.name); setOn(false) }}><b>{m.name}</b><small>{m.src} · CR {crText(m.cr)} · AC {m.ac} · HP {m.hp}</small></button></li>)}</ul>}</div><button>+ Monster</button></form>
}
/** Everything about one combatant, editable in place. */
function Card({ f, m, block, opened, ...p }: DmProps & { f: Foe; m?: Monster; block: (f: Foe) => Monster | undefined; opened: Opened }) {
  const { s, act, show } = p, x = who(s, f), c = useMemo(() => sound(x, s), [x, s]), on = f.id === s.turn, box = useRef<HTMLElement>(null), lair = f.kind === 'lair', to = x ? { player: x.id } : { foe: f.id }
  const hp = x?.hp ?? f.hp ?? 0, max = x?.max_hp ?? f.max_hp ?? 1, temp = x?.temp ?? f.temp ?? 0, conds = x?.conditions ?? f.conditions, pct = Math.max(0, Math.min(100, hp / max * 100)), [shut, setShut] = useState(false), kept = opened.has(f.id), open = kept || on && f.kind === 'monster' && !!m && !shut, set = (a: object) => void act('foe', { id: f.id, ...a })
  // A monster's sheet opens by itself on its turn, and folds away after.
  const flipOpen = () => { opened.flip(f.id, !open); setShut(open) }
  // A card folded to its name opens for its own turn too, unless it is folded again during it.
  const [away, setAway] = useState(false), folded = cardShut(opened, f.id) && (!on || away), fold = () => { shutCard(opened, f.id, !folded); setAway(!folded) }
  useEffect(() => { setShut(false); setAway(false); if (on) box.current?.scrollIntoView({ block: f.kind === 'player' ? 'nearest' : 'start', behavior: 'smooth' }) }, [on, f.kind])
  const hit = (by: number) => void act('hp', { ...to, by }, { text: `${f.name}: ${by < 0 ? `${-by} damage` : `${by} healed`}.`, act: 'sethp', a: { ...to, undo: true, hp, temp, ...(x ? { conditions: x.conditions, deaths: x.deaths } : {}) } })
  const flip = (id: string) => void act('conditions', { ...to, list: conds.includes(id) ? conds.filter(k => k !== id) : [...conds, id] })
  const frame = { ref: box, id: 'cb-' + f.id, className: `cb ${f.kind}${on ? ' act' : ''}${!lair && hp <= 0 ? ' dead' : ''}${folded ? ' shut' : ''}`, 'aria-label': f.name, 'aria-current': on ? 'true' as const : undefined }
  if (folded) return <article {...frame}><button className="r1 unfold" aria-expanded={false} title="Expand" onClick={fold}><i aria-hidden>▸</i>{f.name}{!lair && <small>{[...conds.slice(0, 2).map(condName), `${hp}/${max}`].join(', ')}</small>}</button></article>
  return <article {...frame}>
    <div className="r1"><button className="foldup" aria-expanded aria-label={`Collapse ${f.name}`} title="Collapse to just the name" onClick={fold}>▾</button><label className="nm">{f.kind}{f.hidden && ', hidden from players'}{!f.hidden && f.alias && `, players see “${f.alias}”`}<Edit label={`${f.name}: name`} value={f.name} save={name => name && (x ? void act('stats', { ...to, name }) : set({ name }))} /></label>
      {!lair && <><label>AC<Edit type="number" label={`${f.name}: AC`} value={x?.ac ?? f.ac ?? 10} save={v => v && (x ? void act('stats', { ...to, ac: int(v) }) : set({ ac: int(v) }))} /></label>
        <label>HP /{max}{temp > 0 && ` +${temp}`}<Edit type="number" label={`${f.name}: HP`} value={hp} save={v => v && void act('sethp', { ...to, hp: int(v) })} /></label>
        <Calc label="± HP" name={`${f.name}: damage or healing`} hint="-7 ↵" go={hit} />
        <label>Bonus<Edit type="number" label={`${f.name}: initiative bonus`} value={x?.init_bonus ?? f.init_bonus ?? 0} save={v => x ? void act('stats', { ...to, init_bonus: int(v) }) : set({ init_bonus: int(v) })} /></label>
        <Calc label="Roll" name={`${f.name}: initiative roll`} hint="d20 ↵" keep={f.roll ?? null} go={roll => set({ roll })} /></>}
      <label>Init<Edit type="number" label={`${f.name}: initiative`} value={f.init ?? ''} placeholder={lair ? '20' : '0'} save={v => set({ init: v === '' ? null : int(v) })} /></label>
      {!x && <button aria-label={f.hidden ? `Show ${f.name} to players` : `Hide ${f.name} from players`} title={f.hidden ? 'Hidden from players. Tap to show.' : 'Players can see this. Tap to hide.'} aria-pressed={!f.hidden} onClick={() => set({ hidden: !f.hidden })}>{f.hidden ? '🚫' : '👁'}</button>}{!x && <button aria-label={`Duplicate ${f.name}`} title="Duplicate" onClick={() => void act('dupfoe', { id: f.id })}>⧉</button>}<button className="danger" aria-label={`Remove ${f.name}`} title={x ? 'Take off the board' : 'Remove'} onClick={() => void act('delfoe', { id: f.id })}>✕</button></div>
    {!lair && <div className={'hpbar' + (pct <= 25 ? ' low' : pct <= 50 ? ' half' : '')} aria-hidden><i style={{ width: `${pct}%` }} /></div>}
    {x && <Traits x={x} {...p} />}
    {!lair && <div className="r2"><div className="cons">{TEN.map(([id, icon]) => <button key={id} aria-pressed={conds.includes(id)} aria-label={condName(id)} title={condName(id)} onClick={() => flip(id)}>{icon}</button>)}{conds.filter(id => !TEN.some(t => t[0] === id)).map(id => <button key={id} aria-pressed title="Tap to end it" onClick={() => flip(id)}>{condName(id)}</button>)}{x && <Star name={`${f.name}: `} on={!!x.used?.insp} flip={() => void inspire(act, x)} />}</div>
      <NoteBox name={f.name} value={f.notes ?? ''} save={notes => set({ notes })} />
      <div className="r3">{(m || x) && <button aria-expanded={open} onClick={flipOpen}>{open ? 'Hide' : 'Show'} {x ? 'character sheet' : 'stat block'}</button>}{x && <small>Spell slots: {slotSum(x, c)}</small>}{x && hp === 0 && <small className="reason">Death saves: {x.deaths?.ok ?? 0} passed, {x.deaths?.bad ?? 0} failed</small>}{f.kind === 'monster' && <button className="link" onClick={() => ask({ show, close: p.close }, `What players see instead of “${f.name}”`, [{ k: 'a', label: 'Name on their phones (blank for the real one)', value: f.alias ?? '' }], 'Save', d => set({ alias: d.a.trim() }))}>Name players see</button>}</div></div>}
    {!lair && <details className="cref" open={opened.has('c' + f.id)} onToggle={e => opened.flip('c' + f.id, e.currentTarget.open)}><summary>Condition rules</summary>{opened.has('c' + f.id) && [...TEN, ...conds.filter(id => CONDITIONS[id] && !TEN.some(t => t[0] === id)).map((id): [string, string] => [id, ''])].map(([id, icon]) => <p key={id} className={conds.includes(id) ? 'on' : ''}><b>{icon} {condName(id)}.</b> {CONDITIONS[id][1]}</p>)}</details>}
    {on && <OffTurn s={s} f={f} block={block} open={id => { opened.flip(id, true); shutCard(opened, id, false); setTimeout(() => document.getElementById('cb-' + id)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60) }} />}
    {lair && <LairSheet f={f} block={block} {...p} />}{open && m && !x && <MonsterSheet f={f} m={m} on={on} block={block} sheetOf={y => sound(y, s)} {...p} />}{open && x && <PcSheet x={x} c={c} opened={opened} {...p} />}
  </article>
}
function sound(x: Player | undefined, s: State) { try { return x?.sheet ? dressed(x.sheet, s.inv.filter(i => i.player === x.id)) : null } catch { return null } }
/** Type a number and press Enter. "-7" is damage and "7" is healing, as on the DM Screen. */
function Calc({ label, name, hint, go, keep }: { label: string; name: string; hint: string; go: (n: number) => void; keep?: number | null }) {
  const [t, setT] = useState(keep == null ? '' : String(keep)), busy = useRef(false)
  useEffect(() => { if (!busy.current && keep !== undefined) setT(keep === null ? '' : String(keep)) }, [keep])
  return <label>{label}<input className="calc" aria-label={name} placeholder={hint} autoComplete="off" value={t} onFocus={() => { busy.current = true }} onBlur={() => { busy.current = false; if (keep !== undefined) setT(keep === null ? '' : String(keep)) }} onChange={e => setT(e.target.value.replace(/[−–]/g, '-').replace(/[^\d+-]/g, '').slice(0, 6))} onKeyDown={e => { if (e.key !== 'Enter') return; const n = parseInt(t, 10); if (!Number.isFinite(n)) return; go(n); if (keep === undefined) setT('') }} /></label>
}
function NoteBox({ name, value, save }: { name: string; value: string; save: (v: string) => void }) {
  const [t, setT] = useState(value), busy = useRef(false); useEffect(() => { if (!busy.current) setT(value) }, [value])
  return <textarea rows={1} aria-label={`${name}: notes`} placeholder="Notes…" value={t} onFocus={() => { busy.current = true }} onChange={e => setT(e.target.value)} onBlur={() => { busy.current = false; if (t !== value) save(t) }} />
}

export function useMonsters(p: DmProps) {
  const srd = useLoad(srdMonsters), [big, setBig] = useState<Monster[] | null>(null), [busy, setBusy] = useState(true), own = useMemo(() => homebrew(p.s.library ?? []), [p.s.library])
  useEffect(() => { let on = true; bigList().then(l => on && setBig(l), () => on && p.say('The big monster list did not load. The 2024 monsters and any on your Homebrew tab still work. Open this tab again to retry.')).finally(() => on && setBusy(false)); return () => { on = false } }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  return { busy, list: useMemo(() => [...own, ...(srd ?? []).map(m => ({ ...m, src: '5.5e' })), ...(big ?? [])], [own, srd, big]) }
}
export function findMonsters(l: Monster[], q: string) { const t = q.trim().toLowerCase(); return t ? l.filter(m => m.name.toLowerCase().includes(t)).sort((a, b) => +b.name.toLowerCase().startsWith(t) - +a.name.toLowerCase().startsWith(t) || +(b.name.toLowerCase() === t) - +(a.name.toLowerCase() === t)) : l }
