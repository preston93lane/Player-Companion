import { useState } from 'react'
import type { Character } from '../rules/character'
import { got, suggest, type Choice, type Opt } from '../rules/choices'
import { abilities, mod, sign } from '../rules/engine'
import type { Ab } from '../rules/meta'
import { Rules } from './bits'

type Props = { c: Character; q: Choice; set: (c: Character) => void }
export function Question(p: Props) {
  return <section className="q">
    <h1>{p.q.title}</h1><p className="help">{p.q.help}</p>
    {p.q.kind === 'bump' ? <Bump {...p} /> : p.q.kind === 'write' ? <Write {...p} /> : <Picker key={p.q.key} {...p} />}
  </section>
}
export function Row({ o, on, tap, multi, good }: { o: Opt; on: boolean; tap: () => void; multi?: boolean; good?: boolean }) {
  const [open, setOpen] = useState(false)
  return <li className={`opt ${on ? 'on' : ''} ${o.off ? 'off' : ''}`}>
    <button className="opt-main" role={multi ? 'checkbox' : 'radio'} aria-checked={on} disabled={!!o.off && !on} onClick={tap}>
      <span className={multi ? 'box' : 'dot'} aria-hidden />
      <span className="opt-text"><span className="opt-name">{o.name}{good && <em>Suggested</em>}</span>{o.tag && <small>{o.tag}</small>}{o.line && <span>{o.line}</span>}{o.off && <span className="reason">{o.off}</span>}</span>
    </button>
    {o.text && <button className="more" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} the full rules for ${o.name}`} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Read'}</button>}
    {open && <Rules text={o.text!} />}
  </li>
}
/** The core list stays short. Everything from the other books waits behind one button, sorted by book. */
export function Shelf({ opts, row, open }: { opts: Opt[]; row: (o: Opt) => React.ReactNode; open?: boolean }) {
  const [on, setOn] = useState(!!open), books = [...new Set(opts.map(o => o.book!))]
  return !opts.length ? null : <>
    <button className="shelf" aria-expanded={on} onClick={() => setOn(!on)}><span>{on ? 'Hide the other books' : `${opts.length} more from other books`}</span><small>{books.join(', ')}</small></button>
    {on && books.map(b => <div key={b}><h2>{b}</h2><ul className="opts">{opts.filter(o => o.book === b).sort((x, y) => +!!x.off - +!!y.off).map(row)}</ul></div>)}
  </>
}
function Picker({ c, q, set }: Props) {
  const [find, setFind] = useState(''), [lv, setLv] = useState('')
  const picks = got(c, q.key), multi = q.count > 1, tops = q.key === 'subclass' ? [] : suggest(q)
  const tap = (id: string) => {
    let n = picks.includes(id) ? (multi || q.optional ? picks.filter(x => x !== id) : picks) : multi ? [...picks, id].slice(-q.count) : [id]
    set({ ...c, picks: { ...c.picks, [q.key]: n } })
  }
  const good = new Set(q.opts.length > 8 ? q.rec.slice(0, q.count + (q.kind === 'spells' ? 4 : 2)) : [])
  const [first] = useState(() => new Set([...picks, ...good]))                    // keep the order still while people tap
  const levels = [...new Set(q.opts.map(o => o.tag).filter(t => /^Level \d$/.test(t ?? '')))] as string[]
  const f = find.trim().toLowerCase(), hit = (o: Opt) => (!f || (o.name + ' ' + (o.line ?? '')).toLowerCase().includes(f)) && (!lv || o.tag === lv)
  const list = q.opts.filter(hit), narrowed = !!(f || lv)
  const rank = (o: Opt) => { const i = q.rec.indexOf(o.id); return i < 0 ? 999 : i }
  const top = narrowed ? [] : list.filter(o => first.has(o.id) && q.opts.length > 8).sort((a, b) => rank(a) - rank(b)), core = list.filter(o => !top.includes(o) && (narrowed || !o.book)), shelf = narrowed ? [] : list.filter(o => !top.includes(o) && o.book), rest = core.filter(o => !o.off), off = core.filter(o => o.off)
  const row = (o: Opt) => <Row key={o.id} o={o} multi={multi} on={picks.includes(o.id)} good={tops.includes(o.id)} tap={() => tap(o.id)} />
  return <>
    {multi && <div className="tally" aria-live="polite"><b>{picks.length} of {q.count}</b>{picks.map(p => <button key={p} className="chip" onClick={() => tap(p)} aria-label={`Remove ${q.opts.find(o => o.id === p)?.name}`}>{q.opts.find(o => o.id === p)?.name}<span aria-hidden>×</span></button>)}</div>}
    {q.opts.length > 14 && <div className="finder"><input type="search" id="find" value={find} onChange={e => setFind(e.target.value)} placeholder="Search" aria-label="Search" />
      {levels.length > 1 && <div className="filters">{levels.map(l => <button key={l} className="filter" aria-pressed={lv === l} onClick={() => setLv(lv === l ? '' : l)}>{l}</button>)}</div>}</div>}
    {top.length > 0 && <><h2>Good picks for you</h2><ul className="opts">{top.map(row)}</ul></>}
    {top.length > 0 && rest.length > 0 && <h2>Everything else</h2>}
    <ul className="opts">{rest.map(row)}</ul>
    <Shelf opts={shelf} row={row} open={shelf.some(o => picks.includes(o.id))} />
    {off.length > 0 && <><h2>Not available</h2><ul className="opts">{off.map(row)}</ul></>}
    {!list.length && <p className="help">Nothing matches. Clear the search to see the full list.</p>}
  </>
}
export function Bump({ c, q, set }: Props) {
  const picks = got(c, q.key), before = abilities(c, q.key, q.key === 'boost' ? 1 : q.lv), left = q.count - picks.length
  const put = (n: string[]) => set({ ...c, picks: { ...c.picks, [q.key]: n } })
  return <>
    <p className="tally" aria-live="polite"><b>{left ? `${left} point${left > 1 ? 's' : ''} left` : q.optional && !picks.length ? 'None' : 'All points used'}</b></p>
    <ul className="bumps">{q.opts.map(o => {
      const n = picks.filter(x => x === o.id).length, v = before[o.id as Ab].value + n, full = v >= q.max!
      return <li key={o.id} className={n ? 'on' : ''}><span className="opt-text"><span className="opt-name">{o.name}</span><span>{o.line}</span></span>
        <span className="score"><b>{v}</b><small>{sign(mod(v))}</small></span>
        <span className="pm"><button aria-label={`Take a point from ${o.name}`} disabled={!n} onClick={() => put(picks.filter((x, i) => i !== picks.lastIndexOf(o.id)))}>−</button><button aria-label={`Add a point to ${o.name}`} disabled={!left || n >= q.cap! || full} onClick={() => put([...picks, o.id])}>+</button></span></li>
    })}</ul></>
}
export function Write({ c, q, set }: Props) {
  const l = c.notes[q.key]?.length ? c.notes[q.key] : [{ name: '', text: '' }]
  const put = (n: typeof l) => set({ ...c, notes: { ...c.notes, [q.key]: n } })
  const edit = (i: number, x: Partial<(typeof l)[0]>) => put(l.map((e, j) => i === j ? { ...e, ...x } : e))
  return <div className="write">{l.map((e, i) => <fieldset key={i}>
    <label>Name<input id={`n${i}`} value={e.name} onChange={v => edit(i, { name: v.target.value })} /></label>
    <label>What it does<textarea id={`t${i}`} rows={3} value={e.text} onChange={v => edit(i, { text: v.target.value })} /></label>
    {q.key !== 'subclass:own' && <label className="uses">Uses before a rest (leave at 0 if unlimited)<input id={`u${i}`} type="number" inputMode="numeric" min={0} max={99} value={e.uses ?? 0} onChange={v => edit(i, { uses: Math.max(0, Math.min(99, +v.target.value || 0)) })} /></label>}
    {l.length > 1 && <button className="plain" onClick={() => put(l.filter((_, j) => j !== i))}>Remove this one</button>}
  </fieldset>)}
    {l.length < (q.more ?? 1) && <button className="quiet" onClick={() => put([...l, { name: '', text: '' }])}>Add another feature</button>}</div>
}
