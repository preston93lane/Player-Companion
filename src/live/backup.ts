import { readScene } from './loot'
import { fromOld } from './monsters'
import type { Act, Counter, Extra, Player, State } from './types'
type Old = Record<string, any>
const COND: Record<string, string> = { conc: 'concentrating', prone: 'prone', poison: 'poisoned', restrain: 'restrained', stun: 'stunned', blind: 'blinded', charm: 'charmed', fear: 'frightened', para: 'paralyzed', invis: 'invisible' }
const num = (v: any) => v === '' || v == null || !Number.isFinite(+v) ? undefined : Math.round(+v), key = (s: unknown) => String(s ?? '').trim().toLowerCase()
export const slotName = (lv: number | string) => `Level ${lv} spell slots`
/** Slots and limited uses become the trackers a player also sees on their phone. */
const trackers = (x: Old): Counter[] => [
  ...Object.entries((x.slots ?? {}) as Record<string, Old>).filter(([, s]) => +s?.max > 0).map(([l, s]): Counter => ({ n: slotName(l), max: +s.max, u: Math.min(+s.max, +s.used || 0), rest: 'long' })),
  ...((x.res ?? []) as Old[]).filter(r => r?.name).map((r): Counter => ({ n: String(r.name), max: Math.max(1, +r.max || 1), u: Math.min(+r.max || 1, +r.used || 0), rest: r.rest === 'long' ? 'long' : 'short', ...(r.free ? { free: true, sk: String(r.sk ?? ''), src: String(r.src ?? '') } : {}) }))]
const extraOf = (x: Old, party?: string): Extra => ({ ...(party ? { party } : {}), ...(x.sc ? { sc: x.sc } : {}), pi: num(x.pi), pv: num(x.pv), sdc: num(x.sdc), spells: (x.spells ?? []).map(String), mans: (x.mans ?? []).map((m: Old) => ({ name: String(m.name), desc: String(m.desc ?? '') })), traits: (x.traits ?? []).map((t: Old) => ({ name: String(t.name), note: String(t.note ?? '') })) })
/** A creature or player on an old board, as a saved encounter keeps it. */
const foeOf = (x: Old): object => { const roll = num(x.initRoll), init = num(x.initTotal)
  return { kind: ['player', 'lair'].includes(x.type) ? x.type : 'monster', name: String(x.name), ac: num(x.ac) ?? 10, max_hp: num(x.maxHp) ?? 1, hp: num(x.hp) ?? num(x.maxHp) ?? 1, init_bonus: num(x.initBonus) ?? 0, roll: roll ?? null, init: roll === undefined && !init ? null : init ?? null, notes: String(x.notes ?? ''), conditions: Object.entries(x.st ?? {}).filter(([k, on]) => on && COND[k]).map(([k]) => COND[k]), ...(x.ref ? { ref: String(x.ref) } : {}) } }

/** What was copied: a backup, or the homebrew alone, which the DM Screen leaves out of its backups. "Copy entries" gives it with no brackets around the list. */
function readCopy(text: string): Old {
  let j: any
  try { j = JSON.parse(text) } catch (e) { try { j = JSON.parse(`[${text.trim().replace(/,$/, '')}]`) } catch { throw e } }
  const own = (Array.isArray(j) ? j : [j]).filter(m => m?.name && m.document__slug === 'homebrew')
  if (own.length) return { app: 'dmscreen', hb: own }
  if (!/^dmscreen/.test(j?.app ?? '')) throw new Error('That is not from your DM Screen. Use Copy backup on its Parties tab, or Copy entries on its Homebrew tab.')
  return j
}
/** Reads a backup from the DM Screen, either version of it. Running it twice adds nothing twice: people already here only gain what they were missing. */
export async function importBackup(text: string, act: Act, s: Pick<State, 'players' | 'library' | 'saved' | 'loot'>): Promise<string> {
  const b = readCopy(text)
  const run = async (name: string, a: object) => { if (!await act(name, a)) throw new Error('The connection dropped partway. Import the same backup again to finish: anything already in is skipped.') }
  const have = new Map<string, Player | null>(s.players.map(p => [key(p.name), p])), beasts = new Set((s.library ?? []).filter(i => i.dm.mon).map(i => key(i.data.name))), fights = new Set((s.saved ?? []).map(f => key(f.name))), scenes = new Set(Object.keys(s.loot ?? {}).map(key)), n = { p: 0, filled: 0, m: 0, f: 0, l: 0 }
  const enc = (b.enc ?? b.encounters ?? {}) as Record<string, Old[]>, board = ((b.board?.board ?? []) as Old[]), boards = [board, ...Object.values(enc)]
  // The party list is the newest copy of each player, so it goes first. Players found only on a board still come along.
  const people: [Old, string?][] = [...Object.entries((b.parties ?? {}) as Record<string, Old[]>).flatMap(([party, l]) => l.map((x): [Old, string] => [x, party])), ...boards.flat().filter(x => x?.type === 'player').map((x): [Old] => [x])]
  for (const [x, party] of people) {
    const k = key(x?.name); if (!k) continue; const old = have.get(k); if (old === null) continue; have.set(k, null)
    if (!old) { await run('player', { name: x.name, ac: num(x.ac) ?? 10, max_hp: num(x.maxHp) ?? 10, init_bonus: num(x.initBonus) ?? 0, pp: num(x.pp) ?? 10, own: trackers(x), extra: extraOf(x, party) }); n.p++; continue }
    const gap = Object.fromEntries(Object.entries(extraOf(x, party)).filter(([f, v]) => { const now = old.extra?.[f as keyof Extra]; return v !== undefined && !(Array.isArray(v) && !v.length) && (now === undefined || Array.isArray(now) && !now.length) })), own = trackers(x), more = !old.sheet && !old.used?.own?.length && own.length > 0
    if (Object.keys(gap).length) await run('extra', { player: old.id, set: gap }); if (more) await run('used', { player: old.id, set: { own } }); if (more || Object.keys(gap).length) n.filled++
  }
  for (const x of (b.hb ?? []) as Old[]) if (x?.name && !beasts.has(key(x.name))) { beasts.add(key(x.name)); const mon = { ...fromOld(x), src: 'Homebrew' }; await run('saveitem', { data: { name: mon.name, kind: 'monster' }, dm: { mon } }); n.m++ }
  for (const [name, l] of [...Object.entries(enc), ...(board.length ? [['DM Screen board', board] as [string, Old[]]] : [])]) if (l?.length && !fights.has(key(name))) { await run('savefight', { name, foes: l.filter(x => x?.name).map(foeOf) }); n.f++ }
  for (const [name, t] of Object.entries((b.lootTables ?? b.lootsets ?? b.loot ?? {}) as Record<string, Old>)) if (!scenes.has(key(name))) { const table = readScene(name, t); if (table.items.length) { await run('loot', { name: table.name, table }); n.l++ } }
  const say = (c: number, one: string, many = one + 's') => c ? `${c} ${c === 1 ? one : many}` : ''
  return [say(n.p, 'player'), say(n.filled, 'player filled in', 'players filled in'), say(n.m, 'homebrew creature'), say(n.f, 'saved encounter'), say(n.l, 'loot table')].filter(Boolean).join(', ') || 'Nothing new'
}
