import { useEffect, useRef, useState } from 'react'
import { abName } from '../rules/meta'
import { mod, sign } from '../rules/engine'
import { d20s, throwing, toss } from './dice'
import { guardOf, scaled, total, shrugs, soften, TYPES, type Part } from './harm'
import { sayDice, sumOf, throwDamage, withConds, SETS, type Move } from './moves'
import { CONDITIONS } from './parts'
import { refusal, saveLean } from './remind'
import { setSpent, spentOf } from './spent'
import type { Act, Foe, LogData, Monster, State } from './types'

const ABILITY = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
/** What a creature adds to a saving throw: its listed save, or else its ability modifier. */
export const saveBonus = (m: Monster | undefined, ab: string) => m?.save?.[ab] ?? (m?.ab ? mod(m.ab[ABILITY.indexOf(ab as typeof ABILITY[number])]) : 0)
const d20 = () => 1 + Math.floor(Math.random() * 20), num = (v: string, most: number) => v.replace(/\D/g, '').slice(0, 4) && String(Math.min(most, +v.replace(/\D/g, '')))

/** One saving throw for many at once. Monsters are rolled here, players roll on their own phones, and the damage lands by itself. */
export function GroupSave({ s, block, from, log, act, close, move, who, done }: { s: State; block: (f: Foe) => Monster | undefined; from?: LogData['ask']; log?: number; act: Act; close: () => void; move?: Move; who?: string[]; done?: () => void }) {
  // A monster's own move arrives filled in, with its damage already rolled.
  const mine = move?.save, dice = mine?.list.filter(d => !d.or && !d.when) ?? []
  const monsters = s.foes.filter(f => f.kind === 'monster' && ((f.hp ?? 1) > 0 || from?.to.includes(f.id)))
  const [ab, setAb] = useState<string>(from?.ab ?? mine?.ab ?? 'dex'), [dc, setDc] = useState(String(from?.dc ?? mine?.dc ?? '')), [thrown, setThrown] = useState<Part[]>(from?.parts ?? []), [by, setBy] = useState(from ? String(from.by) : ''), [own, setOwn] = useState<Record<string, string>>({}), [half, setHalf] = useState(from?.half ?? mine?.half ?? true), [what, setWhat] = useState(from?.what ?? move?.title ?? '')
  const [to, setTo] = useState<string[]>(() => from?.to ?? who ?? s.area?.who ?? []), [rolls, setRolls] = useState<Record<string, number[]>>({}), [flip, setFlip] = useState<string[]>([]), [refuse, setRefuse] = useState<string[]>([]), [magic, setMagic] = useState(!move || !!move.spell), [conds, setConds] = useState<string[]>(mine && !mine.maybe ? mine.conds : [])
  // The kinds of damage in it. An amount typed over the roll keeps the same mix.
  const parts: Part[] = scaled(thrown.length ? thrown : [{ n: 0, t: '' }], +by || 0).map(x => from?.parts ? x : { ...x, ...(magic ? { m: true } : {}) }), sorts = [...new Set(thrown.map(x => x.t))]
  // wait is true until a move's own damage has landed. air holds what has been thrown and is still in the air.
  const [wait, setWait] = useState(!from && dice.length > 0), air = useRef(new Set<string>())
  const picked = monsters.filter(f => to.includes(f.id)), people = s.players.filter(p => to.includes(p.id))
  // Both dice are thrown at once, so a reason for Advantage that turns up later only changes which one counts.
  const tilt = (f: Foe) => saveLean(block(f), f, ab, { magic, dodging: spentOf(f.id).did === 'Dodge', fx: conds }), roll = (f: Foe) => { const r = rolls[f.id], n = tilt(f).at; return r && (n > 0 ? Math.max(...r) : n < 0 ? Math.min(...r) : r[0]) }
  const passed = (f: Foe) => refuse.includes(f.id) || (!tilt(f).fails && (roll(f) ?? 0) + saveBonus(block(f), ab) >= +dc) !== flip.includes(f.id), lands = (f: Foe) => { const e = half && tilt(f).evades, ok = passed(f), m = block(f); return ok && (!half || e) ? { n: 0, why: [] } : soften(parts, m ? guardOf(m) : {}, { half: ok || e, conditions: f.conditions }) }, takes = (f: Foe) => own[f.id] !== undefined ? +own[f.id] || 0 : lands(f).n
  const resist = (f: Foe) => { const v = refusal(block(f)), left = v?.limit ? v.limit.n - (spentOf(f.id).used[v.name] ?? 0) : 0; return v && left > 0 ? { v, left } : null }
  const flipPass = (id: string, then: () => void) => { setOwn(({ [id]: _, ...rest }) => rest); then() }
  const ready = +dc > 0 && picked.every(f => rolls[f.id]), toggle = (id: string) => setTo(to.includes(id) ? to.filter(x => x !== id) : [...to, id])
  /** Throws the damage, some monsters' saves, or both at once. again replaces saves already rolled. False means the dice were busy. */
  const hurl = (damage: boolean, who: Foe[], again = false, now = false) => {
    const l = damage ? throwDamage(dice) : [], two = Object.fromEntries(who.map(f => [f.id, [d20(), d20()]])), hits = l.map(x => ({ n: sumOf([x]), t: x.part.type.toLowerCase() }))
    const land = () => { for (const f of who) air.current.delete(f.id)
      if (damage) { setThrown(hits); setBy(String(total(hits))); setWait(false) } if (damage || again) setOwn({}); if (again) { setFlip([]); setRefuse([]) }
      setRolls(r => again ? { ...r, ...two } : { ...two, ...r }) }
    if (now) { land(); return true }
    return toss([...l.flatMap(x => x.rolls.map(v => ({ of: +x.part.dice.match(/d(\d+)/)![1], v }))), ...who.flatMap(f => tilt(f).fails ? [] : d20s(two[f.id], tilt(f).at))], land)
  }
  // Monsters roll by themselves once they are picked, so there is nothing to remember. A short pause lets several be picked and thrown together.
  const fresh = picked.filter(f => !rolls[f.id]).map(f => f.id).join()
  useEffect(() => { const t = setTimeout(() => {
    const damage = wait && !air.current.has('damage'), who = picked.filter(f => !rolls[f.id] && !air.current.has(f.id)); if (!damage && !who.length) return
    if (damage) air.current.add('damage'); for (const f of who) air.current.add(f.id)
    if (!hurl(damage, who)) hurl(damage, who, false, true) }, wait || !throwing() ? 0 : 700); return () => clearTimeout(t) }, [fresh])   // eslint-disable-line react-hooks/exhaustive-deps
  const everyone = s.players.filter(p => s.foes.some(f => f.player_id === p.id)), here = everyone.length ? everyone : s.players, allIn = here.length > 0 && here.every(p => to.includes(p.id))
  const apply = async () => { close(); const failed = picked.map(f => ({ f, add: passed(f) ? [] : conds.filter(c => !f.conditions.includes(c) && !shrugs(block(f), c)) })).filter(x => x.add.length)
    if (!await act('save', { ...(log ? { log } : {}), what: people.length ? withConds(what.trim(), conds) : what.trim(), ab, dc: +dc, by: +by || 0, half, ...(+by && parts.some(x => x.t) ? { parts } : {}), players: people.map(p => p.id), foes: picked.map(f => ({ id: f.id, by: takes(f) })) })) return
    for (const f of picked) { const v = refuse.includes(f.id) && refusal(block(f)); if (v) setSpent(f.id, x => ({ ...x, used: { ...x.used, [v.name]: (x.used[v.name] ?? 0) + 1 } })) }
    done?.(); for (const { f, add } of failed) await act('conditions', { foe: f.id, list: [...f.conditions, ...add] }) }
  return <div className="groupsave">
    <div className="fields"><label className="field">Save<select value={ab} onChange={e => setAb(e.target.value)}>{ABILITY.map(a => <option key={a} value={a}>{abName(a)}</option>)}</select></label>
      <label className="field">DC<input inputMode="numeric" value={dc} onChange={e => setDc(num(e.target.value, 40))} /></label>
      <label className="field">Damage<input inputMode="numeric" value={by} onChange={e => { setBy(num(e.target.value, 1000)); setOwn({}) }} /></label>
      <label className="field">Type<select value={sorts.length > 1 ? 'mix' : sorts[0] ?? ''} onChange={e => { setOwn({}); setThrown(e.target.value ? [{ n: +by || 0, t: e.target.value }] : []) }}><option value="">Not set</option>{sorts.length > 1 && <option value="mix">{sorts.join(' and ')}</option>}{TYPES.map(t => <option key={t} value={t}>{t.replace(/^./, c => c.toUpperCase())}</option>)}</select></label></div>
    {+by > 0 && !sorts.some(Boolean) && <p className="help">Set the type and resistances are counted for everyone.</p>}
    <label className="field">What is it? (players see this)<input value={what} maxLength={60} placeholder="Dragon breath" onChange={e => setWhat(e.target.value)} /></label>
    <div className="filters"><button className="filter" aria-pressed={half} onClick={() => { setHalf(!half); setOwn({}) }}>Half damage on a save</button>{dice.length > 0 && <button className="filter" onClick={() => hurl(true, [])}>Reroll {sayDice(dice)}</button>}</div>
    <div className="filters onfail"><span className="help">If they fail:</span>{[...new Set([...mine?.conds ?? [], ...conds])].map(c => <button key={c} className="filter" aria-pressed={conds.includes(c)} onClick={() => setConds(conds.includes(c) ? conds.filter(x => x !== c) : [...conds, c])}>{CONDITIONS[c][0]}</button>)}<select aria-label="Add a condition for a failed save" value="" onChange={e => setConds([...conds, e.target.value])}><option value="">{conds.length ? 'Another condition…' : 'Add a condition…'}</option>{SETS.filter(c => !conds.includes(c)).map(c => <option key={c} value={c}>{CONDITIONS[c][0]}</option>)}</select></div>
    {move && <details><summary>What it says</summary><p>{move.text}</p></details>}
    <h3>Who has to save?</h3>
    <div className="filters">{here.length > 1 && <button className="filter" aria-pressed={allIn} onClick={() => setTo(allIn ? to.filter(x => !here.some(p => p.id === x)) : [...new Set([...to, ...here.map(p => p.id)])])}>All players</button>}{monsters.map(f => <button key={f.id} className="filter" aria-pressed={to.includes(f.id)} onClick={() => toggle(f.id)}>{f.name}</button>)}{s.players.map(p => <button key={p.id} className="filter ally" aria-pressed={to.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}</div>
    {picked.some(f => tilt(f).resists) && <div className="filters"><button className="filter" aria-pressed={magic} onClick={() => setMagic(!magic)}>It’s magic <small>so Magic Resistance gives Advantage</small></button></div>}
    {picked.length > 0 && (+dc > 0 ? <><p className="help rolled">{fresh ? 'Rolling…' : <>{picked.length === 1 ? 'Its save is' : `All ${picked.length} monster saves are`} rolled. <button className="link" onClick={() => hurl(false, picked, true)}>Roll again</button></>}</p>
      <ul className="rows">{picked.map(f => { const n = roll(f), t = tilt(f), b = saveBonus(block(f), ab), r = resist(f); return n === undefined ? null : <li key={f.id} className="res"><span><b>{f.name}</b><small>{t.fails ? `Can’t resist: it fails ${abName(ab)} saves` : `${t.at ? `${rolls[f.id].join(' and ')}, so ` : ''}${n} ${sign(b)} = ${n + b}`}{+by && lands(f).why.length ? `. It ${lands(f).why.map(w => w.startsWith('resists') ? w : 'is ' + w).join(' and ')}` : ''}</small>{!passed(f) && conds.filter(c => shrugs(block(f), c)).map(c => <small key={c}>{CONDITIONS[c][0]} doesn’t work on it</small>)}{t.adv.length > 0 && <small className="up">★ Advantage: {t.adv.join(', ')}</small>}{t.dis.length > 0 && <small className="dn">Disadvantage: {t.dis.join(', ')}</small>}{t.evades && half && <small>Evasion: half if it fails, none if it saves</small>}</span>
        <span className="res-do">{+by > 0 && <label className="takes">Takes<input inputMode="numeric" aria-label={`Damage to ${f.name}`} value={own[f.id] ?? String(lands(f).n)} onChange={e => setOwn({ ...own, [f.id]: num(e.target.value, 1000) })} /></label>}{r && (refuse.includes(f.id) || !passed(f)) && <button className="filter" aria-pressed={refuse.includes(f.id)} onClick={() => flipPass(f.id, () => setRefuse(refuse.includes(f.id) ? refuse.filter(x => x !== f.id) : [...refuse, f.id]))}>Legendary Resistance <small>{r.left} left</small></button>}<button className="filter" aria-pressed={passed(f)} disabled={refuse.includes(f.id)} title="Tap to change the result" onClick={() => flipPass(f.id, () => setFlip(flip.includes(f.id) ? flip.filter(x => x !== f.id) : [...flip, f.id]))}>{passed(f) ? 'Saved' : 'Failed'}</button></span></li> })}</ul></> : <p className="help">Enter the DC to see the monsters’ saves.</p>)}
    {people.length > 0 && <p className="help">{people.map(p => p.name).join(', ')} will get a pop-up to roll in the app, or to type in the d20 they rolled. {+by || conds.length ? `Their bonuses, resistances and damage are worked out for them.` : ''}</p>}
    <button className="main wide" disabled={!to.length || !ready || wait} onClick={() => void apply()}>{picked.length ? people.length ? 'Apply, and ask the players' : 'Apply it' : 'Ask the players to roll'}</button></div>
}
