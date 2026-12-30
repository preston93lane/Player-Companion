import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

/** What someone has closed or opened on their screens. This device remembers it. "x" is a part they closed, and "+x" one they opened that would otherwise start closed. */
const KEY = 'player-companion.minimized'
const read = (): string[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : [] } catch { return [] } }
export const isShut = (list: string[], id: string, startsShut = false) => list.includes(id) || startsShut && !list.includes('+' + id)
export const withFolds = (list: string[], ids: string[], shut: boolean) => [...list.filter(x => !ids.includes(x.replace(/^\+/, ''))), ...ids.map(x => shut ? x : '+' + x)].slice(-400)
let list = read(); const heard = new Set<() => void>(), listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f) } }
/** Closes or opens parts by name, wherever they are. */
export function setFolds(ids: string[], shut: boolean) { list = withFolds(list, ids, shut); try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* only the memory of it is lost */ } heard.forEach(f => f()) }

/** A phone, upright or sideways: too small for two views side by side. live.css and styles.css use the same sizes. */
const PHONE = '(max-width: 739px), (max-height: 539px)'
export const onPhone = () => typeof matchMedia !== 'undefined' && matchMedia(PHONE).matches
const turned = (f: () => void) => { const m = matchMedia(PHONE); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }

/** Whether a part is closed. tucked parts start closed on a phone, until someone opens them. No id means it always stays open. */
export function useFold(id?: string, tucked = false): [boolean, () => void] {
  const l = useSyncExternalStore(listen, () => list), phone = useSyncExternalStore(turned, onPhone), shut = !!id && isShut(l, id, tucked && phone)
  return [shut, () => { if (id) setFolds([id], !shut) }]
}

type Known = { id: string; tucked: boolean }
const Add = createContext<((k: Known) => () => void) | null>(null), All = createContext<Known[]>([])
/** One screen's worth of sections, which FoldAll closes or opens together. */
export function FoldScope({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<Known[]>([]), add = useCallback((k: Known) => { setAll(l => [...l, k]); return () => setAll(l => l.filter(x => x !== k)) }, [])
  return <Add value={add}><All value={all}>{children}</All></Add>
}
export function FoldAll() {
  const all = useContext(All), l = useSyncExternalStore(listen, () => list), phone = useSyncExternalStore(turned, onPhone), ids = [...new Set(all.map(k => k.id))]
  if (ids.length < 3) return null
  const shut = all.every(k => isShut(l, k.id, k.tucked && phone))
  return <div className="foldall"><button className="link" onClick={() => setFolds(ids, !shut)}>{shut ? 'Open all sections' : 'Close all sections'}</button></div>
}

type Folding = { title: string; side?: ReactNode; children: ReactNode; keep?: string; tucked?: boolean; brief?: ReactNode }
const Title = ({ title, badge, note, brief, shut, flip }: { note?: ReactNode; title: string; badge?: ReactNode; brief?: ReactNode; shut: boolean; flip: () => void }) => <button className="mini" aria-expanded={!shut} onClick={flip}>{badge}<span>{title}</span>{(shut ? brief : note) ? <small>{shut ? brief : note}</small> : null}</button>
/** Closing something long from its stuck title would leave the screen somewhere below it, so bring the title back into view. */
function useClose(shut: boolean, flip: () => void) {
  const box = useRef<HTMLElement>(null)
  return { box, tap: () => { flip(); if (!shut) requestAnimationFrame(() => { const b = box.current; if (b && b.getBoundingClientRect().top < (parseFloat(getComputedStyle(b).scrollMarginTop) || 0)) b.scrollIntoView({ block: 'start' }) }) } }
}
/** A framed block with its title in a band across the top. Every group of things on a screen goes in one.
    With keep, its title is a button that closes it, and keep is the name that is remembered by. brief is what a closed one still tells you, note is what an open one says there, and badge is a small mark before the title. */
export function Section({ title, badge, note, side, help, wide, children, className = '', keep, tucked = false, brief }: Folding & { badge?: ReactNode; note?: ReactNode; help?: string; wide?: boolean; className?: string }) {
  const [shut, flip] = useFold(keep, tucked), { box, tap } = useClose(shut, flip), add = useContext(Add)
  useEffect(() => keep ? add?.({ id: keep, tucked }) : undefined, [add, keep, tucked])
  return <section ref={box} className={['panel', wide && 'span', className, keep && 'folds', shut && 'shut'].filter(Boolean).join(' ')}><h2>{keep ? <Title {...{ title, badge, note, brief, shut }} flip={tap} /> : <>{badge}{title}</>}{side && !shut && <span className="side">{side}</span>}</h2>{!shut && <div className="panel-body">{help && <p className="help">{help}</p>}{children}</div>}</section>
}
/** A smaller part inside a section, which closes the same way. */
export function Part({ title, side, children, keep, tucked, brief, as: H = 'h3' }: Folding & { as?: 'h3' | 'h4' }) {
  const [shut, flip] = useFold(keep, tucked), { box, tap } = useClose(shut, flip)
  return <div className="folder" ref={box as React.RefObject<HTMLDivElement>}><H className="folder-top">{keep ? <Title {...{ title, brief, shut }} flip={tap} /> : title}{!shut && side}</H>{!shut && children}</div>
}
/** Buttons that take a lot of room on a phone wait behind one there. On a bigger screen they are simply shown. */
export function Tools({ label, keep, open, children }: { label: string; keep: string; open?: boolean; children: ReactNode }) {
  const [shut, flip] = useFold(keep, true)
  return <>{!open && <button className="quiet toolbox" aria-expanded={!shut} onClick={flip}>{label}</button>}<div className={'tools' + (shut && !open ? ' shut' : '')}>{children}</div></>
}
/** On a phone a list and what you picked from it sit one above the other, so picking brings it up. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  return useMemo(() => ({ ref, reveal: () => { if (onPhone()) requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })) } }), [])
}
