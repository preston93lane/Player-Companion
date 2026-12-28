import { useEffect, useRef, useState } from 'react'
import { DICE, FINISHES, load3d, lookOf, moving, readable, READY, readDiceSet, setDice, toss, type DiceSet, type Look } from './dice'
import { Section } from './parts'
import type { Sheet } from '../ui/bits'
import type { Act, Player } from './types'

const only = ({ die, num, edge, finish }: Look): Look => ({ die, num, edge, finish }), same = (a: Look, b: Look) => JSON.stringify(only(a)) === JSON.stringify(only(b))
/** Dice drawn in 3D on a canvas of their own. */
function Dice3d({ sizes, set, picked = 'all', still, className }: { sizes: number[]; set: DiceSet; picked?: string; still?: boolean; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef({ set, picked }); now.current = { set, picked }
  const again = still ? JSON.stringify(set) : ''
  useEffect(() => { let on = true, stop = () => {}; load3d().then(m => m.showcase(ref.current!, sizes, () => now.current, still)).then(f => { if (on) stop = f; else f() }).catch(() => undefined); return () => { on = false; stop() } }, [again])   // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className={className} aria-hidden />
}
/** Choose how your dice look. Every change shows at once and saves by itself. */
export function DicePick({ start, save }: { start: DiceSet; save: (s: DiceSet) => void }) {
  const [s, setS] = useState(start), [at, setAt] = useState('all'), wait = useRef<DiceSet | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), keep = useRef(save); keep.current = save
  const put = (n: DiceSet) => { setS(n); setDice(n); wait.current = n; clearTimeout(timer.current); timer.current = setTimeout(() => { wait.current = null; keep.current(n) }, 700) }
  useEffect(() => () => { clearTimeout(timer.current); if (wait.current) keep.current(wait.current) }, [])
  const now = at === 'all' ? only(s) : only(lookOf(s, +at)), own = Object.keys(s.own ?? {}), on = moving(s)
  const wear = (l: Look) => { if (at !== 'all') return put({ ...s, own: { ...s.own, [at]: only(l) } }); put({ ...s, ...only(l) }) }
  const match = (which: string[]) => { const rest = Object.fromEntries(Object.entries(s.own ?? {}).filter(([k]) => !which.includes(k))), { own: _, ...bare } = s; put(Object.keys(rest).length ? { ...bare, own: rest } : bare) }
  return <div className="dicepick">
    <Dice3d className="dice-show" sizes={DICE} set={s} picked={at} />
    <button className="quiet wide" disabled={!on} onClick={() => toss([20, 12, 10, 8, 6, 4].map(of => ({ of, v: of === 20 ? 20 : 1 + Math.floor(Math.random() * of) })), () => undefined, s)}>Throw them</button>
    <h3>Which dice?</h3>
    <div className="which">{['all', ...DICE.map(String)].map(d => <button key={d} className="filter" aria-pressed={at === d} onClick={() => setAt(d)}>{d === 'all' ? 'All' : `d${d}`}{own.includes(d) && <i role="img" aria-label=" has its own look" />}</button>)}</div>
    {at === 'all' ? own.length > 0 && <p className="help">{own.map(d => `d${d}`).join(', ')} {own.length > 1 ? 'have looks of their own' : 'has a look of its own'}. <button className="link" onClick={() => match(own)}>Make them all match</button></p>
      : <p className="help">{own.includes(at) ? <button className="link" onClick={() => match([at])}>Match the rest again</button> : `Change anything below and only the d${at} changes.`}</p>}
    <h3>Ready-made</h3>
    <div className="readymade">{READY.map(r => <button key={r.name} aria-pressed={same(r, now)} onClick={() => wear(r)}><Dice3d className="dice-one" sizes={[20]} set={{ ...only(r), glow: false }} still /><span>{r.name}</span></button>)}</div>
    <h3>Your own colors</h3>
    <div className="colors">{([['die', 'Die'], ['num', 'Numbers'], ['edge', 'Edges']] as const).map(([k, n]) => <label key={k}><input type="color" value={now[k]} onChange={e => wear({ ...now, [k]: e.target.value })} /><span>{n}</span></label>)}</div>
    {!readable(now) && <p className="reason" role="status">These numbers may be hard to read on this die. Try a lighter or darker color.</p>}
    <div className="seg four" role="group" aria-label="Finish">{FINISHES.map(([f, n]) => <button key={f} aria-pressed={now.finish === f} onClick={() => wear({ ...now, finish: f })}>{n}</button>)}</div>
    <label className="switch"><input type="checkbox" checked={on} onChange={e => put({ ...s, on: e.target.checked })} /><span><b>Throw 3D dice when I roll</b><small>Off: the number shows right away.</small></span></label>
    <label className="switch"><input type="checkbox" checked={s.glow} disabled={!on} onChange={e => put({ ...s, glow: e.target.checked })} /><span><b>Glow on a natural 20</b></span></label>
  </div>
}
export const diceSheet = (start: DiceSet, save: (s: DiceSet) => void): Sheet => ({ title: 'Your dice', body: <DicePick start={start} save={save} /> })
export function YourDice({ me, act, show }: { me: Player; act: Act; show: (s: Sheet) => void }) {
  const s = readDiceSet(me.used?.dice)
  return <Section title="Your dice" keep="dice" tucked><Dice3d className="dice-row" sizes={[20, 12, 8, 6]} set={s} still /><button className="quiet wide" onClick={() => show(diceSheet(s, x => void act('used', { set: { dice: JSON.stringify(x) } })))}>Change your dice</button></Section>
}
