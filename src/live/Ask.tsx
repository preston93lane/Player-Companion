import { useId, useState } from 'react'
import type { Sheet } from '../ui/bits'
export type Field = { k: string; label: string; value?: string | number; type?: 'number' | 'area' | 'select'; opts?: [string, string][]; list?: string[] }
/** A small form in a pop-up: the DM Screen's dialogs, in one place. */
export const ask = (p: { show: (s: Sheet) => void; close: () => void }, title: string, fields: Field[], ok: string, go: (d: Record<string, string>) => void, help?: string) =>
  p.show({ title, body: <Form key={title} fields={fields} ok={ok} help={help} go={d => { p.close(); go(d) }} /> })
function Form({ fields, ok, go, help }: { fields: Field[]; ok: string; go: (d: Record<string, string>) => void; help?: string }) {
  const id = useId(), [d, setD] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(f => [f.k, String(f.value ?? f.opts?.[0]?.[0] ?? '')]))), set = (k: string, v: string) => setD({ ...d, [k]: v })
  return <form onSubmit={e => { e.preventDefault(); go(d) }}>{help && <p>{help}</p>}<div className="quick">{fields.map((f, i) => <label key={f.k} className={f.type === 'number' ? '' : 'wide'}>{f.label}
    {f.type === 'select' ? <select value={d[f.k]} onChange={e => set(f.k, e.target.value)}>{f.opts!.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      : f.type === 'area' ? <textarea rows={5} autoFocus={!i} value={d[f.k]} onChange={e => set(f.k, e.target.value)} />
      : <input autoFocus={!i} autoComplete="off" inputMode={f.type === 'number' ? 'numeric' : undefined} list={f.list && id + f.k} value={d[f.k]} onChange={e => set(f.k, e.target.value)} onFocus={e => f.type === 'number' && e.target.select()} />}
    {f.list && <datalist id={id + f.k}>{f.list.map(x => <option key={x} value={x} />)}</datalist>}</label>)}</div><button className="main wide">{ok}</button></form>
}
export const int = (v: unknown, or = 0) => { const n = parseInt(String(v), 10); return Number.isFinite(n) ? n : or }
