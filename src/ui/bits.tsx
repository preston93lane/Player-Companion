import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import type { Scored } from '../rules/engine'
import { sign } from '../rules/engine'

const inline = (t: string) => t.split(/(\*\*.+?\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : /^([*_]).+\1$/.test(p) ? <i key={i}>{p.slice(1, -1)}</i> : p)
/** Rules text: paragraphs, bold, bullet lists and small tables. */
export function Rules({ text }: { text: string }) {
  const out: ReactNode[] = []; let rows: string[][] = [], items: string[] = []
  const flush = (k: number) => {
    if (rows.length) { const [h, ...b] = rows; out.push(<table key={'t' + k}><thead><tr>{h.map((x, i) => <th key={i}>{inline(x)}</th>)}</tr></thead><tbody>{b.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{inline(x)}</td>)}</tr>)}</tbody></table>); rows = [] }
    if (items.length) { out.push(<ul key={'u' + k}>{items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); items = [] }
  }
  text.split('\n').forEach((raw, k) => {
    const l = raw.trim()
    if (l.startsWith('|')) { const r = l.slice(1, -1).split('|').map(s => s.trim()); if (!r.every(x => /^:?-+:?$/.test(x))) rows.push(r); return }
    if (/^[-*] /.test(l)) { items.push(l.slice(2)); return }
    flush(k); if (l) out.push(<p key={k}>{inline(l.replace(/^#+ /, '').replace(/^Table: /, ''))}</p>)
  }); flush(-1)
  return <div className="rules">{out.map((o, i) => <Fragment key={i}>{o}</Fragment>)}</div>
}
/** A framed block with its title in a band across the top. Every group of things on a screen goes in one. */
export function Section({ title, help, wide, children }: { title: string; help?: string; wide?: boolean; children: ReactNode }) {
  return <section className={'panel' + (wide ? ' span' : '')}><h2>{title}</h2><div className="panel-body">{help && <p className="help">{help}</p>}{children}</div></section>
}
export type Sheet = { title: string; body: ReactNode } | null
export function Pop({ sheet, close }: { sheet: Sheet; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (sheet && !d.open) d.showModal(); if (!sheet && d.open) d.close() }, [sheet])
  return <dialog ref={ref} onClose={close} onClick={e => e.target === ref.current && close()} aria-label={sheet?.title}>
    {sheet && <div className="pop"><h2>{sheet.title}</h2><div className="pop-body">{sheet.body}</div><button className="main" onClick={close}>Close</button></div>}
  </dialog>
}
export function WhyBody({ s, plain, extra }: { s: Scored; plain?: boolean; extra?: string }) {
  return <>{extra && <p>{extra}</p>}<table className="why"><tbody>{s.why.map((w, i) => <tr key={i}><td>{w.label}</td><td>{plain && i === 0 ? w.n : sign(w.n)}</td></tr>)}<tr><td>Total</td><td>{plain ? s.value : sign(s.value)}</td></tr></tbody></table>{s.note && <p>{s.note}</p>}</>
}
export type Room = { id: string; name: string; state: 'done' | 'now' | 'ahead'; go?: () => void }
/** Progress drawn as a strip of dungeon map: rooms joined by corridors, lit where you are. */
export function MapStrip({ rooms }: { rooms: Room[] }) {
  return <nav className="map" aria-label="Steps">{rooms.map((r, i) => <Fragment key={r.id}>
    {i > 0 && <span className={'hall ' + (r.state === 'ahead' ? '' : 'open')} />}
    <button className={`room s${i % 4} ${r.state}`} onClick={r.go} disabled={!r.go} aria-current={r.state === 'now' ? 'step' : undefined} aria-label={r.name + (r.state === 'done' ? ', done' : '')}><span /></button>
  </Fragment>)}</nav>
}
export function Step({ value, set, min, max, label }: { value: number; set: (n: number) => void; min: number; max: number; label: string }) {
  return <span className="step"><button aria-label={`Lower ${label}`} disabled={value <= min} onClick={() => set(value - 1)}>−</button><output aria-label={label}>{value}</output><button aria-label={`Raise ${label}`} disabled={value >= max} onClick={() => set(value + 1)}>+</button></span>
}
