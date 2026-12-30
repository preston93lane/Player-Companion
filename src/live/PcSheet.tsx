import { Fragment } from 'react'
import { Part } from '../ui/folds'
import { blank, type Character } from '../rules/character'
import { isManeuver } from '../rules/battle-master'
import { abilities, casting, maneuvers, mod, readySpells, resources, save, sign, skill, slots, training } from '../rules/engine'
import { D, SPELL } from '../rules/data'
import { ABILITIES } from '../rules/meta'
import { Rules } from '../ui/bits'
import { SpellCard } from '../ui/SpellCard'
import { ask, int } from './Ask'
import { slotName } from './backup'
import type { DmProps } from './Dm'
import { afterRest } from './Play'
import { findSpell, spellKey, useKnown, type Known } from './spells'
import type { Counter, Extra, Player } from './types'

const NOBODY = { ...blank(), classId: 'fighter' }   // a spell card without anyone's own bonuses
export const SLOT = /^Level (\d) spell slots$/
export const slotsOf = (x: Player, c: Character | null): [lv: number, max: number, used: number][] => c ? slots(c).map(s => [s.lv, s.n, Math.min(s.n, Number(x.used?.[`slot:${s.lv}`] ?? 0))])
  : (x.used?.own ?? []).flatMap(o => { const m = o.n.match(SLOT); return m ? [[+m[1], o.max, o.u] as [number, number, number]] : [] }).sort((a, b) => a[0] - b[0])
