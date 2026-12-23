import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import type { Scored } from '../rules/engine'
import { sign } from '../rules/engine'

/** The parts of a rule people look for at the table: dice, saves, conditions, areas. */
const KEY = /(\b\d+d\d+(?: ?[+−-] ?\d+)?(?: (?:Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder))?(?: damage)?|\b(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throws?|\b(?:Blinded|Charmed|Deafened|Frightened|Grappled|Incapacitated|Invisible|Paralyzed|Petrified|Poisoned|Prone|Restrained|Stunned|Unconscious) condition|\bhalf as much damage|\b(?:Adv|Disadv)antage\b|\b\d+-foot(?:-\w+)*(?: (?:Sphere|Cone|Cube|Line|Cylinder|Emanation))?)/g
const inline = (t: string) => t.split(/(\*\*.+?\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : /^([*_]).+\1$/.test(p) ? <i key={i}>{p.slice(1, -1)}</i> : <Fragment key={i}>{p.split(KEY).map((x, j) => j % 2 ? <b key={j} className="key">{x}</b> : x)}</Fragment>)
/** Long paragraphs are broken between sentences, so no block runs past a few lines. */
export function breakUp(t: string, max = 230): string[] {
  const out: string[] = []
  for (const s of t.split(/(?<=[.!?]["”)]?) (?=[A-Z"“*])/)) if (out.length && (out.at(-1)!.length + s.length < max || s.length < 40)) out[out.length - 1] += ' ' + s; else out.push(s)
  return out
}
const LEAD = /^\*\*_?(.+?)[.:]?_?\*\*\s*(.*)$/
const block = (l: string, k: number | string) => {
  const m = l.match(LEAD)
  return m ? <div className="sub" key={k}><h4>{m[1].replace(/[.:_]+$/, '')}</h4>{breakUp(m[2]).map((x, i) => x && <p key={i}>{inline(x)}</p>)}</div> : <Fragment key={k}>{breakUp(l).map((x, i) => <p key={i}>{inline(x)}</p>)}</Fragment>
}
/** Rules text: short paragraphs, a titled block for each named part, bullet lists and small tables. */
export function Rules({ text }: { text: string }) {
  const out: ReactNode[] = []; let rows: string[][] = [], items: string[] = []
  const flush = (k: number) => {
    if (rows.length) { const [h, ...b] = rows; out.push(<table key={'t' + k}><thead><tr>{h.map((x, i) => <th key={i}>{inline(x)}</th>)}</tr></thead><tbody>{b.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{inline(x)}</td>)}</tr>)}</tbody></table>); rows = [] }
    if (items.length) { out.push(items.every(x => LEAD.test(x)) ? <Fragment key={'u' + k}>{items.map(block)}</Fragment> : <ul key={'u' + k}>{items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); items = [] }
  }
  text.split('\n').forEach((raw, k) => {
    const l = raw.trim()
    if (l.startsWith('|')) { const r = l.slice(1, -1).split('|').map(s => s.trim()); if (!r.every(x => /^:?-+:?$/.test(x))) rows.push(r); return }
    if (/^[-*] /.test(l)) { items.push(l.slice(2)); return }
    flush(k); if (l) out.push(/^(#+ |Table: )/.test(l) ? <h4 key={k}>{l.replace(/^(#+ |Table: )/, '')}</h4> : block(l, k))
  }); flush(-1)
  return <div className="rules">{out.map((o, i) => <Fragment key={i}>{o}</Fragment>)}</div>
}
/** One number that matters, shown big, with its real name and what to do with it. */
export function Callout({ value, name, help, onClick }: { value: ReactNode; name: string; help: string; onClick?: () => void }) {
  const inside = <><b>{value}</b><span><strong>{name}</strong><small>{help}</small></span></>
  return onClick ? <button className="callout" onClick={onClick}>{inside}</button> : <div className="callout">{inside}</div>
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
