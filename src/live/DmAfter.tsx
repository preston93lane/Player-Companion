import { useMemo, useState } from 'react'
import { resources } from '../rules/engine'
import { dressed } from './Player'
import { slotSum } from './PcSheet'
import { sharesFiles } from '../ui/print/share'
import { Refused } from './api'
import { fightNote } from './fight-md'
import type { Act, FightLine, LogData, LogLine, State } from './types'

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

/** Hit points aside, what each player has left: spell slots and everything with limited uses. */
const leftOf = (s: State) => new Map(s.players.map(x => { try { const c = x.sheet ? dressed(x.sheet, s.inv.filter(i => i.player === x.id)) : null
    return [x.id, [`Spell slots: ${slotSum(x, c)}`, ...(c ? resources(c).map(r => `${r.name.replace(/ \(.*/, '')} ${Math.max(0, r.max - (Number(x.used?.['res:' + r.name]) || 0))}/${r.max}`) : [])].join(' · ')] } catch { return [x.id, ''] } }))

export type GetFight = (log?: number) => Promise<FightLine[]>
/** Saves a whole fight as a Markdown file. log is the line it ended with; without one it is the fight going on now, or the last one. */
export function ExportFight({ s, log, get, className = 'quiet wide' }: { s: State; log?: number; get: GetFight; className?: string }) {
  const [busy, setBusy] = useState(false), [said, say] = useState(''), [ready, setReady] = useState<File | null>(null)
  const go = async () => {
    setBusy(true); say('')
    let file = ready
    try {
      if (!file) {
        const lines = await get(log), newest = s.log.find(l => l.data?.recap)?.id, end = lines.at(-1)
        const note = fightNote(s, lines, !end?.data?.recap || end.id === newest ? leftOf(s) : undefined)
        file = new File([note.text], note.name, { type: 'text/markdown' })
      }
      if (sharesFiles(file)) { await navigator.share({ files: [file] }); setReady(null) }
      else { const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); say(`Saved as ${file.name}`) }
    } catch (e) {
      const why = (e as Error)?.name
      if (why === 'AbortError' && file) setReady(null)     // they closed the share sheet
      else if (why === 'NotAllowedError' && file) { setReady(file); say('The note is ready. Tap once more to save it.') }   // fetching took too long for the browser to still count the tap
      else say(e instanceof Refused ? e.message : 'The fight was not exported. Check your connection, then try again.')
    } finally { setBusy(false) }
  }
  return <><button className={className} disabled={busy} onClick={() => void go()}>{busy ? 'Exporting…' : ready ? 'Save the note' : 'Export fight as Markdown'}</button><span className="help" role="status">{said}</span></>
}

/** Who did what in the fight that just ended, and what each player has left. */
export function Recap({ s, recap, log, get }: { s: State; recap: NonNullable<LogData['recap']>; log: number; get: GetFight }) {
  const left = useMemo(() => leftOf(s), [s.players, s.inv])   // eslint-disable-line react-hooks/exhaustive-deps
  const best = [...recap.players].sort((a, b) => b.biggest - a.biggest)[0]
  return <div className="recap"><p>{recap.rounds} {recap.rounds === 1 ? 'round' : 'rounds'}.{best?.biggest ? ` Biggest hit: ${best.name}, ${best.biggest} damage.` : ''}</p>
    <table><thead><tr><th>Player</th><th>Dealt</th><th>Biggest</th><th>Healed</th><th>Took</th></tr></thead><tbody>{recap.players.map(p => <tr key={p.id}><th>{p.name}</th><td>{p.dealt}</td><td>{p.biggest}</td><td>{p.healed}</td><td>{p.taken}</td></tr>)}</tbody></table>
    <h3>What they have left now</h3><ul className="rows">{s.players.filter(x => recap.players.some(p => p.id === x.id)).map(x => <li key={x.id} className="res"><span><b>{x.name}: {x.hp} of {x.max_hp} HP</b><small>{left.get(x.id)}</small></span></li>)}</ul>
    <p className="help">Damage you type in on a player’s turn counts as theirs.</p><ExportFight s={s} log={log} get={get} /></div>
}