export const slotSum = (x: Player, c: Character | null) => slotsOf(x, c).map(([l, m, u]) => `Lv${l} ${m - u}/${m}`).join(' · ') || 'none set'
/** Ability scores, passives and save DC, from the full sheet when there is one and from the DM's notes when not. Saves need the full sheet, because the notes don't say which ones have proficiency. */
export function numbers(x: Player, c: Character | null) {
  const e = x.extra ?? {}, a = c && abilities(c)
  return { sc: ABILITIES.map(({ id }) => [id, a ? a[id].value : e.sc?.[id], c ? save(c, id).value : undefined] as const), pp: x.pp ?? 10, pi: c ? 10 + skill(c, 'insight').value : e.pi, pv: c ? 10 + skill(c, 'investigation').value : e.pv, sdc: c ? casting(c)?.dc.value : e.sdc }
}
export function Numbers({ x, c }: { x: Player; c: Character | null }) {
  const n = numbers(x, c), rows = [['Passive Perception', n.pp], ['Passive Insight', n.pi], ['Passive Investigation', n.pv], ['Spell save DC', n.sdc]] as const
  return <div className="pctop"><ul className="abrow">{n.sc.map(([k, v, sv]) => <li key={k}><small>{k.toUpperCase()}</small><b>{v === undefined ? '–' : sign(mod(v))}</b>{sv !== undefined && <span className="sv" title="Saving throw"><i className="sr">Save </i>{sign(sv)}</span>}<small>{v ?? 'not set'}</small></li>)}</ul><dl>{rows.map(([l, v]) => v !== undefined && <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></div>
}
export function SpellText({ x }: { x: Known }) {
  if (x.spell) return <SpellCard c={NOBODY} id={x.spell.id} />
  const o = x.old; if (!o) return <p className="help">This spell’s rules are not in the app. Check your book.</p>
  return <div className="spell"><p className="spell-kind">{o.level ? `Level ${o.level}` : 'Cantrip'}, {o.school}</p><dl className="spell-facts">{([['Casting time', x.time], ['Range', o.range], ['Lasts', o.duration], ['You need', [o.components?.join(', ').toUpperCase(), o.material].filter(Boolean).join(': ')]] as const).map(([n, v]) => v && <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl><Rules text={o.description ?? ''} />{(o.higherLevelSlot ?? o.cantripUpgrade) && <p><b>{o.level ? 'With a higher slot. ' : 'As you level up. '}</b>{o.higherLevelSlot ?? o.cantripUpgrade}</p>}</div>
}
type Row = { id: string; n: string; max: number; used: number; rest: string; src?: string; sk?: string; set: (n: number) => void; at?: number }
/** Dark circles are spent, light ones are left. Tapping one spends or returns everything up to it. */
const Dots = ({ r }: { r: Pick<Row, 'n' | 'max' | 'used' | 'set'> }) => <span className="dots">{Array.from({ length: r.max }, (_, i) => <button key={i} className={i < r.used ? 'on' : ''} aria-label={`${r.n} ${i + 1}, ${i < r.used ? 'used' : 'available'}`} onClick={() => r.set(i < r.used ? i : i + 1)} />)}</span>

/** The DM's copy of a character sheet, opened from their card on the board. Slots and uses are the same ones on the player's phone. */
export function PcSheet({ x, c, opened, ...p }: DmProps & { x: Player; c: Character | null; opened: { has: (k: string) => boolean; flip: (k: string, on?: boolean) => void } }) {
  const { act, say } = p, used = x.used ?? {}, own = used.own ?? [], e = x.extra ?? {}, to = { player: x.id }, names = D.spells.map(s => s.name)
  const setOwn = (l: Counter[]) => void act('used', { ...to, set: { own: l } }), more = (set: Extra) => void act('extra', { ...to, set })
  const mine = own.map((o, at): Row => ({ id: o.n + at, n: o.n, max: o.max, used: o.u, rest: o.rest === 'long' ? 'long rest' : 'short rest', src: o.src, sk: o.sk, at, set: u => setOwn(own.map((y, j) => j === at ? { ...y, u } : y)) }))
  const sheet = c ? resources(c).map((r): Row => ({ id: 'res:' + r.name, n: r.name, max: r.max, used: Math.min(r.max, Number(used['res:' + r.name] ?? 0)), rest: r.back.toLowerCase(), set: v => void act('used', { ...to, set: { ['res:' + r.name]: v || null } }) })) : []
  const res = [...sheet, ...mine.filter(r => !own[r.at!].free && !SLOT.test(r.n))], free = mine.filter(r => own[r.at!].free), sl = slotsOf(x, c), onSheet = c ? readySpells(c).map(r => spellKey(SPELL.get(r.id)!)) : [], known = useKnown([...new Set([...onSheet, ...(e.spells ?? [])])]), freeKnown = useKnown(free.map(r => r.sk || r.n))
  const REST: [string, string][] = [['short', 'Short rest (and long rest)'], ['long', 'Long rest only']], has = c ? maneuvers(c) : [], noted = (e.mans ?? []).filter(m => !has.some(h => isManeuver(m.name, h.name))), cap = (v: string, or: number) => Math.max(1, Math.min(20, int(v, or)))
  const rest = (long: boolean) => { const { turn, ...now } = used, { turn: _, ...then } = afterRest(now, c, long); void turn; void act('used', { ...to, set: { ...Object.fromEntries(Object.keys(now).map(k => [k, null])), ...then } }) }
  const edit = (r: Row) => { const o = own[r.at!]; ask(p, `Edit ${o.n}`, [{ k: 'n', label: 'Name', value: o.n }, { k: 'max', label: 'Max uses', type: 'number', value: o.max }, { k: 'rest', label: 'Recharges on', type: 'select', opts: REST, value: o.rest }], 'Save', d => { const max = cap(d.max, o.max); setOwn(own.map((y, j) => j === r.at ? { ...y, n: d.n.trim() || o.n, max, rest: d.rest as 'short', u: Math.min(o.u, max) } : y)) }) }
  const addSpell = () => ask(p, `Add a spell to ${x.name}`, [{ k: 's', label: 'Spell name', list: names }], 'Add', d => { const s = findSpell(d.s), k = s ? spellKey(s) : d.s.trim().toLowerCase(); if (!k) return; if (e.spells?.includes(k)) return say(`${x.name} already has ${s?.name ?? d.s}.`); more({ spells: [...(e.spells ?? []), k] }); if (!s) say('Not in the spell list, so it was added without its rules.') })
  const addFree = () => ask(p, `Add free-cast spells for ${x.name}`, [{ k: 's', label: 'Spell names, separated by commas', list: names }, { k: 'max', label: 'Uses of each', type: 'number', value: 1 }, { k: 'rest', label: 'Recharges on', type: 'select', opts: [...REST].reverse() }, { k: 'src', label: 'Source (species, class, feat…)' }], 'Add', d => { const l = d.s.split(',').map(t => t.trim()).filter(Boolean); if (l.length) setOwn([...own, ...l.map((t): Counter => { const s = findSpell(t); return { n: s?.name ?? t, max: cap(d.max, 1), u: 0, rest: d.rest as 'long', free: true, sk: s ? spellKey(s) : '', src: d.src.trim() } })]) })
  const addRes = () => ask(p, `Add a class resource for ${x.name}`, [{ k: 'p', label: 'Preset', type: 'select', opts: [['asg', 'Action Surge (1 use, short rest)'], ['sd', 'Superiority Dice (4 dice, short rest)'], ['x', 'Custom']] }, { k: 'n', label: 'Name (needed for Custom, and renames a preset)' }, { k: 'max', label: 'Max uses (blank for the usual)', type: 'number' }, { k: 'rest', label: 'Recharges on', type: 'select', opts: REST }], 'Add', d => { const [n, m] = d.p === 'asg' ? ['Action Surge', 1] as const : d.p === 'sd' ? ['Superiority Dice', 4] as const : ['', 1] as const, name = d.n.trim() || n; if (!name) return say('Give the resource a name.'); setOwn([...own, { n: name, max: cap(d.max, m), u: 0, rest: d.rest as 'short' }]) })
  const setSlots = () => ask(p, `Spell slots for ${x.name}`, Array.from({ length: 9 }, (_, i) => ({ k: String(i + 1), label: `Level ${i + 1}`, type: 'number' as const, value: sl.find(s => s[0] === i + 1)?.[1] ?? 0 })), 'Save', d => setOwn([...Object.entries(d).flatMap(([l, v]): Counter[] => { const max = Math.max(0, Math.min(9, int(v))); return max ? [{ n: slotName(l), max, u: Math.min(max, sl.find(s => s[0] === +l)?.[2] ?? 0), rest: 'long' }] : [] }), ...own.filter(o => !SLOT.test(o.n))]))
  const fold = (k: string, head: React.ReactNode, body: React.ReactNode) => <details key={k} open={opened.has(x.id + k)} onToggle={ev => opened.flip(x.id + k, ev.currentTarget.open)}><summary>{head}</summary>{opened.has(x.id + k) && body}</details>
  const line = (s: Known) => <small>{s.lv ? `Lv ${s.lv}` : 'Cantrip'}{s.time && ` · ${s.time}`}{s.conc && ' · Conc.'}</small>
  const resRow = (r: Row) => <div className="slr" key={r.id}><b>{r.n}</b><Dots r={r} /><small>{r.max - r.used}/{r.max} left · {r.rest}{r.src && ` · ${r.src}`}</small>{r.at !== undefined && <><button aria-label={`Edit ${r.n}`} title="Edit" onClick={() => edit(r)}>✎</button><button aria-label={`Remove ${r.n}`} title="Remove" onClick={() => setOwn(own.filter((_, j) => j !== r.at))}>✕</button></>}</div>
  return <article className="stat pcs"><h3 className="big">{x.name}</h3><p className="help">{x.line || 'Player character'}</p><Numbers x={x} c={c} />
    <div className="pcg"><section><Part as="h4" title="Class resources" keep="pc:res" brief={res.map(r => `${r.n.replace(/ \(.*/, '')} ${r.max - r.used}/${r.max}`).join(', ')}>{res.map(resRow)}{!res.length && <p className="help">None yet. Add Action Surge, Superiority Dice, or anything else with limited uses.</p>}<div className="filters"><button onClick={addRes}>+ Resource</button><button onClick={() => ask(p, `Add a maneuver for ${x.name}`, [{ k: 'name', label: 'Maneuver name' }, { k: 'desc', label: 'What it does', type: 'area' }], 'Add', d => { if (d.name.trim()) more({ mans: [...(e.mans ?? []), { name: d.name.trim(), desc: d.desc.trim() }] }) })}>+ Maneuver</button>{[...res, ...free].some(r => !/^long/.test(r.rest)) && <button onClick={() => rest(false)}>Short rest</button>}{res.length + free.length > 0 && !sl.length && <button onClick={() => rest(true)}>Long rest</button>}</div></Part>
        {has.length + noted.length > 0 && <Part as="h4" title="Maneuvers" keep="pc:mans" brief={[...has, ...noted].map(m => m.name).join(', ')}>{has.map(m => fold('m:' + m.name, <b>{m.name}</b>, <Rules text={m.text} />))}{noted.map(m => fold('m:' + m.name, <b>{m.name}</b>, <>{m.desc ? <Rules text={m.desc} /> : <p className="help">No description.</p>}<button onClick={() => more({ mans: e.mans!.filter(y => y !== m) })}>Remove maneuver</button></>))}</Part>}
        {c && <Trained c={c} />}</section>
      <section><Part as="h4" title="Spell slots" keep="pc:slots" brief={slotSum(x, c)}>{sl.map(([l, max, u]) => <div className="slr" key={l}><b>Lv {l}</b><Dots r={{ n: `Level ${l} slot`, max, used: u, set: v => c ? void act('used', { ...to, set: { [`slot:${l}`]: v || null } }) : setOwn(own.map(o => o.n === slotName(l) ? { ...o, u: v } : o)) }} /><small>{max - u}/{max} left</small></div>)}{!sl.length && <p className="help">No slots set.</p>}<div className="filters">{!c && <button onClick={setSlots}>Set slots</button>}{sl.length > 0 && <button onClick={() => rest(true)}>Long rest</button>}</div></Part></section>
      <section><Part as="h4" title="Spells" keep="pc:spells" brief={known.map(s => s.name).join(', ')}>{free.length > 0 && <><h5>Free casts</h5>{free.map(r => { const s = freeKnown.find(k => k.key === (r.sk || r.n)); return <div key={r.id}>{resRow(r)}{s && fold('f:' + r.id, line(s), <SpellText x={s} />)}</div> })}</>}{known.map(s => fold(s.key, <><b>{s.name}</b> {line(s)}</>, <><SpellText x={s} />{!onSheet.includes(s.key) && <button onClick={() => more({ spells: e.spells!.filter(k => k !== s.key) })}>Remove spell</button>}</>))}<div className="filters"><button onClick={addSpell}>+ Add spell</button><button onClick={addFree}>+ Free spell</button></div></Part></section></div></article>
}
function Trained({ c }: { c: Character }) {
  const t = training(c), l: [string, string][] = [['Armor', t.armor.join(', ') || 'None'], ['Weapons', t.weapons.join(', ')], ['Weapon masteries', t.masteries.map(w => `${w.name} (${w.mastery})`).join(', ')], ['Tools', t.tools.join(', ')]]
  return <Part as="h4" title="Training" keep="pc:training" brief={l[0][1]}><dl className="facts">{l.map(([n, v]) => v && <Fragment key={n}><dt>{n}</dt><dd>{v}</dd></Fragment>)}</dl></Part>
}
/** Traits sit on the card itself, so nobody forgets them mid-fight. */
export function Traits({ x, ...p }: DmProps & { x: Player }) {
  const l = x.extra?.traits ?? [], save = (traits: Extra['traits']) => void p.act('extra', { player: x.id, set: { traits } }), F = (t = { name: '', note: '' }) => [{ k: 'name', label: 'Trait name (such as Fey Ancestry)', value: t.name }, { k: 'note', label: 'Short note shown on the card', value: t.note }]
  return <div className="trs">{l.map((t, i) => <span key={t.name + i} className="tr"><button title="Edit trait" onClick={() => ask(p, 'Edit trait', F(t), 'Save', d => save(l.map((y, j) => j === i ? { name: d.name.trim() || t.name, note: d.note.trim() } : y)))}><b>{t.name}</b>{t.note && ` · ${t.note}`}</button><button aria-label={`Remove ${t.name}`} title="Remove trait" onClick={() => save(l.filter((_, j) => j !== i))}>✕</button></span>)}<button className="tadd" onClick={() => ask(p, `Add a trait for ${x.name}`, F(), 'Add', d => { if (d.name.trim()) save([...l, { name: d.name.trim(), note: d.note.trim() }]) })}>+ Trait</button></div>
}
