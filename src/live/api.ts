import { RealtimeClient } from '@supabase/realtime-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Act, LibItem, State } from './types'

// The publishable key is meant to be public. It opens nothing by itself: every call also needs a campaign code.
const LIVE = import.meta.env.VITE_LOCAL ? { url: '', key: 'local' } : { url: 'https://jspnmcweqzzeliqiznxb.supabase.co', key: 'sb_publishable_cae3KiTtABkKza2cuLvF8A_6piOwHTT' }
export class Refused extends Error { constructor(m: string, public code = false) { super(m) } }
async function call(fn: string, body: object): Promise<State> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000)
  try {
    const r = await fetch(`${LIVE.url}/rest/v1/rpc/${fn}`, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', apikey: LIVE.key }, body: JSON.stringify(body) })
    const j = await r.json().catch(() => null)
    if (r.ok && j) return j
    if (j?.code === 'P0001') throw new Refused(j.message, j.hint === 'code')
    throw new Error(j?.message ?? `The table answered ${r.status}.`)
  } finally { clearTimeout(t) }
}
export const peek = (code: string) => call('dnd_state', { code, lib: -1 })

const KEY = 'player-companion.table'
export const savedCode = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
export const saveCode = (c: string) => { try { c ? localStorage.setItem(KEY, c) : localStorage.removeItem(KEY) } catch { /* private browsing */ } }

export type Note = { text: string; bad?: boolean; undo?: () => void } | null
/** Keeps one device in step with the table: listens for "something changed", and checks in regularly in case it missed one. */
export function useTable(first: string) {
  const [code, setCode] = useState(first)
  const [state, setState] = useState<State | null>(null), [note, say] = useState<Note>(null), [away, setAway] = useState(false), [gone, setGone] = useState('')
  const lib = useRef<{ rev: number; list: LibItem[] }>({ rev: -1, list: [] }), seen = useRef(0), listening = useRef(false), last = useRef(0)
  const take = useCallback((s: State) => {
    last.current = Date.now(); setAway(false)
    if (s.rev < seen.current) return                       // an older answer that arrived late
    seen.current = s.rev
    if (s.library) lib.current = { rev: s.libRev, list: s.library }
    if (s.newCode) { saveCode(s.newCode); setCode(s.newCode) }   // the DM replaced their code: this computer carries on with the new one
    setState({ ...s, library: lib.current.list })
  }, [])
  const pull = useCallback(async () => {
    try { take(await call('dnd_state', { code, lib: lib.current.rev })) } catch (e) { if (e instanceof Refused && e.code) setGone(e.message); else setAway(true) }
  }, [code, take])
  const act: Act = useCallback(async (name, a = {}, undo) => {
    try {
      // Boosts between characters, and hits on their targets, have doors of their own.
      take(await (name === 'buff' || name === 'hit' ? call('dnd_' + name, { code, a, lib: lib.current.rev }) : call('dnd_act', { code, act: name, a, lib: lib.current.rev })))
      if (undo) say({ text: undo.text, undo: () => { say(null); void act(undo.act, undo.a) } })
      return true
    } catch (e) {
      say({ bad: true, text: e instanceof Refused ? e.message : 'That did not save. Check your connection, then try again.' })
      if (!(e instanceof Refused)) setAway(true)
      return false
    }
  }, [code, take])
  useEffect(() => { void pull() }, [pull])
  useEffect(() => {
    const beat = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last.current > (listening.current ? 40000 : 2500)) void pull() }, 1000)
    const wake = () => { if (document.visibilityState === 'visible') void pull() }
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('focus', wake)
    return () => { clearInterval(beat); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); removeEventListener('focus', wake) }
  }, [pull])
  const topic = state?.topic
  useEffect(() => {
    if (!topic || !LIVE.url) return
    const rt = new RealtimeClient(LIVE.url.replace('https', 'wss') + '/realtime/v1', { params: { apikey: LIVE.key } })
    rt.channel('dnd-' + topic).on('broadcast', { event: 'rev' }, (m: { payload?: { rev?: number } }) => { if ((m.payload?.rev ?? Infinity) > seen.current) void pull() })
      .subscribe(s => { const on = s === 'SUBSCRIBED'; if (on && !listening.current) void pull(); listening.current = on })
    return () => { listening.current = false; void rt.disconnect() }
  }, [topic, pull])
  useEffect(() => { if (!note) return; const t = setTimeout(() => say(null), note.undo || note.bad ? 8000 : 5000); return () => clearTimeout(t) }, [note])
  return { state, act, note, say, away, gone }
}
