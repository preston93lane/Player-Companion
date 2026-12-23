import { useEffect, useMemo, useRef, useState } from 'react'
import { sign } from '../rules/engine'
import { srdMonsters } from './items'
import { bigList, crText, homebrew, rollHp } from './monsters'
import { Bar, Edit, condName, useLoad } from './parts'
import { StatBlock } from './StatBlock'
import { conditionSheet, type DmProps } from './Dm'
import type { Foe, Monster } from './types'

const pack = (m: Monster, hp: number): object => ({ name: m.name, ac: m.ac, max_hp: hp, init_bonus: m.init ?? 0, ref: m.src === '5.5e' ? 'srd:' + m.id : m.id, ...(m.src === '5.5e' || m.id.startsWith('own:') ? {} : { data: m }) })
export function DmFight(p: DmProps) {
  const { s, act, show, say } = p, [pick, setPick] = useState<string | null>(null), [adding, setAdding] = useState(!s.foes.length), now = s.foes.find(f => f.id === s.turn)
  useEffect(() => { if (s.turn) setPick(s.turn) }, [s.turn])
  const sel = s.foes.find(f => f.id === pick) ?? now ?? s.foes[0], waiting = s.foes.filter(f => f.init === null)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.target instanceof Element && e.target.closest('input,textarea,select,button,dialog')) return; if (e.key === 'n' && s.fighting) void act('next'); if (e.key === 'b' && s.fighting) void act('back') }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [act, s.fighting])
  const save = () => show({ title: 'Save this encounter', body: <SaveAs go={name => { void act('savefight', { name }).then(ok => ok && say(`${name} saved.`)); p.close() }} /> })
  return <>
    <div className="dm-bar">
      {!s.fighting ? <><button className="main" onClick={() => void act('gather')}>Call for initiative</button><button className="quiet" disabled={!s.foes.length} onClick={() => void act('party')}>Add the party quietly</button></>
        : !s.turn ? <><button className="main" onClick={async () => { if (s.foes.some(f => f.kind === 'monster' && f.init === null)) await act('rollinit'); await act('start') }}>Start the fight</button><button className="quiet" onClick={() => void act('rollinit', { all: true })}>Roll for the monsters</button><span>{waiting.length ? `Waiting on ${waiting.map(f => f.name).join(', ')}` : 'Everyone has initiative.'}</span></>
        : <><button className="main" onClick={() => void act('next')}>Next turn</button><button className="quiet" onClick={() => void act('back')}>Back</button><span><b>Round {s.round}</b>{now ? `, ${now.name}` : ''}</span></>}
      <span className="push" />{s.foes.length > 0 && <button className="quiet" onClick={save}>Save encounter</button>}
      {(s.fighting || s.foes.length > 0) && <button className="quiet" onClick={() => show({ title: 'End the fight?', body: <><p>Players keep their hit points. The creatures go away unless you keep them.</p><div className="stack"><button className="main" onClick={() => { p.close(); void act('end', { clear: true }) }}>End it and clear the board</button><button className="quiet" onClick={() => { p.close(); void act('end') }}>End it and keep the creatures</button></div></> })}>End fight</button>}
      <button className="quiet" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? 'Close monster list' : 'Add monsters'}</button></div>
    <div className="fight">
      <ol className="foes">{s.foes.map(f => <Row key={f.id} f={f} {...p} on={f.id === s.turn} sel={sel?.id === f.id} pick={() => { setPick(f.id); setAdding(false) }} />)}{!s.foes.length && <li className="empty"><p><b>Nobody is on the board.</b></p><p className="help">Add monsters from the list, load a saved encounter, or call for initiative to bring the party in.</p></li>}</ol>
      <div className="side">{adding ? <Add {...p} /> : sel && <Detail f={sel} {...p} />}</div></div>
  </>
}
function SaveAs({ go }: { go: (n: string) => void }) { const [n, setN] = useState(''); return <form onSubmit={e => { e.preventDefault(); if (n.trim()) go(n.trim()) }}><label className="field">Name<input autoFocus value={n} onChange={e => setN(e.target.value)} placeholder="Ambush at the bridge" /></label><button className="main wide" disabled={!n.trim()}>Save</button></form> }

