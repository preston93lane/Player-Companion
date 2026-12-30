import { useEffect, useState } from 'react'
/** Several tabs on one screen, for iPads and computers. This device remembers what the player chose. */
export type View = 'play' | 'bag' | 'sheet' | 'acts'   // acts has no tab of its own unless the player puts it on screen
export type Layout = { n: 1 | 2 | 3; order: View[] }   // order runs left to right, and the first n of it show
export const VIEWS: View[] = ['play', 'bag', 'sheet', 'acts'], VIEW_NAME: Record<View, string> = { play: 'Play', bag: 'Bag', sheet: 'Character', acts: 'Actions' }
const KEY = 'player-companion.views', PLAIN: Layout = { n: 1, order: VIEWS }
/** Each view needs about the width of a phone, and the height keeps phones held sideways out of it. */
export const FITS = { 2: '(min-width: 740px) and (min-height: 540px)', 3: '(min-width: 1100px) and (min-height: 540px)' }

/** A choice saved before a view was added keeps its places, and the new view goes last. */
export function readLayout(t: string | null): Layout {
  try { const x = JSON.parse(t ?? ''); return [1, 2, 3].includes(x.n) && Array.isArray(x.order) && new Set(x.order).size === x.order.length && x.order.length >= 3 && x.order.every((v: View) => VIEWS.includes(v)) ? { n: x.n, order: [...x.order, ...VIEWS.filter(v => !x.order.includes(v))] } : PLAIN } catch { return PLAIN }
}
/** Puts a view in a place. Whatever was there takes the place it came from. */
export const place = (order: View[], at: number, v: View) => order.map((x, i) => i === at ? v : x === v ? order[at] : x)
/** What is on screen, left to right. A tab that has no place of its own takes the one beside Play until another tab is tapped. */
export function showing({ n, order }: Layout, fits: number, tab: View): View[] {
  const k = Math.min(n, fits)
  if (k < 2) return [tab === 'acts' ? 'play' : tab]
  const on = order.slice(0, k)
  return on.includes(tab) ? on : on.map((v, i) => i === (on[k - 1] === 'play' ? k - 2 : k - 1) ? tab : v)
}
const room = () => matchMedia(FITS[3]).matches ? 3 : matchMedia(FITS[2]).matches ? 2 : 1
export function useViews(tab: View) {
  const [layout, setLayout] = useState(() => { try { return readLayout(localStorage.getItem(KEY)) } catch { return PLAIN } }), [fits, setFits] = useState(room)
  useEffect(() => { const l = [matchMedia(FITS[2]), matchMedia(FITS[3])], f = () => setFits(room()); l.forEach(m => m.addEventListener('change', f)); return () => l.forEach(m => m.removeEventListener('change', f)) }, [])
  return { layout, fits, on: showing(layout, fits, tab), choose: (l: Layout) => { setLayout(l); try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* it lasts until the page closes */ } } }
}
