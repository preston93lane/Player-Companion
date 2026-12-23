import { fromOld } from './monsters'
import type { Act } from './types'
type Old = Record<string, any>
/** Reads a backup file from the DM Screen encounter tracker. Nothing here is replaced: players and creatures that already exist by name are skipped. */
export async function importBackup(text: string, act: Act, have: { players: string[]; monsters: string[]; fights: string[] }): Promise<string> {
  const b = JSON.parse(text) as Old
  if (b?.app !== 'dmscreen-backup') throw new Error('That is not a backup from your DM Screen. Use Export backup on its Parties tab.')
  const lower = (l: string[]) => new Set(l.map(x => x.toLowerCase())), people = lower(have.players), beasts = lower(have.monsters), fights = lower(have.fights); let p = 0, m = 0, f = 0
  const fromBoard: Old[] = ((b.board?.board ?? []) as Old[]).filter(x => x.type === 'player')
  for (const x of [...Object.values((b.parties ?? {}) as Record<string, Old[]>).flat(), ...fromBoard]) {
    if (!x?.name || people.has(String(x.name).toLowerCase())) continue; people.add(String(x.name).toLowerCase())
    const own = [...Object.entries((x.slots ?? {}) as Record<string, Old>).filter(([, s]) => s.max > 0).map(([l, s]) => ({ n: `Level ${l} spell slots`, max: s.max, u: 0, rest: 'long' })), ...((x.res ?? []) as Old[]).map(r => ({ n: r.name, max: r.max, u: 0, rest: r.rest === 'long' ? 'long' : 'short' }))]
    if (!await act('player', { name: x.name, ac: +x.ac || 10, max_hp: +x.maxHp || 10, init_bonus: +x.initBonus || 0, pp: +x.pp || 10, own })) throw new Error('The connection dropped partway. Import the same file again to finish: anything already in is skipped.')
    p++
  }
  for (const x of (b.hb ?? []) as Old[]) if (x?.name && !beasts.has(String(x.name).toLowerCase())) { beasts.add(String(x.name).toLowerCase()); const mon = { ...fromOld(x), src: 'Homebrew' }; if (await act('saveitem', { data: { name: mon.name, kind: 'monster' }, dm: { mon } })) m++ }
  for (const [name, l] of Object.entries((b.enc ?? {}) as Record<string, Old[]>)) if (!fights.has(name.toLowerCase())) { const foes = l.filter(x => x.type !== 'player').map(x => ({ kind: x.type === 'lair' ? 'lair' : 'monster', name: String(x.name).replace(/ \d+$/, ''), ac: +x.ac || 10, max_hp: +x.maxHp || 1, init_bonus: +x.initBonus || 0, notes: x.notes ?? '', ...(x.type === 'lair' ? { init: 20 } : {}) })); if (foes.length && await act('savefight', { name, foes })) f++ }
  const n = (c: number, one: string, many: string) => c ? `${c} ${c === 1 ? one : many}` : ''
  return [n(p, 'player', 'players'), n(m, 'homebrew creature', 'homebrew creatures'), n(f, 'saved encounter', 'saved encounters')].filter(Boolean).join(', ') || 'Nothing new'
}
