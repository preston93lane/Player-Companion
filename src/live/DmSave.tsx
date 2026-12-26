import { useState } from 'react'
import { abName } from '../rules/meta'
import { mod, sign } from '../rules/engine'
import { sayDice, sumOf, throwDamage, withConds, SETS, type Move } from './moves'
import { CONDITIONS } from './parts'
import type { Act, Foe, LogData, Monster, State } from './types'

const ABILITY = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
/** What a creature adds to a saving throw: its listed save, or else its ability modifier. */
export const saveBonus = (m: Monster | undefined, ab: string) => m?.save?.[ab] ?? (m?.ab ? mod(m.ab[ABILITY.indexOf(ab as typeof ABILITY[number])]) : 0)
const d20 = () => 1 + Math.floor(Math.random() * 20), num = (v: string, most: number) => v.replace(/\D/g, '').slice(0, 4) && String(Math.min(most, +v.replace(/\D/g, '')))

/** One saving throw for many at once. Monsters are rolled here, players roll on their own phones, and the damage lands by itself. */
export function GroupSave({ s, block, from, log, act, close, move, who, done }: { s: State; block: (f: Foe) => Monster | undefined; from?: LogData['ask']; log?: number; act: Act; close: () => void; move?: Move; who?: string[]; done?: () => void }) {
  // A monster's own move arrives filled in, with its damage already rolled.
  const mine = move?.save, dice = mine?.list.filter(d => !d.or && !d.when) ?? [], hurl = () => String(sumOf(throwDamage(dice)))
  const monsters = s.foes.filter(f => f.kind === 'monster' && ((f.hp ?? 1) > 0 || from?.to.includes(f.id)))
  const [ab, setAb] = useState<string>(from?.ab ?? mine?.ab ?? 'dex'), [dc, setDc] = useState(String(from?.dc ?? mine?.dc ?? '')), [by, setBy] = useState(() => from ? String(from.by) : dice.length ? hurl() : ''), [half, setHalf] = useState(from?.half ?? mine?.half ?? true), [what, setWhat] = useState(from?.what ?? move?.title ?? '')
  const [to, setTo] = useState<string[]>(() => from?.to ?? who ?? s.area?.who ?? []), [rolls, setRolls] = useState<Record<string, number>>({}), [flip, setFlip] = useState<string[]>([]), [conds, setConds] = useState<string[]>(mine && !mine.maybe ? mine.conds : [])
  const picked = monsters.filter(f => to.includes(f.id)), people = s.players.filter(p => to.includes(p.id))
  const roll = (id: string) => rolls[id], passed = (f: Foe) => (roll(f.id) + saveBonus(block(f), ab) >= +dc) !== flip.includes(f.id), takes = (f: Foe) => passed(f) ? half ? Math.floor(+by / 2) : 0 : +by || 0
  const ready = +dc > 0 && picked.every(f => roll(f.id) !== undefined), toggle = (id: string) => setTo(to.includes(id) ? to.filter(x => x !== id) : [...to, id])
  const throwAll = () => { setFlip([]); setRolls(Object.fromEntries(picked.map(f => [f.id, d20()]))) }
  const everyone = s.players.filter(p => s.foes.some(f => f.player_id === p.id)), here = everyone.length ? everyone : s.players, allIn = here.length > 0 && here.every(p => to.includes(p.id))
  const apply = async () => { close(); const failed = picked.filter(f => !passed(f) && conds.some(c => !f.conditions.includes(c)))
    if (!await act('save', { ...(log ? { log } : {}), what: people.length ? withConds(what.trim(), conds) : what.trim(), ab, dc: +dc, by: +by || 0, half, players: people.map(p => p.id), foes: picked.map(f => ({ id: f.id, by: takes(f) })) })) return
    done?.(); for (const f of failed) await act('conditions', { foe: f.id, list: [...new Set([...f.conditions, ...conds])] }) }
  return <div className="groupsave">
    <div className="fields"><label className="field">Save<select value={ab} onChange={e => setAb(e.target.value)}>{ABILITY.map(a => <option key={a} value={a}>{abName(a)}</option>)}</select></label>
      <label className="field">DC<input inputMode="numeric" value={dc} onChange={e => setDc(num(e.target.value, 40))} /></label>
      <label className="field">Damage<input inputMode="numeric" value={by} onChange={e => setBy(num(e.target.value, 1000))} /></label></div>
    <label className="field">What is it? (players see this)<input value={what} maxLength={60} placeholder="Dragon breath" onChange={e => setWhat(e.target.value)} /></label>
    <div className="filters"><button className="filter" aria-pressed={half} onClick={() => setHalf(!half)}>Half damage on a save</button>{dice.length > 0 && <button className="filter" onClick={() => setBy(hurl())}>Reroll {sayDice(dice)}</button>}</div>
    <div className="filters onfail"><span className="help">If they fail:</span>{[...new Set([...mine?.conds ?? [], ...conds])].map(c => <button key={c} className="filter" aria-pressed={conds.includes(c)} onClick={() => setConds(conds.includes(c) ? conds.filter(x => x !== c) : [...conds, c])}>{CONDITIONS[c][0]}</button>)}<select aria-label="Add a condition for a failed save" value="" onChange={e => setConds([...conds, e.target.value])}><option value="">{conds.length ? 'Another condition…' : 'Add a condition…'}</option>{SETS.filter(c => !conds.includes(c)).map(c => <option key={c} value={c}>{CONDITIONS[c][0]}</option>)}</select></div>
    {move && <details><summary>What it says</summary><p>{move.text}</p></details>}
    <h3>Who has to save?</h3>
    <div className="filters">{here.length > 1 && <button className="filter" aria-pressed={allIn} onClick={() => setTo(allIn ? to.filter(x => !here.some(p => p.id === x)) : [...new Set([...to, ...here.map(p => p.id)])])}>All players</button>}{monsters.map(f => <button key={f.id} className="filter" aria-pressed={to.includes(f.id)} onClick={() => toggle(f.id)}>{f.name}</button>)}{s.players.map(p => <button key={p.id} className="filter ally" aria-pressed={to.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}</div>
    {picked.length > 0 && <><button className="quiet wide" onClick={throwAll}>{Object.keys(rolls).length ? 'Roll the monsters again' : `Roll ${picked.length === 1 ? 'its save' : `all ${picked.length} monster saves`}`}</button>
      <ul className="rows">{picked.map(f => roll(f.id) === undefined ? null : <li key={f.id} className="res"><span><b>{f.name}</b><small>{roll(f.id)} {sign(saveBonus(block(f), ab))} = {roll(f.id) + saveBonus(block(f), ab)}{+by ? `, takes ${takes(f)}` : ''}</small></span><button className="filter" aria-pressed={passed(f)} title="Tap to change the result" onClick={() => setFlip(flip.includes(f.id) ? flip.filter(x => x !== f.id) : [...flip, f.id])}>{passed(f) ? 'Saved' : 'Failed'}</button></li>)}</ul></>}
    {people.length > 0 && <p className="help">{people.map(p => p.name).join(', ')} will be asked to roll on {people.length > 1 ? 'their phones' : 'their phone'}. {+by || conds.length ? `What a failed save does to them happens by itself.` : ''}</p>}
    <button className="main wide" disabled={!to.length || !ready} onClick={() => void apply()}>{picked.length ? people.length ? 'Apply, and ask the players' : 'Apply it' : 'Ask the players to roll'}</button></div>
}
