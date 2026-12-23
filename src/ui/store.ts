import type { Character } from '../rules/character'
import { blank } from '../rules/character'
const KEY = 'player-companion.v1'
export type Saved = { chars: Character[]; view: View }
export type View = { at: 'home' } | { at: 'build'; draft: Character; step: string; from: 'new' | 'copy' } | { at: 'sheet'; id: string; tab: string } | { at: 'level'; id: string; draft: Character; step: string; seen: string[] }
export function load(): Saved {
  try { const s = JSON.parse(localStorage.getItem(KEY)!) as Saved; if (Array.isArray(s?.chars)) return { chars: s.chars.map(c => ({ ...blank(), ...c })), view: s.view ?? { at: 'home' } } } catch { /* nothing saved yet, or storage is off */ }
  return { chars: [], view: { at: 'home' } }
}
/** Returns false when the browser won't keep anything, so the app can say so. */
export function store(s: Saved): boolean { try { localStorage.setItem(KEY, JSON.stringify(s)); return true } catch { return false } }
export function readBackup(text: string): Character[] {
  const j = JSON.parse(text), l = (Array.isArray(j) ? j : j.chars ?? [j]) as Character[]
  if (!l.length || l.some(c => typeof c?.classId !== 'string' || typeof c?.level !== 'number' || !c.picks || !c.base)) throw new Error('bad')
  return l.map(c => ({ ...blank(), ...c }))
}
