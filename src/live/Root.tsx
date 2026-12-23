import { lazy, Suspense, useState } from 'react'
import { App } from '../ui/App'
import { peek, Refused, saveCode, savedCode, useTable } from './api'
import { PlayerApp } from './Player'
import { catchLink, dropDrafts } from './scribe'
const DmApp = lazy(() => import('./Dm').then(m => ({ default: m.DmApp })))

const linked = () => { catchLink(); const m = location.hash.match(/^#join=([\w-]+)/); if (m) history.replaceState(null, '', location.pathname + location.search); return m?.[1] ?? '' }
export function Root() {
  const [first] = useState(linked), [code, setCode] = useState(() => first ? '' : savedCode()), [solo, setSolo] = useState(false)
  const sit = (c: string) => { saveCode(c); setCode(c); scrollTo(0, 0) }
  if (code) return <Table key={code} code={code} leave={() => sit('')} />
  if (solo) return <App table={() => setSolo(false)} />
  return <Door first={first} sit={sit} solo={() => setSolo(true)} />
}
function Table({ code, leave }: { code: string; leave: () => void }) {
  const table = useTable(code), { state, away, gone } = table
  if (gone) return <div className="door"><h1>That code no longer works</h1><p>Your DM may have made you a new one. Ask them for it.</p><button className="main wide" onClick={leave}>Enter another code</button></div>
  if (!state) return <div className="door"><h1>{away ? 'Can’t reach the table' : 'Joining the table…'}</h1>{away && <><p>Check your connection. This keeps trying by itself.</p><button className="quiet wide" onClick={leave}>Use another code</button></>}</div>
  if (state.role !== 'dm') dropDrafts()   // items from Session Scribe carry secrets, so a player's device keeps none
  return state.role === 'dm' ? <Suspense fallback={<div className="door"><h1>Opening your screen…</h1></div>}><DmApp table={table} leave={leave} /></Suspense> : <PlayerApp table={table} leave={leave} />
}
function Door({ first, sit, solo }: { first: string; sit: (c: string) => void; solo: () => void }) {
  const [t, setT] = useState(first), [busy, setBusy] = useState(false), [bad, setBad] = useState('')
  const go = async () => { setBusy(true); setBad(''); try { await peek(t); sit(t.trim()) } catch (e) { setBad(e instanceof Refused ? 'That code does not match. Check it with your DM: it has no O, I, 0 or 1 in it.' : 'Can’t reach the table. Check your connection, then try again.') } setBusy(false) }
  return <div className="door"><h1>Join your table</h1><p>Type the code from your DM. DMs use their own code here too.</p>
    <form onSubmit={e => { e.preventDefault(); void go() }}><input aria-label="Your code" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="ABCD-2345" value={t} onChange={e => setT(e.target.value.toUpperCase())} />{bad && <p className="reason" role="alert">{bad}</p>}<button className="main wide" disabled={busy || t.replace(/\W/g, '').length < 8}>{busy ? 'Joining…' : 'Join'}</button></form>
    <button className="link" onClick={solo}>Just build a character on this device</button></div>
}