/** One creature: type a number and press Enter to deal damage. Start with + to heal. */
function Row({ f, s, act, show, on, sel, pick }: DmProps & { f: Foe; on: boolean; sel: boolean; pick: () => void }) {
  const pl = s.players.find(x => x.id === f.player_id), hp = pl?.hp ?? f.hp ?? 0, max = pl?.max_hp ?? f.max_hp ?? 1, temp = pl?.temp ?? f.temp ?? 0, conds = pl?.conditions ?? f.conditions
  const [t, setT] = useState(''), box = useRef<HTMLLIElement>(null), n = parseInt(t.replace(/\s/g, ''), 10), target = pl ? { player: pl.id } : { foe: f.id }
  useEffect(() => { if (on) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [on])
  const hit = (by: number) => { if (!by) return; setT(''); void act('hp', { ...target, by }, { text: `${f.name}: ${by < 0 ? `${-by} damage` : `${by} healed`}.`, act: 'sethp', a: { ...target, hp, temp, ...(pl ? { conditions: pl.conditions, deaths: pl.deaths } : {}) } }) }
  return <li ref={box} className={`foe ${f.kind}${on ? ' on' : ''}${sel ? ' sel' : ''}${f.kind === 'monster' && hp <= 0 ? ' dead' : ''}`} onClick={e => { if (!(e.target as Element).closest('input,button')) pick() }}>
    <Edit type="number" className="init" label={`${f.name} initiative`} value={f.init ?? ''} placeholder="–" save={v => void act('foe', { id: f.id, init: v === '' ? null : Math.round(+v) })} />
    <button className="name" onClick={pick} aria-current={on ? 'true' : undefined}><b>{f.name}</b><small>{[f.kind !== 'lair' && `AC ${pl?.ac ?? f.ac}`, f.hidden && 'hidden from players', !f.hidden && f.alias && `players see “${f.alias}”`, pl && `passive ${pl.pp}`, ...conds.map(condName)].filter(Boolean).join(', ')}</small></button>
    {f.kind !== 'lair' && <><div className="life"><span><b>{hp}</b> / {max}{temp > 0 && ` +${temp}`}</span><Bar hp={hp} max={max} temp={temp} /></div>
      <form onSubmit={e => { e.preventDefault(); if (n) hit(t.trim().startsWith('+') ? Math.abs(n) : -Math.abs(n)) }}><input aria-label={`Damage to ${f.name}`} placeholder="Damage" inputMode="text" value={t} onChange={e => setT(e.target.value.replace(/[^\d+\- ]/g, '').slice(0, 5))} /><button className="hurt" disabled={!n}>Hit</button><button type="button" className="heal" disabled={!n} onClick={() => hit(Math.abs(n))}>Heal</button></form></>}
    <button className="cond" onClick={() => show(conditionSheet(`${f.name}: conditions`, conds, list => void act('conditions', { ...target, list })))}>Conditions</button>
  </li>
}
function Detail({ f, s, act }: DmProps & { f: Foe }) {
  const pl = s.players.find(x => x.id === f.player_id), srd = useLoad(srdMonsters), m = f.data ?? (f.ref?.startsWith('srd:') ? srd?.find(x => 'srd:' + x.id === f.ref) : homebrew(s.library ?? []).find(x => x.id === f.ref))
  if (pl) return <section className="panel"><h2>{pl.name}</h2><div className="panel-body"><p className="help">{pl.line}</p><p>AC {pl.ac}, passive Perception {pl.pp}, speed {pl.speed} ft, initiative {sign(pl.init_bonus ?? 0)}.</p>
    {pl.hp === 0 && <p className="reason">Down. {pl.deaths?.ok ?? 0} successes, {pl.deaths?.bad ?? 0} failures.</p>}{s.fighting && <p>{(['action', 'bonus', 'reaction'] as const).map(k => `${{ action: 'Action', bonus: 'bonus action', reaction: 'reaction' }[k]} ${pl.used?.turn?.[k] ? 'used' : 'ready'}`).join(', ')}.</p>}
    <h3>Equipped</h3><p>{s.inv.filter(i => i.player === pl.id && i.worn).map(i => i.data.name).join(', ') || 'Nothing'}</p><button className="quiet" onClick={() => void act('delfoe', { id: f.id })}>Take out of the fight</button></div></section>
  return <section className="panel"><h2>{f.name}</h2><div className="panel-body">
    <div className="quick"><label>Name<Edit label="Name" value={f.name} save={name => void act('foe', { id: f.id, name })} /></label><label>Players see<Edit label="Name players see" value={f.alias ?? ''} placeholder={f.name} save={alias => void act('foe', { id: f.id, alias })} /></label>
      {f.kind !== 'lair' && <><label>AC<Edit type="number" label="AC" value={f.ac ?? 10} save={v => void act('foe', { id: f.id, ac: +v })} /></label><label>Max HP<Edit type="number" label="Max HP" value={f.max_hp ?? 1} save={v => void act('foe', { id: f.id, max_hp: +v, ...(f.hp === f.max_hp ? { hp: +v } : {}) })} /></label></>}</div>
    <div className="filters"><button className="filter" aria-pressed={!!f.hidden} onClick={() => void act('foe', { id: f.id, hidden: !f.hidden })}>{f.hidden ? 'Hidden from players' : 'Hide from players'}</button><button className="filter" onClick={() => void act('foes', { list: [{ name: f.name.replace(/ \d+$/, ''), alias: f.alias, hidden: f.hidden, ac: f.ac, max_hp: f.max_hp, init: f.init, init_bonus: f.init_bonus, ref: f.ref, data: f.data }] })}>Add another</button>{s.fighting && s.turn !== f.id && (f.hp ?? 1) > 0 && <button className="filter" onClick={() => void act('goto', { id: f.id })}>Make it their turn</button>}<button className="filter danger" onClick={() => void act('delfoe', { id: f.id })}>Remove</button></div>
    <label className="field">Notes<NoteBox key={f.id} value={f.notes ?? ''} save={notes => void act('foe', { id: f.id, notes })} /></label>{m && <StatBlock m={m} />}</div></section>
}
function NoteBox({ value, save }: { value: string; save: (v: string) => void }) { const [t, setT] = useState(value); return <textarea rows={2} value={t} onChange={e => setT(e.target.value)} onBlur={() => t !== value && save(t)} /> }

export function useMonsters(p: DmProps) {
  const srd = useLoad(srdMonsters), [big, setBig] = useState<Monster[] | null>(null), [busy, setBusy] = useState(false), own = useMemo(() => homebrew(p.s.library ?? []), [p.s.library])
  const more = () => { setBusy(true); bigList().then(setBig, () => p.say('The big list did not load. Check your connection, then try again.')).finally(() => setBusy(false)) }
  return { list: useMemo(() => [...own, ...(srd ?? []).map(m => ({ ...m, src: '5.5e' })), ...(big ?? [])], [own, srd, big]), more: big ? undefined : more, busy }
}
export function findMonsters(l: Monster[], q: string, cr: string) { const t = q.trim().toLowerCase(), [lo, hi] = cr ? cr.split('-').map(Number) : [0, 99]; return l.filter(m => (m.cr ?? 0) >= lo && (m.cr ?? 0) <= hi && (!t || m.name.toLowerCase().includes(t))).sort((a, b) => t ? +b.name.toLowerCase().startsWith(t) - +a.name.toLowerCase().startsWith(t) || a.name.length - b.name.length : 0) }
export const CRS = [['', 'Any challenge'], ['0-1', 'CR 0 to 1'], ['2-4', 'CR 2 to 4'], ['5-10', 'CR 5 to 10'], ['11-16', 'CR 11 to 16'], ['17-30', 'CR 17 and up']]
function Add(p: DmProps) {
  const { s, act, say } = p, mon = useMonsters(p), [q, setQ] = useState(''), [cr, setCr] = useState(''), [n, setN] = useState(1), [hidden, setHidden] = useState(false), [rolled, setRolled] = useState(false), [look, setLook] = useState<Monster | null>(null), [own, setOwn] = useState(false)
  const hits = findMonsters(mon.list, q, cr), add = (m: Monster) => void act('foes', { list: Array.from({ length: n }, () => ({ ...pack(m, rolled ? rollHp(m.hd, m.hp) : m.hp), hidden })) }).then(ok => { if (ok) say(`${n > 1 ? `${n} × ` : ''}${m.name} added.`) })
  return <section className="panel"><h2>Add monsters</h2><div className="panel-body">
    {!!s.saved?.length && <><h3>Saved encounters</h3><ul className="rows">{s.saved.map(v => <li key={v.id} className="res"><span><b>{v.name}</b><small>{Object.entries(v.foes.reduce<Record<string, number>>((o, f) => ({ ...o, [f.name ?? '?']: (o[f.name ?? '?'] ?? 0) + 1 }), {})).map(([k, c]) => c > 1 ? `${c} × ${k}` : k).join(', ')}</small></span><span className="acts"><button className="quiet small" onClick={() => void act('foes', { list: v.foes })}>Load</button><button className="link" onClick={() => void act('delsaved', { id: v.id }, { text: `${v.name} deleted.`, act: 'savefight', a: { name: v.name, foes: v.foes } })}>Delete</button></span></li>)}</ul></>}
    <div className="oneline"><input type="search" autoFocus aria-label="Search monsters" placeholder="Search monsters" value={q} onChange={e => { setQ(e.target.value); setLook(null) }} /><select aria-label="Challenge rating" value={cr} onChange={e => setCr(e.target.value)}>{CRS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
    <div className="filters"><span className="step"><button aria-label="Fewer" disabled={n <= 1} onClick={() => setN(n - 1)}>−</button><output aria-label="How many to add">{n}</output><button aria-label="More" disabled={n >= 20} onClick={() => setN(n + 1)}>+</button></span><button className="filter" aria-pressed={rolled} onClick={() => setRolled(!rolled)}>Roll their HP</button><button className="filter" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>Add hidden</button></div>
    {look ? <><div className="filters"><button className="quiet" onClick={() => setLook(null)}>Back to the list</button><button className="main" onClick={() => add(look)}>Add {n > 1 ? `${n} × ` : ''}{look.name}</button></div><h3 className="big">{look.name}</h3><StatBlock m={look} /></>
      : <ul className="rows pick">{hits.slice(0, 60).map(m => <li key={m.src + m.id}><button onClick={() => setLook(m)}><span><b>{m.name}</b><small>{m.src}, CR {crText(m.cr)}, {m.type}, AC {m.ac}, {m.hp} HP</small></span></button><button className="quiet small" aria-label={`Add ${n} ${m.name}`} onClick={() => add(m)}>Add</button></li>)}</ul>}
    {!hits.length && <p className="help">No monster has that name here.</p>}{mon.more && !look && <button className="quiet wide" disabled={mon.busy} onClick={mon.more}>{mon.busy ? 'Loading your big list…' : 'Also search my DM Screen monster list'}</button>}
    <button className="link" aria-expanded={own} onClick={() => setOwn(!own)}>Make up a creature</button> <button className="link" onClick={() => void act('foes', { list: [{ name: 'Lair action', kind: 'lair', init: 20 }] })}>Add a lair action</button>{own && <Custom go={(m, keep) => { if (keep) void act('saveitem', { data: { name: m.name, kind: 'monster' }, dm: { mon: m } }); add(m); setOwn(false) }} />}
  </div></section>
}
function Custom({ go }: { go: (m: Monster, keep: boolean) => void }) {
  const [v, setV] = useState({ name: '', ac: '12', hp: '20', init: '0', notes: '' }), [keep, setKeep] = useState(false), f = (k: keyof typeof v, n: string) => <label key={k}>{n}<input value={v[k]} inputMode={k === 'name' ? undefined : 'numeric'} onChange={e => setV({ ...v, [k]: e.target.value })} /></label>
  return <form onSubmit={e => { e.preventDefault(); if (v.name.trim()) go({ id: 'made-up', name: v.name.trim(), ac: +v.ac || 10, hp: Math.max(1, +v.hp || 1), init: +v.init || 0, notes: v.notes, src: 'Homebrew' }, keep) }}><div className="quick">{f('name', 'Name')}{f('ac', 'AC')}{f('hp', 'HP')}{f('init', 'Initiative bonus')}</div><label className="field">Attacks and abilities<textarea rows={3} value={v.notes} onChange={e => setV({ ...v, notes: e.target.value })} /></label><div className="filters"><button type="button" className="filter" aria-pressed={keep} onClick={() => setKeep(!keep)}>Keep in my homebrew</button><button className="main" disabled={!v.name.trim()}>Add it</button></div></form>
}
