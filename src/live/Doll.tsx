import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { SLOT_NAME, slotOf, twoHanded, type Slot } from './items'
import { snug, tint } from './parts'
import type { Held } from './types'

/**
 * Drag with a finger or a mouse. A finger has to rest a moment first, so the page still scrolls.
 * Anything with data-drop="name" is somewhere to let go.
 */
export function useDrag(drop: (h: Held, to: string) => void) {
  const [drag, setDrag] = useState<{ h: Held; over: string } | null>(null), live = useRef<{ h: Held; x: number; y: number; on: boolean; timer: number; over: string; touch: boolean } | null>(null)
  const begin = useRef(() => {}), ghost = useRef<HTMLDivElement>(null), dropped = useRef(drop), eat = useRef(false), scroll = useRef(0)
  dropped.current = drop
  useEffect(() => {
    const spot = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop ?? ''
    const place = () => { const d = live.current!; if (ghost.current) ghost.current.style.transform = `translate(${d.x - 40}px, ${d.y - 76}px)`; const over = spot(d.x, d.y); if (over !== d.over) { d.over = over; setDrag({ h: d.h, over }) } }
    const roll = () => { const d = live.current; if (!d?.on) return; const near = 90, by = d.y < near ? -10 : d.y > innerHeight - near - 60 ? 10 : 0; if (by) { (document.elementFromPoint(d.x, innerHeight / 2)?.closest('.views > main') ?? window).scrollBy(0, by); place() } scroll.current = requestAnimationFrame(roll) }
    const start = () => { const d = live.current!; d.on = true; clearTimeout(d.timer); d.over = spot(d.x, d.y); setDrag({ h: d.h, over: d.over }); try { navigator.vibrate?.(20) } catch { /* not on this phone */ } scroll.current = requestAnimationFrame(() => { place(); roll() }) }
    const end = (go: boolean) => { const d = live.current; if (!d) return; clearTimeout(d.timer); cancelAnimationFrame(scroll.current); live.current = null; if (d.on) { eat.current = true; setTimeout(() => { eat.current = false }, 50); setDrag(null); if (go && d.over) dropped.current(d.h, d.over) } }
    const move = (e: PointerEvent) => { const d = live.current; if (!d) return; const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8
      if (!d.on && d.touch) { if (far) end(false); return }
      d.x = e.clientX; d.y = e.clientY
      if (!d.on && far) start(); else if (d.on) place() }
    // Once something is picked up, the finger moves it and not the page.
    const still = (e: TouchEvent) => { const d = live.current; if (!d?.on) return; e.preventDefault(); d.x = e.touches[0].clientX; d.y = e.touches[0].clientY; place() }
    const up = () => end(true), cancel = () => end(false), lost = (e: PointerEvent) => { if (!live.current?.on || e.pointerType !== 'touch') cancel() }
    const click = (e: Event) => { if (eat.current) { e.preventDefault(); e.stopPropagation(); eat.current = false } }
    const hold = (e: TouchEvent) => { if (e.type === 'touchend') up(); else cancel() }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', lost); addEventListener('touchmove', still, { passive: false }); addEventListener('touchend', hold); addEventListener('touchcancel', hold); addEventListener('click', click, true)
    begin.current = start
    return () => { end(false); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', lost); removeEventListener('touchmove', still); removeEventListener('touchend', hold); removeEventListener('touchcancel', hold); removeEventListener('click', click, true) }
  }, [])
  const lift = (h: Held) => ({
    'data-drag': true,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onPointerDown: (e: RPointerEvent) => { if (e.button !== 0) return; const touch = e.pointerType !== 'mouse'; live.current = { h, x: e.clientX, y: e.clientY, on: false, over: '', touch, timer: touch ? window.setTimeout(() => begin.current(), 260) : 0 } },
  })
  const held = drag && <div className="ghost" ref={ghost} aria-hidden>{drag.h.data.name}</div>
  return { drag, lift, held }
}

export const Square = ({ h, open, lift, className = '' }: { h: Held; open: (h: Held) => void; lift: ReturnType<typeof useDrag>['lift']; className?: string }) => {
  const low = h.data.att && h.worn && !h.attuned
  return <li className={'sq' + tint(h.data) + snug(h.data.name) + (className && ' ' + className)}><button {...lift(h)} aria-label={[h.data.name, h.qty > 1 && h.qty, h.attuned && 'attuned', low && 'not attuned'].filter(Boolean).join(', ')} onClick={() => open(h)}><b>{h.data.name}</b><span>{h.attuned ? <i>Attuned</i> : low ? <i className="low">Not attuned</i> : h.note ? <i>Note</i> : null}</span>{h.qty > 1 && <em>×{h.qty}</em>}</button></li>
}

/** Where everything sits on the body. Two rings, because there are two hands. */
const PLACES: [key: string, slot: Slot, col: number, row: number][] = [['neck', 'neck', 1, 1], ['head', 'head', 2, 1], ['back', 'back', 3, 1], ['arms', 'arms', 1, 2], ['chest', 'chest', 2, 2], ['ring1', 'ring', 3, 2], ['main', 'main', 1, 3], ['waist', 'waist', 2, 3], ['off', 'off', 3, 3], ['hands', 'hands', 1, 4], ['feet', 'feet', 2, 4], ['ring2', 'ring', 3, 4]]
export type Fill = { place: Record<string, Held>; extra: Held[]; both?: Held }
/** Sorts what is worn into its places. second lists things the player has put in their off hand or on their other ring finger. */
export function fill(on: Held[], second: string[] = []): Fill {
  const place: Record<string, Held> = {}, extra: Held[] = []
  const hands = on.filter(h => { const s = slotOf(h.data); return s === 'main' || s === 'off' }).sort((a, b) => +(slotOf(a.data) === 'off' || second.includes(a.id)) - +(slotOf(b.data) === 'off' || second.includes(b.id)))
  const both = hands.find(h => twoHanded(h.data))
  for (const h of hands) { const want = slotOf(h.data) === 'off' || second.includes(h.id) ? ['off', 'main'] : ['main', 'off']; const at = both === h ? 'main' : want.find(k => !place[k] && !(k === 'off' && both)); if (at) place[at] = h; else extra.push(h) }
  for (const h of on) { const s = slotOf(h.data); if (s === 'main' || s === 'off') continue; const at = s === 'ring' ? (second.includes(h.id) ? ['ring2', 'ring1'] : ['ring1', 'ring2']).find(k => !place[k]) : s; if (at && !place[at]) place[at] = h; else extra.push(h) }
  return { place, extra, both }
}
/** Whether something can be let go on a place. */
export const fitsPlace = (h: Held, key: string) => { const s = slotOf(h.data), at = PLACES.find(p => p[0] === key)?.[1]; return !!at && (s === at || s === 'main' && at === 'off' && !twoHanded(h.data)) }

/** A body with a place for everything that can be worn or held. Empty places say what goes there. */
export function Doll({ on, second, drag, lift, open, pick, preview, children }: { on: Held[]; second: string[]; drag: ReturnType<typeof useDrag>['drag']; lift: ReturnType<typeof useDrag>['lift']; open: (h: Held) => void; pick: (slot: Slot, key: string) => void; preview?: ReactNode; children?: ReactNode }) {
  const { place, extra, both } = fill(on, second)
  return <div className="doll">
    <div className="body">
      <svg viewBox="0 0 120 360" aria-hidden preserveAspectRatio="xMidYMid meet"><path d="M60 8c-15 0-24 11-24 27 0 11 5 20 12 24v10c-17 3-29 8-33 17-5 12-7 45-9 77-1 8 10 10 12 2l9-58 4-3-1 55-4 25c-1 8 0 10 1 16l5 148c1 9 17 9 18 0l8-128h4l8 128c1 9 17 9 18 0l5-148c1-6 2-8 1-16l-4-25-1-55 4 3 9 58c2 8 13 6 12-2-2-32-4-65-9-77-4-9-16-14-33-17V59c7-4 12-13 12-24 0-16-9-27-24-27z" /></svg>
      {PLACES.map(([key, slot, col, row]) => {
        const h = place[key], two = key === 'off' && both, ok = !!drag && fitsPlace(drag.h, key), over = drag?.over === key
        return <div key={key} className={'spot' + (ok ? ' can' : '') + (ok && over ? ' over' : '')} style={{ gridColumn: col, gridRow: row }} data-drop={ok ? key : undefined}>
          {h ? <ul className="squares"><Square h={h} open={open} lift={lift} /></ul>
            : two ? <button className="hole two" onClick={() => open(both)}>Two hands</button>
            : <button className="hole" aria-label={`${SLOT_NAME[slot]}: empty. See what fits.`} onClick={() => pick(slot, key)}>{SLOT_NAME[slot]}</button>}
          {h && <small>{SLOT_NAME[slot]}</small>}
        </div>
      })}
    </div>
    {preview}
    {extra.length > 0 && <><h3>Also worn</h3><ul className="squares">{extra.map(h => <Square key={h.id} h={h} open={open} lift={lift} />)}</ul></>}
    {children}
  </div>
}
