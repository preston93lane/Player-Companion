import { beforeEach, expect, test } from 'vitest'
import { localDb } from '../dev/localdb'
let L: Awaited<ReturnType<typeof localDb>>, a: any, b: any
const dm = (act: string, x: object = {}) => L.call('dnd_act', { code: L.dm, act, a: x }), see = (p?: any) => L.call('dnd_state', { code: p?.code ?? L.dm })
const vault = (x: object = {}, code = L.dm) => L.call('dnd_backup', { code, a: x }), sql = async (q: string) => (await L.db.query<any>(q)).rows
const who = (s: any, p: any) => s.players.find((x: any) => x.id === p.id)
/** The campaign as the DM sees it, without what moves by itself. */
const all = async () => { const { rev: _r, libRev: _l, now: _n, log: _g, ...s } = await see(); return s }
beforeEach(async () => {
  L = await localDb()
  a = (await dm('player', { name: 'Ash', max_hp: 30, cp: 10000 })).players[0]; b = (await dm('player', { name: 'Birch', max_hp: 20, cp: 500 })).players[1]
  const item = (await dm('saveitem', { data: { name: 'Odd Ring', kind: 'ring' }, dm: { hidden: 'SECRET' } })).library[0].id
  await dm('add', { player: a.id, item }); await dm('add', { player: b.id, data: { name: 'Rope' }, qty: 3 }); await dm('add', { data: { name: 'Shared gem' } })
  const shop = (await dm('shop', { name: 'Forge' })).shops[0].id; await dm('stock', { shop, items: [{ item, price: 900, qty: 2, hidden: true }, { data: { name: 'Torch' }, price: 1 }] })
  await dm('savefight', { name: 'Ambush', foes: [{ kind: 'monster', name: 'Rat' }] }); await dm('pack', { id: 'k', name: 'Hoard', cp: 5, items: [] }); await dm('loot', { name: 'Cave', table: { name: 'Cave', items: [] } })
})
test('a whole campaign comes back exactly, in the middle of a fight, and the restore can be undone', async () => {
  await dm('foes', { list: [{ name: 'Rat', max_hp: 9 }, { name: 'Bat', hidden: true }] }); await dm('gather'); await dm('sort'); await dm('next'); await dm('hp', { player: a.id, by: -7 })
  await dm('conditions', { player: a.id, list: ['concentrating'] }); await L.call('dnd_buff', { code: L.dm, a: { player: a.id, to: b.id, kind: 'help' } })
  const s0 = await see(); await dm('area', { id: 'x', shape: 'cone', feet: 15, who: [a.id] })
  const was = await all(), id = (await vault({ do: 'save' })).backups[0].id
  const c = (await dm('player', { name: 'Late' })).players[2]
  await dm('hp', { foe: s0.foes.find((f: any) => f.name === 'Rat').id, by: -4 }); await dm('delplayer', { player: b.id }); await dm('delshop', { id: s0.shops[0].id }); await dm('delitem', { id: s0.library[0].id }); await dm('delpack', { id: 'k' }); await dm('end', { clear: true }); await dm('rename', { name: 'Other' })
  const later = await all(), rev = (await see()).rev, r = await vault({ do: 'restore', id })
  expect(await all()).toEqual(was); expect(r.state.rev).toBeGreaterThan(rev); expect(who(await see(), c)).toBeUndefined()
  expect((await see()).log.some((l: any) => l.data?.hit?.name === 'Rat')).toBe(false)
  expect(r.backups[0]).toMatchObject({ id: r.safe, why: 'restore' })
  await vault({ do: 'restore', id: r.safe }); expect(await all()).toEqual(later)
})
test('one player comes back alone, with the code they use now', async () => {
  const id = (await vault({ do: 'save' })).backups[0].id, ring = (await see()).library[0]
  await dm('money', { player: a.id, by: -9000 }); await dm('money', { player: b.id, by: 100 }); await dm('drop', { inv: (await see()).inv.find((i: any) => i.player === a.id).id })
  await dm('saveitem', { id: ring.id, data: { ...ring.data, revealed: 'It hums.' } }); const code = who(await dm('newcode', { player: a.id }), a).code
  await vault({ do: 'restore', id, player: a.id }); const s = await see()
  expect(who(s, a)).toMatchObject({ cp: 10000, code }); expect(who(s, b).cp).toBe(600); expect(s.inv.find((i: any) => i.player === a.id)).toMatchObject({ item: ring.id, data: { name: 'Odd Ring', revealed: 'It hums.' } })
  await dm('delplayer', { player: a.id }); await vault({ do: 'restore', id, player: a.id }); expect((await see(a)).me).toBe(a.id)
  await expect(vault({ do: 'restore', id, player: '00000000-0000-0000-0000-000000000000' })).rejects.toThrow(/not in this backup/)
})
test('a fight is backed up as it stood before, once, and the night only when something changed', async () => {
  const list = async () => (await vault()).backups.map((x: any) => x.why)
  await dm('foes', { list: [{ name: 'Rat' }] }); await dm('gather'); expect(await list()).toEqual(['fight'])
  const [x] = (await vault()).backups; expect(x).toMatchObject({ fighting: false, foes: 1, shops: 1, items: 1 }); expect(x.players[1]).toMatchObject({ name: 'Birch', cp: 500, things: 1 })
  await dm('showfight', { on: false }); await dm('showfight', { on: true }); await dm('sort'); await dm('next'); expect(await list()).toEqual(['fight'])
  await L.db.query('select dnd.daily_backup()'); await L.db.query('select dnd.daily_backup()'); expect(await list()).toEqual(['daily', 'fight'])
})
test('seven nightly ones and seven others stay', async () => {
  await L.db.query('select dnd.daily_backup()'); const nightly = (await vault()).backups[0].id
  let last: any; for (let i = 0; i < 9; i++) last = await vault({ do: 'save' })
  expect(last.backups).toHaveLength(8); expect(last.backups.at(-1).id).toBe(nightly)
  for (let i = 0; i < 9; i++) { await dm('say', { text: 'x' }); await L.db.query('select dnd.daily_backup()') }
  expect((await vault()).backups.filter((x: any) => x.why === 'daily')).toHaveLength(7); expect((await vault()).backups).toHaveLength(14)
  const oldest = (await vault()).backups.filter((x: any) => x.why !== 'daily').at(-1).id; await vault({ do: 'restore', id: oldest })   // its own safety copy pushes it out, and it still works
})
test('a downloaded copy rebuilds a lost campaign in a new database', async () => {
  const was = await all(), { data } = await vault({ do: 'get' }), old = L
  for (const k of ['dm_hash', 'map_hash', 'topic']) expect(JSON.stringify(data)).not.toContain(k)
  L = await localDb(); await vault({ do: 'restore', data: JSON.parse(JSON.stringify(data)) }); expect(await all()).toEqual({ ...was, topic: expect.any(String) }); expect((await see(a)).me).toBe(a.id); L = old
})
test('only the DM gets in, and a bad file changes nothing', async () => {
  const id = (await vault({ do: 'save' })).backups[0].id, key = (await dm('mapkey')).mapKey
  for (const x of [{}, { do: 'get' }, { do: 'get', id }, { do: 'save' }, { do: 'restore', id }]) { await expect(vault(x, a.code)).rejects.toThrow(/Only the DM/); await expect(vault(x, key)).rejects.toThrow(/Only the DM/); await expect(vault(x, 'nope')).rejects.toThrow(/does not match/) }
  expect(JSON.stringify(await see(a))).not.toContain('SECRET')
  const was = await all(), { data } = await vault({ do: 'get' }), n = (await vault()).backups.length
  for (const bad of [{}, null, [], { app: 'dmscreen' }, { ...data, inv: undefined }, { ...data, item: [{ id: 'zzz' }] }, { ...data, player: [{ ...data.player[0], hp: 'lots' }] }]) await expect(vault({ do: 'restore', data: bad })).rejects.toThrow(/not a backup|could not be read/)
  expect(await all()).toEqual(was); expect((await vault()).backups).toHaveLength(n)
  // Another campaign in the same database is out of reach, by id or by file.
  const other = (await sql("select dnd.new_campaign('Other') c"))[0].c
  await expect(vault({ do: 'get', id }, other)).rejects.toThrow(/gone/); await expect(vault({ do: 'restore', data }, other)).rejects.toThrow(/another campaign/)
  await expect(vault({ do: 'restore', data: { ...data, player: [], inv: [], foe: [] } }, other)).rejects.toThrow(/could not be read/); expect(await all()).toEqual(was)
})
test('every column of a campaign is either restored or left out on purpose', async () => {
  const cols = (await sql("select column_name c from information_schema.columns where table_schema = 'dnd' and table_name = 'campaign'")).map(x => x.c).sort()
  expect(cols).toEqual(['id', 'dm_hash', 'map_hash', 'map_seen', 'log_from', 'topic', 'rev', 'lib_rev', 'name', 'round', 'turn', 'fighting', 'self_serve', 'loot', 'packs', 'area'].sort())
})
