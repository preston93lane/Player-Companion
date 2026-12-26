import { useMemo, useState } from 'react'
import { resources } from '../rules/engine'
import { dressed } from './Player'
import { slotSum } from './PcSheet'
import type { Act, LogData, LogLine, State } from './types'

/** Change what a hit did: who it landed on, whether it landed, and how much. */
export function FixHit({ s, line, act, close }: { s: State; line: LogLine; act: Act; close: () => void }) {
  const hit = line.data!.hit, miss = line.data!.miss, heal = hit ? hit.n > 0 : !!miss?.heal
  const [to, setTo] = useState(hit?.to ?? miss!.to), [landed, setLanded] = useState(!!hit), [by, setBy] = useState(hit ? String(Math.abs(hit.n)) : '')
  const targets = [...s.players.map(p => [p.id, p.name]), ...s.foes.filter(f => f.kind === 'monster').map(f => [f.id, f.name])]
  return <><p>{line.text}</p>
    <label className="field">{heal ? 'Who was healed?' : 'Who was it aimed at?'}<select value={to} onChange={e => setTo(e.target.value)}>{!targets.some(t => t[0] === to) && <option value={to}>Someone no longer in the fight</option>}{targets.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
    <div className="seg two"><button aria-pressed={landed} onClick={() => setLanded(true)}>{heal ? 'It happened' : 'It hit'}</button><button aria-pressed={!landed} onClick={() => setLanded(false)}>{heal ? 'It didn’t' : 'It missed'}</button></div>
    {landed && <label className="field">{heal ? 'Hit points healed' : 'Damage'}<input inputMode="numeric" value={by} onChange={e => setBy(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>}
    <button className="main wide" disabled={!targets.some(t => t[0] === to) || landed && !(+by > 0)} onClick={() => { close(); void act('fix', { log: line.id, to, by: landed ? +by : 0 }) }}>Save the change</button></>
}

/** Who did what in the fight that just ended, and what each player has left. */
export function Recap({ s, recap }: { s: State; recap: NonNullable<LogData['recap']> }) {
  const left = useMemo(() => new Map(s.players.map(x => { try { const c = x.sheet ? dressed(x.sheet, s.inv.filter(i => i.player === x.id)) : null
    return [x.id, [`Spell slots: ${slotSum(x, c)}`, ...(c ? resources(c).map(r => `${r.name.replace(/ \(.*/, '')} ${Math.max(0, r.max - (Number(x.used?.['res:' + r.name]) || 0))}/${r.max}`) : [])].join(' · ')] } catch { return [x.id, ''] } })), [s.players, s.inv])
  const best = [...recap.players].sort((a, b) => b.biggest - a.biggest)[0]
  return <div className="recap"><p>{recap.rounds} {recap.rounds === 1 ? 'round' : 'rounds'}.{best?.biggest ? ` Biggest hit: ${best.name}, ${best.biggest} damage.` : ''}</p>
    <table><thead><tr><th>Player</th><th>Dealt</th><th>Biggest</th><th>Healed</th><th>Took</th></tr></thead><tbody>{recap.players.map(p => <tr key={p.id}><th>{p.name}</th><td>{p.dealt}</td><td>{p.biggest}</td><td>{p.healed}</td><td>{p.taken}</td></tr>)}</tbody></table>
    <h3>What they have left now</h3><ul className="rows">{s.players.filter(x => recap.players.some(p => p.id === x.id)).map(x => <li key={x.id} className="res"><span><b>{x.name}: {x.hp} of {x.max_hp} HP</b><small>{left.get(x.id)}</small></span></li>)}</ul>
    <p className="help">Damage you type in on a player’s turn counts as theirs.</p></div>
}
