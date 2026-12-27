import { readLines } from './moves'
import type { Line, LibItem, Monster } from './types'
/** The DM's own big list, from the DM Screen's public repository. Fetched only when asked for, and never bundled here. */
// The first copy sits on the same site as this app, so where the app opens, it does too. GitHub's raw files turn people away when they are busy.
const BIG = ['https://preston93lane.github.io/dnd-tracker/all-monsters.json', 'https://raw.githubusercontent.com/preston93lane/dnd-tracker/main/all-monsters.json']
type Old = Record<string, any>
const num = (v: any): number => { if (typeof v === 'number') return v; const s = String(v ?? ''); if (/^\d+\/\d+$/.test(s)) { const [a, b] = s.split('/'); return +a / +b } return parseFloat(s) || 0 }
const list = (v: any): Line[] | undefined => Array.isArray(v) && v.length ? v.map(a => typeof a === 'object' ? [String(a.name ?? ''), String(a.desc ?? '')] as Line : ['', String(a)] as Line) : typeof v === 'string' && v.trim() ? [['', v]] : undefined
const words = (v: any): string => !v ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map(x => typeof x === 'object' ? x.name ?? '' : x).join(', ') : Object.entries(v).map(([k, x]) => `${k} ${x}`).join(', ')
const FROM: [RegExp, string][] = [[/homebrew/, 'Homebrew'], [/blackflag/, 'Black Flag'], [/menagerie/, 'Level Up'], [/tob|^cc$/, 'Kobold Press'], [/2024|5\.5/, '5.5e'], [/./, '5e']]
/** Monsters in the big list that name no book: the DM put them in by hand. */
export const ADDED = 'Added by you'
/** Some older monsters tell their lair actions in the middle of their story, as a list under a heading. */
const lairOf = (t: string): Line[] | undefined => { const own = t.split(/#+ [^\n]*lair actions?[^\n]*\n/i)[1]?.split(/\n\s*#/)[0], l = [...(own ?? '').matchAll(/(?:^|\n)\s*[*•-]\s+([^\n]+)/g)].map(m => readLines(m[1])[0]).filter(Boolean); return l.length ? l : undefined }
export function fromOld(m: Old): Monster {
  const AB = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'], ab = AB.map(a => Number(m.scores?.[a.slice(0, 3)] ?? m[a] ?? 10)), ac = m.armor_class ?? m.ac
  return { id: String(m.slug || m.name), name: String(m.name), size: m.size, type: [m.type, m.subtype && `(${m.subtype})`].filter(Boolean).join(' '), align: m.alignment, ac: parseInt(Array.isArray(ac) ? ac[0]?.value ?? ac[0] : ac) || 10, hp: parseInt(m.hit_points ?? m.hp?.average ?? m.hp) || 1, hd: m.hit_dice, speed: words(m.speed),
    cr: (m.challenge_rating ?? m.cr ?? '') === '' ? undefined : num(m.challenge_rating ?? m.cr), init: Math.floor((ab[1] - 10) / 2), ab, save: Object.fromEntries(AB.filter(a => m[a + '_save'] != null && m[a + '_save'] !== '').map(a => [a.slice(0, 3), +m[a + '_save']])), skill: m.skills && typeof m.skills === 'object' && !Array.isArray(m.skills) ? m.skills : undefined,
    vuln: words(m.damage_vulnerabilities), res: words(m.damage_resistances), imm: [words(m.damage_immunities), words(m.condition_immunities)].filter(Boolean).join(', '), sense: words(m.senses), lang: words(m.languages),
    traits: list(m.special_abilities ?? m.traits), actions: list(m.actions), bonus: list(m.bonus_actions), reactions: list(m.reactions), legendary: list(m.legendary_actions), lair: lairOf(String(m.desc ?? '')), src: m.document__slug ? FROM.find(([r]) => r.test(String(m.document__slug).toLowerCase()))?.[1] ?? '5e' : ADDED }
}
/** Kept on this computer after the first visit, because the file is 11 MB. A copy older than a week is replaced for next time. */
const store = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('player-companion', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const KEEP = 'monsters-3', OLD = ['monsters-2', 'monsters']   // a new name whenever fromOld learns to read more. An older copy still beats none
type Kept = { at: number; list: Monster[] }
const kept = async (key = KEEP) => { const d = await store(); return new Promise<Kept | undefined>((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }) }
const keep = async (list: Monster[]) => { const d = await store(); const kv = d.transaction('kv', 'readwrite').objectStore('kv'); OLD.forEach(k => kv.delete(k)); kv.put({ at: Date.now(), list } satisfies Kept, KEEP) }
const read = async (from: string) => { const r = await fetch(from); if (!r.ok) throw new Error(String(r.status)); const j: any = await r.json(), list = (Array.isArray(j) ? j : j.results ?? j.monsters ?? []).filter((m: Old) => m?.name).map(fromOld) as Monster[]; if (!list.length) throw new Error('empty'); return list }
const download = async () => { const list = await read(BIG[0]).catch(() => read(BIG[1])); void keep(list).catch(() => undefined); return list }
let big: Promise<Monster[]> | undefined
export const bigList = () => big ??= kept().catch(() => undefined).then(k => { if (!k?.list.length) return download().catch(async e => { for (const o of OLD) { const was = await kept(o).catch(() => undefined); if (was?.list.length) return was.list } throw e }); if (Date.now() - k.at > 6048e5) void download().catch(() => undefined); return k.list }).catch(e => { big = undefined; throw e })
export const homebrew = (l: LibItem[]) => l.filter(i => i.dm.mon).map(i => ({ ...i.dm.mon!, id: 'own:' + i.id, src: 'Homebrew' }))
export const crText = (n?: number) => n === undefined ? '?' : n === .125 ? '1/8' : n === .25 ? '1/4' : n === .5 ? '1/2' : String(n)
export function rollHp(hd = '', fallback = 1, seen: { of: number; v: number }[] = []) { const m = hd.replace(/\s/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/); if (!m) return fallback; let t = +(m[3] ?? 0); for (let i = 0; i < +m[1]; i++) { const v = 1 + Math.floor(Math.random() * +m[2]); t += v; seen.push({ of: +m[2], v }) } return Math.max(1, t) }
