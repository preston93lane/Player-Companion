import { useCallback, useEffect, useState } from 'react'
import { sortOf } from './csv'
import type { DmNotes, Item, LibItem } from './types'

/** An item Session Scribe sent over. It waits here, in the DM's own browser, until the DM adds or skips it. */
export type Draft = { id: string; data: Item; dm: DmNotes }
export type Drafts = { list: Draft[]; drop: (id: string) => void; paste: (text: string) => Promise<number> }
const PACK = 'player-companion.scribe.link', KEPT = 'player-companion.scribe.drafts', MOST = 40
const kept = new Map<string, string>()   // stands in when the browser keeps nothing
const get = (k: string) => { try { return localStorage.getItem(k) ?? kept.get(k) ?? '' } catch { return kept.get(k) ?? '' } }
const put = (k: string, v: string) => { v ? kept.set(k, v) : kept.delete(k); try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { /* private browsing */ } }
export const dropDrafts = () => { if (get(PACK)) put(PACK, ''); if (get(KEPT)) put(KEPT, '') }

/** The items ride after the # in the link. Take them out of the address at once, and hold them until a DM is signed in. */
export function catchLink() {
  const m = location.hash.match(/^#scribe=([\w-]{1,20000})$/); if (!location.hash.startsWith('#scribe=')) return
  history.replaceState(null, '', location.pathname + location.search); if (m) put(PACK, m[1])
}
/** Anyone can write a link, so nothing in it is trusted: known fields only, each one text of a sane length. */
export function readDraft(x: unknown): Draft | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>, text = (k: string, most: number) => { const v = o[k]; return typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, most) || undefined : undefined }
  const name = text('name', 120), id = text('id', 60), real = text('real', 120); if (!name || !id) return null
  const data: Item = { name, ...sortOf((text('type', 60) ?? '').toLowerCase(), real ?? name) }, about = text('text', 2000); if (about) data.text = about
  return { id, data, dm: JSON.parse(JSON.stringify({ real: real !== name ? real : undefined, hidden: text('hidden', 2000), rules: text('rules', 3000), holder: text('holder', 120), source: 'Session Scribe' })) as DmNotes }
}
export async function unpack(pack: string): Promise<Draft[]> {
  const raw = Uint8Array.from(atob(pack.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), from = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []; let size = 0
  for (;;) { const { done, value } = await from.read(); if (done) break; size += value.length; if (size > 500_000) { void from.cancel(); throw new Error('too big') } parts.push(value) }
  const j = JSON.parse(await new Blob(parts).text()) as { v?: unknown; items?: unknown }
  return j?.v === 1 && Array.isArray(j.items) ? j.items.slice(0, MOST).flatMap(x => readDraft(x) ?? []) : []
}
const stored = (): Draft[] => { try { const l = JSON.parse(get(KEPT) || '[]'); return Array.isArray(l) ? l.filter(d => d?.id && d.data?.name && d.dm) : [] } catch { return [] } }
/** Whether the DM already has this item, under its real name or the players' one. */
export const have = (l: LibItem[] | undefined, d: Draft) => { const mine = [d.data.name, d.dm.real].flatMap(n => n?.toLowerCase() ?? []); return (l ?? []).some(i => [i.data.name, i.dm.real].some(n => n && mine.includes(n.toLowerCase()))) }
/** The items inside whatever was copied, or nothing. Session Scribe copies the same link it would open, which can be longer when pasted. */
export async function fromText(text: string): Promise<Draft[]> {
  const m = text.slice(0, 400_000).match(/#scribe=([\w-]+)/); return m ? unpack(m[1]).catch(() => []) : []
}
export function useDrafts(arrived: () => void): Drafts {
  const [list, setList] = useState(stored)
  const take = (fresh: Draft[]) => { if (!fresh.length) return; const l = [...stored().filter(d => !fresh.some(f => f.id === d.id)), ...fresh]; put(KEPT, JSON.stringify(l)); setList(l); arrived() }
  useEffect(() => {
    const pack = get(PACK); if (!pack) return
    let off = false
    void unpack(pack).catch(() => []).then(fresh => {
      if (off) return
      put(PACK, ''); take(fresh)
    })
    return () => { off = true }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const drop = useCallback((id: string) => { const l = stored().filter(d => d.id !== id); put(KEPT, l.length ? JSON.stringify(l) : ''); setList(l) }, [])
  return { list, drop, paste: async text => { const fresh = await fromText(text); take(fresh); return fresh.length } }
}
