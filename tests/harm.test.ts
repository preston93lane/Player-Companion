import { expect, test } from 'vitest'
import { localDb } from '../dev/localdb'
import { guardOf, ignores, scaled, shrugs, soften, total, wards, TYPES, type Part } from '../src/live/harm'
import { arrayFor } from './helpers'
import list from '../src/live/data/monsters.json'
import type { Held } from '../src/live/types'
import type { Character } from '../src/rules/character'

const one = (n: number, t: string, x: object = {}): Part[] => [{ n, t, ...x }]
test('the built-in monsters carry their weaknesses and their hides', () => {
  const g = (n: string) => guardOf((list as { name: string; res?: string; imm?: string; vuln?: string }[]).find(m => m.name === n)!)
  expect(g('Skeleton')).toEqual({ poison: 'i', bludgeoning: 'v' })
  expect(g('Treant')).toEqual({ bludgeoning: 'r', piercing: 'r', fire: 'v' })
  expect(g("Will-o'-Wisp")).toMatchObject({ slashing: 'r', lightning: 'i' })
  expect(g('Rakshasa')).toEqual({})
})
test('stat blocks, old and new, are read into what each kind of damage does', () => {
  expect(guardOf({ res: 'cold, fire', imm: 'poison, poisoned', vuln: 'thunder' })).toEqual({ cold: 'r', fire: 'r', poison: 'i', thunder: 'v' })
  expect(guardOf({ imm: 'poisoned, exhaustion' })).toEqual({})
  expect(guardOf({ res: 'Cold; Bludgeoning, Piercing, and Slashing from Nonmagical Attacks' })).toEqual({ cold: 'r', bludgeoning: 'R', piercing: 'R', slashing: 'R' })
  expect(guardOf({ res: 'cold, bludgeoning from nonmagical attacks not made with silvered weapons' })).toEqual({ cold: 'r', bludgeoning: 'R' })
  expect(guardOf({ vuln: 'piercing from magic weapons wielded by good creatures' })).toEqual({})
  expect(Object.keys(guardOf({ res: 'all damage except force' }))).toHaveLength(TYPES.length - 1)
  expect(shrugs({ imm: 'poison, poisoned, prone' }, 'prone')).toBe(true); expect(shrugs({ imm: 'poison' }, 'poisoned')).toBe(false)
})
test('half on a save comes first, then Resistance, then Vulnerability, each kind on its own', () => {
  const g = { fire: 'r', cold: 'v', poison: 'i', slashing: 'R' }
  expect(soften(one(25, 'fire'), g).n).toBe(12); expect(soften(one(25, 'fire'), g, { half: true }).n).toBe(6); expect(soften(one(9, 'cold'), g).n).toBe(18); expect(soften(one(30, 'poison'), g).n).toBe(0)
  expect(soften(one(10, 'slashing'), g).n).toBe(5); expect(soften(one(10, 'slashing', { m: true }), g).n).toBe(10); expect(soften(one(10, 'fire', { p: true }), g).n).toBe(10); expect(soften(one(10, 'poison', { p: true }), g).n).toBe(0)
  expect(soften([...one(8, 'slashing', { m: true }), ...one(7, 'fire')], g).n).toBe(11); expect(soften(one(10, 'acid'), g, { conditions: ['petrified'] }).n).toBe(5)
  expect(soften([...one(7, 'acid'), ...one(7, 'force')], {}, { half: true }).n).toBe(7)
  expect(scaled([...one(12, 'fire'), ...one(6, 'cold')], 9).map(x => x.n)).toEqual([6, 3]); expect(total(scaled([...one(1, 'fire'), ...one(1, 'cold'), ...one(1, 'acid')], 100))).toBe(100)
})
const hero = (x: Partial<Character>) => ({ v: 1, id: 'x', name: 'X', classId: 'fighter', level: 1, base: arrayFor('fighter'), background: 'soldier', species: 'human', picks: {}, notes: {}, own: {}, gear: { equipped: [] }, ...x }) as unknown as Character
test('a character’s own resistances come from species, class and worn magic, never from things that must be switched on', () => {
  expect(wards(hero({ species: 'dwarf' }), {}, [])).toEqual({ poison: 'r' }); expect(wards(hero({}), {}, [])).toEqual({})
  expect(wards(hero({ classId: 'barbarian', level: 5 }), {}, [])).toEqual({})
  const ring = (attuned: boolean, text: string, name = 'Ring') => [{ id: 'i', player: 'p', data: { name, kind: 'ring', att: true, text }, qty: 1, worn: true, attuned, note: '' }] as Held[]
  expect(wards(null, {}, ring(true, 'You have Resistance to Cold damage while wearing this ring.'))).toEqual({ cold: 'r' }); expect(wards(null, {}, ring(false, 'You have Resistance to Cold damage while wearing this ring.'))).toEqual({})
  expect(wards(null, {}, ring(true, '', 'Ring of Fire Resistance'))).toEqual({ fire: 'r' })
  expect(wards(null, { extra: { traits: [{ name: 'Dwarven Resilience', note: 'You have resistance to poison damage.' }, { name: 'Fire Resistance', note: '' }] } }, [])).toEqual({ poison: 'r', fire: 'r' })
  expect(ignores(hero({ picks: { 'asi:4': ['elemental-adept'], 'asi:4:type': ['cold'] } }), true)).toEqual(['cold'])
})
test('the database does the same sums, keeps them from players, and carries the kinds of damage through a group save', async () => {
  const L = await localDb(), dm = (act: string, a: object = {}) => L.call('dnd_act', { code: L.dm, act, a })
  for (let i = 0; i < 300; i++) {
    const any = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)], g = Object.fromEntries(['fire', 'cold', 'slashing'].map(t => [t, any(['', 'r', 'i', 'v', 'R', 'I', 'rv'])])), conditions = any([[], ['petrified']])
    const parts = Array.from({ length: 1 + i % 3 }, () => ({ n: Math.floor(Math.random() * 40), t: any(['fire', 'cold', 'slashing', '', 'acid']), ...(any([true, false]) ? { m: true } : {}), ...(any([true, false]) ? { p: true } : {}) }))
    const r = (await L.db.query<{ r: any }>('select dnd.guarded($1::jsonb, $2::jsonb, $3::jsonb, $4) r', [JSON.stringify(g), JSON.stringify(conditions), JSON.stringify(parts), total(parts)])).rows[0].r
    expect(r.n, JSON.stringify({ g, conditions, parts })).toBe(soften(parts, g, { conditions }).n)
  }
  let s = await dm('player', { name: 'Ash', max_hp: 30 }); const p = s.players[0], hit = (a: object) => L.call('dnd_hit', { code: p.code, a })
  s = await dm('foes', { list: [{ name: 'Bones', max_hp: 50 }] }); await dm('gather'); const id = s.foes[0].id, hp = async () => (await L.call('dnd_state', { code: L.dm })).foes.find((f: any) => f.id === id).hp
  await hit({ hits: [{ id, by: 10, parts: one(10, 'poison') }], what: 'Poison Spray' }); expect(await hp()).toBe(40)   // nobody has read its stat block yet
  await dm('guard', { list: [{ id, guard: { poison: 'i', bludgeoning: 'v', cold: 'r' } }] }); await expect(L.call('dnd_act', { code: p.code, act: 'guard', a: { list: [] } })).rejects.toThrow(/Only the DM/)
  await hit({ hits: [{ id, by: 10, parts: one(10, 'poison') }], what: 'Poison Spray' }); expect(await hp()).toBe(40)
  const log = (await L.call('dnd_state', { code: L.dm })).log[0]; expect(log.text).toBe('Ash hit Bones for 0 with Poison Spray (10 rolled: immune to poison) (HP 40 → 40).')
  await dm('fix', { log: log.id, to: id, by: 3 }); expect(await hp()).toBe(37)
  await hit({ hits: [{ id, by: 9, parts: [...one(4, 'bludgeoning'), ...one(5, 'cold')] }] }); expect(await hp()).toBe(27)
  await hit({ hits: [{ id, by: 9, parts: one(1, 'cold') }] }); expect(await hp()).toBe(18)   // parts that don't add up are left out of it
  await hit({ hits: [{ id, by: 1, parts: 'junk' }] }); await hit({ hits: [{ id, by: 1 }] }); expect(await hp()).toBe(16)
  expect(JSON.stringify(await L.call('dnd_state', { code: p.code }))).not.toMatch(/guard|immune/)
  await L.call('dnd_act', { code: p.code, act: 'roll', a: { text: 'casts.', ask: { ab: 'dex', dc: 13, by: 10, parts: one(10, 'FIRE', { m: true }), half: true, what: 'Flame', to: [id, p.id] } } })
  s = await L.call('dnd_state', { code: L.dm }); expect(s.log[0].data.ask.parts).toEqual(one(10, 'fire', { m: true }))
  s = await dm('save', { log: s.log[0].id, ab: 'dex', dc: 13, by: 10, half: true, what: 'Flame', parts: s.log[0].data.ask.parts, players: [p.id], foes: [] }); expect(JSON.parse(s.players[0].used.saves)[0].parts).toEqual(one(10, 'fire', { m: true }))
  // a magic weapon's own extra damage
  s = await dm('saveitem', { data: { name: 'Frost Club', kind: 'weapon', base: 'club' }, dm: { fx: { hit: [{ dice: '6', type: 'cold' }] } } }); s = await dm('add', { player: p.id, item: s.library[0].id })
  await L.call('dnd_act', { code: p.code, act: 'strike', a: { inv: s.inv[0].id, total: 15, nat: 12, targets: [id] } }); expect(await hp()).toBe(13)
})
