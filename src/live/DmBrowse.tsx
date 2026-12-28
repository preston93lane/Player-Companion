import { useEffect, useMemo, useRef, useState } from 'react'
import { D, type Spell } from '../rules/data'
import { spellLine } from '../rules/choices'
import { FoldAll, Section, Tools, useReveal } from '../ui/folds'
import { ask } from './Ask'
import type { DmProps } from './Dm'
import { pack, useMonsters } from './DmFight'
import { MonsterForm } from './DmHomebrew'
import { crText } from './monsters'
import { CONDITIONS } from './parts'
import { SpellText } from './PcSheet'
import { spellKey, useKnown } from './spells'
import { StatBlock } from './StatBlock'
import type { Monster } from './types'

type Filter<T> = { id: string; label: string; vals: (l: T[]) => [string, string][]; test: (x: T, v: string) => boolean }
type Sort<T> = [name: string, by: (a: T, b: T) => number]
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1), uniq = <T,>(l: T[], f: (x: T) => string | undefined): [string, string][] => [...new Set(l.map(f).filter(Boolean) as string[])].sort().map(v => [v, cap(v)])
/** Search, filter, sort, and step through the results with Prev and Next or the arrow keys. */
function Browser<T extends { name: string }>({ all, what, filters, sorts, row, detail, acts, busy }: { all: T[]; what: string; filters: Filter<T>[]; sorts: Sort<T>[]; row: (x: T) => string; detail: (x: T) => React.ReactNode; acts: (x: T) => React.ReactNode; busy?: boolean }) {
  const [q, setQ] = useState(''), [full, setFull] = useState(false), [f, setF] = useState<Record<string, string>>({}), [sort, setSort] = useState(0), [i, setI] = useState(0), [n, setN] = useState(100), text = useRef(new WeakMap<object, string>()), list = useRef<HTMLUListElement>(null), { ref: side, reveal } = useReveal<HTMLDivElement>(), using = Object.values(f).filter(Boolean).length
  const res = useMemo(() => {
    const t = q.trim().toLowerCase(), deep = (x: T) => { let b = text.current.get(x); if (b === undefined) text.current.set(x, b = JSON.stringify(x).toLowerCase()); return b.includes(t) }
    return all.filter(x => filters.every(d => !f[d.id] || d.test(x, f[d.id])) && (!t || x.name.toLowerCase().includes(t) || full && deep(x))).sort((a, b) => (t ? +b.name.toLowerCase().startsWith(t) - +a.name.toLowerCase().startsWith(t) : 0) || sorts[sort][1](a, b) || a.name.localeCompare(b.name))
  }, [all, q, full, f, sort])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setI(0); setN(100) }, [q, full, f, sort])
  const at = Math.min(i, Math.max(0, res.length - 1)), x = res[at], go = (d: number) => { const to = Math.max(0, Math.min(res.length - 1, at + d)); setI(to); if (to >= n) setN(n + 100); requestAnimationFrame(() => list.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' })) }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.target instanceof Element && e.target.closest('input,select,textarea,dialog')) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  return <><div className="dm-find"><input type="search" aria-label={`Search ${what} by name`} placeholder={`Search ${what} by name…`} value={q} onChange={e => setQ(e.target.value)} /><Tools label={using ? `Sort and filter (${using} on)` : 'Sort and filter'} keep={'dm:filter:' + what}><label className="check"><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} /> Search full text</label><select aria-label="Sort" value={sort} onChange={e => setSort(+e.target.value)}>{sorts.map(([s], j) => <option key={s} value={j}>Sort: {s}</option>)}</select>
    {filters.map(d => <select key={d.id} aria-label={d.label} value={f[d.id] ?? ''} onChange={e => setF({ ...f, [d.id]: e.target.value })}><option value="">{d.label}</option>{d.vals(all).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>)}</Tools></div>
    <div className="split"><Section title={busy ? 'Loading your full list…' : `${res.length} found`} keep={'dm:list:' + what} brief={x?.name}><ul ref={list} className="rows pick">{res.slice(0, n).map((y, j) => <li key={j} className={j === at ? 'sel' : ''}><button aria-current={j === at ? 'true' : undefined} onClick={() => { setI(j); reveal() }}><span><b>{y.name}</b><small>{row(y)}</small></span></button></li>)}{res.length > n && <li><button onClick={() => setN(n + 100)}>Show more</button></li>}</ul></Section>
      <div className="side" ref={side}><section className="panel"><h2>{x?.name ?? 'No matches'}</h2>{x && <div className="panel-body"><div className="filters"><button className="filter" disabled={!at} onClick={() => go(-1)}>‹ Prev</button><button className="filter" disabled={at >= res.length - 1} onClick={() => go(1)}>Next ›</button>{acts(x)}</div>{detail(x)}</div>}</section></div></div></>
}
const crs = (l: Monster[]): [string, string][] => [...new Set(l.map(m => m.cr).filter((c): c is number => c !== undefined))].sort((a, b) => a - b).map(c => [String(c), crText(c)]), kind = (m: Monster) => m.type?.split(/[ (,]/)[0].toLowerCase()
const MON: Filter<Monster>[] = [{ id: 'lo', label: 'CR from', vals: crs, test: (m, v) => (m.cr ?? -1) >= +v }, { id: 'hi', label: 'CR to', vals: crs, test: (m, v) => m.cr !== undefined && m.cr <= +v }, { id: 'type', label: 'Type', vals: l => uniq(l, kind), test: (m, v) => kind(m) === v }, { id: 'size', label: 'Size', vals: l => uniq(l, m => m.size), test: (m, v) => m.size === v }, { id: 'src', label: 'Source', vals: l => uniq(l, m => m.src), test: (m, v) => m.src === v },
  { id: 'leg', label: 'Legendary', vals: () => [['y', 'Yes']], test: m => !!m.legendary?.length }, { id: 'mv', label: 'Movement', vals: () => ['fly', 'swim', 'burrow', 'climb'].map(v => [v, cap(v)]), test: (m, v) => (m.speed ?? '').toLowerCase().includes(v) }, { id: 'dmg', label: 'Resist/Immune', vals: () => ['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'].map(v => [v, cap(v)]), test: (m, v) => `${m.res} ${m.imm}`.toLowerCase().includes(v) }]
const MSORT: Sort<Monster>[] = [['Name', () => 0], ['CR ↑', (a, b) => (a.cr ?? 0) - (b.cr ?? 0)], ['CR ↓', (a, b) => (b.cr ?? 0) - (a.cr ?? 0)], ['HP ↓', (a, b) => b.hp - a.hp], ['AC ↓', (a, b) => b.ac - a.ac]]
export function DmBestiary(p: DmProps) {
  const mon = useMonsters(p), clone = (m: Monster) => p.show({ title: `Copy of ${m.name}`, body: <MonsterForm m={{ ...m, name: `${m.name} (copy)` }} save={x => { void p.act('saveitem', { data: { name: x.name, kind: 'monster' }, dm: { mon: x } }).then(ok => ok && p.say(`${x.name} saved to your homebrew.`)); p.close() }} /> })
  return <Browser all={mon.list} busy={mon.busy} what="monsters" filters={MON} sorts={MSORT} row={m => `${m.src} · CR ${crText(m.cr)} · ${m.type || '—'} · AC ${m.ac} · HP ${m.hp}`} detail={m => <StatBlock m={m} />}
    acts={m => <><button className="filter strong" onClick={() => void p.act('foes', { list: [pack(m)] }).then(ok => ok && p.say(`${m.name} added.`))}>+ Add to encounter</button><button className="filter" onClick={() => clone(m)}>Clone to homebrew</button></>} />
}
const SP: Filter<Spell>[] = [{ id: 'lv', label: 'Level', vals: () => Array.from({ length: 10 }, (_, i) => [String(i), i ? `Level ${i}` : 'Cantrip']), test: (x, v) => x.lv === +v }, { id: 'sch', label: 'School', vals: l => uniq(l, x => x.school), test: (x, v) => x.school === v }, { id: 'cl', label: 'Class', vals: l => [...new Set(l.flatMap(x => x.cls))].sort().map(c => [c, D.classes[c]?.name ?? cap(c)]), test: (x, v) => x.cls.includes(v) }, { id: 'rit', label: 'Ritual', vals: () => [['y', 'Yes']], test: x => x.rit }, { id: 'con', label: 'Concentration', vals: () => [['y', 'Yes']], test: x => x.conc }]
const SSORT: Sort<Spell>[] = [['Name', () => 0], ['Level ↑', (a, b) => a.lv - b.lv], ['Level ↓', (a, b) => b.lv - a.lv]]
export function DmSpells(p: DmProps) {
  const [what, setWhat] = useState('spells'), add = (x: Spell) => p.s.players.length ? ask(p, `Add ${x.name} to…`, [{ k: 'p', label: 'Player', type: 'select', opts: p.s.players.map(y => [y.id, y.name]) }], 'Add', d => { const y = p.s.players.find(z => z.id === d.p)!, l = y.extra?.spells ?? [], k = spellKey(x); if (l.includes(k)) return p.say(`${y.name} already has ${x.name}.`); void p.act('extra', { player: y.id, set: { spells: [...l, k] } }).then(ok => ok && p.say(y.sheet ? `${x.name} is on your copy of ${y.name}’s sheet. They still pick it on their own phone.` : `${x.name} added to ${y.name}.`)) }) : p.say('Add a player first.')
  return <><div className="dm-bar"><div className="seg">{[['spells', 'Spells'], ['conditions', 'Conditions']].map(([v, n]) => <button key={v} aria-pressed={what === v} onClick={() => setWhat(v)}>{n}</button>)}</div>{what === 'conditions' && <FoldAll />}</div>
    {what === 'spells' ? <Browser all={D.spells} what="spells" filters={SP} sorts={SSORT} row={x => `${x.lv ? `Level ${x.lv}` : 'Cantrip'} · ${cap(x.school)}${x.conc ? ' · Conc.' : ''}${x.rit ? ' · Ritual' : ''} · ${spellLine(x)}`} detail={x => <One name={x.name} />} acts={x => <button className="filter strong" onClick={() => add(x)}>+ Add to player</button>} />
      : <div className="party">{Object.entries(CONDITIONS).map(([id, [n, t]]) => <Section key={id} title={n} keep={'cond:' + id} tucked><p>{t}</p></Section>)}</div>}</>
}
function One({ name }: { name: string }) { const [x] = useKnown([name]); return <SpellText x={x} /> }
