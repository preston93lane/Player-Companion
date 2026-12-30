import { beforeAll, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { localDb } from '../dev/localdb'
import { readItems } from '../src/live/csv'
import { fightNote } from '../src/live/fight-md'
import { equipped, readCoins, rowsOf, sellsFor, unmask } from '../src/live/items'
let L: Awaited<ReturnType<typeof localDb>>, a: any, b: any
const dm = (act: string, x: object = {}) => L.call('dnd_act', { code: L.dm, act, a: x })
const as = (p: any, act: string, x: object = {}) => L.call('dnd_act', { code: p.code, act, a: x })
const see = (p?: any) => L.call('dnd_state', { code: p?.code ?? L.dm })
const who = (s: any, p: any) => s.players.find((x: any) => x.id === p.id)
beforeAll(async () => {
  L = await localDb()
  await dm('selfserve', { on: true })
  let s = await dm('player', { name: 'Ash', max_hp: 30, ac: 15, cp: 10000, init_bonus: 3 }); a = s.players[0]
  s = await dm('player', { name: 'Birch', max_hp: 20, cp: 500 }); b = s.players[1]
})
test('codes: right role, sloppy typing, and a wrong one is refused', async () => {
  expect(a.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  expect((await see()).role).toBe('dm'); expect((await L.call('dnd_state', { code: a.code.toLowerCase().replace('-', ' ') })).me).toBe(a.id)
  await expect(L.call('dnd_state', { code: 'nope' })).rejects.toThrow(/does not match/); await expect(L.call('dnd_state', { code: '' })).rejects.toThrow(/does not match/)
})
test('a player only sees what is theirs', async () => {
  let s = await dm('saveitem', { data: { name: 'Odd Ring', text: 'A plain ring.' }, dm: { hidden: 'SECRET curse' } }); const it = s.library[0]
  await dm('add', { player: a.id, item: it.id }); await dm('add', { player: b.id, data: { name: 'Birch letter' } }); await dm('shop', { name: 'Hidden shop' })
  await dm('foes', { list: [{ name: 'SECRET dragon', alias: 'Shape in the dark', max_hp: 77 }, { name: 'SECRET lurker', hidden: true }] }); await dm('gather')
  const v = await see(a), t = JSON.stringify(v)
  for (const bad of ['SECRET', 'Birch letter', 'Hidden shop', b.code, '"77"', 'max_hp":77', 'library', 'saved']) expect(t).not.toContain(bad)
  expect(t).toContain('Odd Ring'); expect(v.foes.map((f: any) => f.name)).toContain('Shape in the dark'); expect(who(v, b).cp).toBeUndefined()
  await dm('saveitem', { id: it.id, data: { ...it.data, revealed: 'It is cursed.' }, tell: 'yes' })
  expect(JSON.stringify((await see(a)).inv)).toContain('It is cursed.'); expect(JSON.stringify(await see(a))).not.toContain('SECRET')
  await dm('end', { clear: true })
})
test('a player cannot act as the DM or for someone else', async () => {
  for (const x of ['saveitem', 'shop', 'stock', 'foes', 'next', 'end', 'delplayer', 'newcode', 'sethp', 'player', 'say', 'savefight']) await expect(as(a, x, { player: b.id })).rejects.toThrow(/Only the DM/)
  await as(a, 'hp', { player: b.id, by: -5 }); const s = await see(); expect(who(s, b).hp).toBe(20); expect(who(s, a).hp).toBe(25)
  const theirs = s.inv.find((i: any) => i.player === b.id); await expect(as(a, 'drop', { inv: theirs.id })).rejects.toThrow(/moved/); await expect(as(a, 'item', { inv: theirs.id, worn: true })).rejects.toThrow(/moved/)
  await dm('hp', { player: a.id, by: 5 })
})
test('damage uses temporary HP first, stops at 0, and asks for concentration', async () => {
  await dm('temp', { player: a.id, to: 4 }); await as(a, 'conditions', { list: ['concentrating'] })
  let s = await dm('hp', { player: a.id, by: -26 }); expect(who(s, a)).toMatchObject({ hp: 8, temp: 0 }); expect(s.log[0].text).toContain('DC 13')
  s = await dm('hp', { player: a.id, by: -50 }); expect(who(s, a)).toMatchObject({ hp: 0, conditions: [] })
  await as(a, 'deaths', { ok: 1, bad: 2 }); s = await dm('hp', { player: a.id, by: 99 }); expect(who(s, a)).toMatchObject({ hp: 30, deaths: { ok: 0, bad: 0 } })
})
test('shops: price, stock, and never more than you can pay', async () => {
  let s = await dm('shop', { name: 'Forge' }); const shop = s.shops.find((x: any) => x.name === 'Forge')
  s = await dm('stock', { shop: shop.id, items: [{ data: { name: 'Shield' }, price: 1000, qty: 1 }, { data: { name: 'Torch' }, price: 1 }] })
  const [shield, torch] = s.shops.find((x: any) => x.id === shop.id).stock
  await expect(as(a, 'buy', { stock: shield.id })).rejects.toThrow(/no longer/); await dm('shop', { id: shop.id, open: true })
  await expect(as(b, 'buy', { stock: shield.id })).rejects.toThrow(/costs 10 gp/)
  s = await as(a, 'buy', { stock: shield.id }); expect(who(s, a).cp).toBe(9000); expect(s.inv.some((i: any) => i.data.name === 'Shield')).toBe(true)
  await expect(as(a, 'buy', { stock: shield.id })).rejects.toThrow(/sold out/)
  await as(a, 'buy', { stock: torch.id, qty: 5 }); s = await as(a, 'buy', { stock: torch.id, qty: 5 }); expect(s.inv.filter((i: any) => i.data.name === 'Torch').map((i: any) => i.qty)).toEqual([10])
})
test('selling: only to an open shop, at its rate, and never for more than its shelf price', async () => {
  let s = await dm('shop', { name: 'Pawnbroker' }); const shop = s.shops.find((x: any) => x.name === 'Pawnbroker'); expect(shop).toMatchObject({ open: false, pays: [75, 90, 100], offers: false, cash: 50000, purse: 50000 }); await dm('shop', { id: shop.id, pays: [50] })
  await dm('stock', { shop: shop.id, items: [{ data: { name: 'Cheap lamp' }, price: 10 }] })
  for (const [name, cp, qty] of [['Ruby', 1000, 2], ['Cheap lamp', 5000, 1], ['Odd rock', undefined, 1]] as const) await dm('add', { player: a.id, qty, data: { name, cp } }); await dm('add', { data: { name: 'Shared gem', cp: 1000 } })
  s = await see(a); const cp = who(s, a).cp, held = (n: string) => s.inv.find((i: any) => i.data.name === n), sell = (n: string, p = a) => as(p, 'drop', { inv: held(n).id, shop: shop.id })
  await expect(sell('Ruby')).rejects.toThrow(/closed/); await dm('shop', { id: shop.id, open: true })
  s = await sell('Ruby'); expect(who(s, a).cp).toBe(cp + 500); expect(held('Ruby').qty).toBe(1); expect(sellsFor({ ...shop, pays: [50, 90, 100] }, { name: 'Ruby', kind: 'gear', cp: 1000 })).toBe(500)
  s = await sell('Cheap lamp'); expect(who(s, a).cp).toBe(cp + 505); await expect(sell('Odd rock')).rejects.toThrow(/no set price/)
  await expect(sell('Ruby', b)).rejects.toThrow(/moved/); await expect(sell('Shared gem')).rejects.toThrow(/moved/)
  await dm('shop', { id: shop.id, offers: true }); await expect(sell('Ruby')).rejects.toThrow(/only takes offers/); await expect(as(a, 'drop', { inv: held('Ruby').id, shop: shop.id, price: 9999 })).rejects.toThrow(/only takes offers/)
  await dm('shop', { id: shop.id, offers: false, cash: 499 }); await expect(sell('Ruby')).rejects.toThrow(/cannot afford/); expect((await see(a)).shops.find((x: any) => x.id === shop.id).cash).toBeNull(); expect((await see(a)).shops.find((x: any) => x.id === shop.id).purse).toBeNull()
  await as(a, 'buy', { stock: (await see(a)).shops.find((x: any) => x.id === shop.id).stock[0].id }); s = await sell('Ruby'); expect((await see()).shops.find((x: any) => x.id === shop.id).cash).toBe(9); expect((await dm('shop', { id: shop.id, reset: true })).shops.find((x: any) => x.id === shop.id).cash).toBe(50000)
  await dm('add', { player: a.id, data: { name: 'Ruby', cp: 1000 } }); s = await see(a)
  await dm('shop', { id: shop.id, open: false }); await expect(sell('Ruby')).rejects.toThrow(/closed/); expect((await see(a)).shops.some((x: any) => x.id === shop.id)).toBe(false)
  await as(a, 'drop', { inv: held('Ruby').id }); await as(a, 'drop', { inv: held('Odd rock').id })
})
test('selling by rarity, and a price only the DM can name, come out of the shop\'s limited coins', async () => {
  let s = await dm('shop', { name: 'Curios' }); const shop = s.shops.find((x: any) => x.name === 'Curios'), till = async () => (await see()).shops.find((x: any) => x.id === shop.id).cash; await dm('shop', { id: shop.id, open: true })
  let sum = 0; for (const [rarity, gets] of [[undefined, 750], ['common', 750], ['uncommon', 900], ['rare', 1000], ['very rare', 1000], ['legendary', 1000]] as const) {
    const data = { name: `Orb ${rarity}`, kind: 'wondrous', cp: 1000, rarity }; await dm('add', { player: a.id, data }); s = await see(a); const had = who(s, a).cp
    expect(sellsFor(s.shops.find((x: any) => x.id === shop.id), data)).toBe(gets); s = await as(a, 'drop', { inv: s.inv.find((i: any) => i.data.name === data.name).id, shop: shop.id, price: 99999 }); expect(who(s, a).cp - had).toBe(gets); sum += gets }
  expect(await till()).toBe(50000 - sum)
  await dm('add', { player: a.id, qty: 2, data: { name: 'Odd idol' } }); s = await dm('shop', { id: shop.id, open: false, offers: true, cash: 300, purse: 700 }); const inv = s.inv.find((i: any) => i.data.name === 'Odd idol').id, had = who(s, a).cp
  await expect(dm('drop', { inv, shop: shop.id, qty: 2, price: 301 })).rejects.toThrow(/cannot afford/); s = await dm('drop', { inv, shop: shop.id, qty: 2, price: 300 })
  expect(who(s, a).cp - had).toBe(300); expect(s.inv.some((i: any) => i.id === inv)).toBe(false); expect(await till()).toBe(0); await dm('shop', { id: shop.id, reset: true }); expect(await till()).toBe(700)
  await expect(as(a, 'shop', { id: shop.id, reset: true })).rejects.toThrow()
})
test('services put nothing in a bag, and players never receive a hidden row until the DM shows it', async () => {
  let s = await dm('shop', { name: 'Smithy' }); const shop = s.shops.find((x: any) => x.name === 'Smithy'), rows = async () => (await see()).shops.find((x: any) => x.id === shop.id).stock
  await dm('shop', { id: shop.id, open: true }); await dm('stock', { shop: shop.id, items: [{ data: { name: 'Mending work', kind: 'service', text: 'Dents.' }, price: 2 }, { data: { name: 'Whispering glaive', kind: 'weapon' }, price: 3, qty: 1, hidden: true }] })
  const [work, glaive] = await rows(); expect([work.hidden, glaive.hidden]).toEqual([false, true]); expect(JSON.stringify(await see(a))).not.toContain('Whispering')
  await expect(as(a, 'buy', { stock: glaive.id })).rejects.toThrow(/no longer/); await expect(as(a, 'stock', { id: glaive.id, hidden: false })).rejects.toThrow(/Only the DM/)
  const was = await see(a); s = await as(a, 'buy', { stock: work.id }); expect(who(s, a).cp).toBe(who(was, a).cp - 2); expect(s.inv).toEqual(was.inv); expect(s.log[0].text).toMatch(/paid for Mending work for 2 cp/)
  await dm('stock', { id: work.id, data: { name: 'Repairs', text: 'Straps.' } }); await dm('stock', { id: glaive.id, hidden: false, data: { name: 'Swapped' } }); await dm('stock', { id: work.id, hidden: true })
  const now = (await see(a)).shops.find((x: any) => x.id === shop.id).stock; expect(now.map((k: any) => k.data.name)).toEqual(['Whispering glaive']); expect((await rows())[0].data).toEqual({ kind: 'service', name: 'Repairs', text: 'Straps.' })
  await dm('shop', { id: shop.id, open: false })
})
test('giving things and money, and the party loot', async () => {
  let s = await see(a); const torch = s.inv.find((i: any) => i.data.name === 'Torch')
  await as(a, 'give', { inv: torch.id, qty: 4, to: b.id }); s = await as(a, 'give', { inv: torch.id, qty: 1, to: null })
  const all = (await see()).inv.filter((i: any) => i.data.name === 'Torch'); expect(all.map((i: any) => i.qty).sort()).toEqual([1, 4, 5])
  s = await as(b, 'give', { inv: all.find((i: any) => !i.player).id, to: b.id }); expect(s.inv.filter((i: any) => i.data.name === 'Torch')[0].qty).toBe(5)
  await as(a, 'pay', { to: b.id, cp: 90 }); await expect(as(a, 'pay', { to: b.id, cp: -90 })).rejects.toThrow(/amount/); await expect(as(b, 'pay', { to: a.id, cp: 1e6 })).rejects.toThrow(/only have/)
  await expect(as(b, 'money', { by: -1e6 })).rejects.toThrow(/only has/); expect(who(await see(), b).cp).toBe(590)
})
test('attunement stops at three', async () => {
  for (const n of ['A', 'B', 'C', 'D']) await as(b, 'add', { data: { name: n, att: true } })
  const l = (await see(b)).inv.filter((i: any) => i.player === b.id && 'ABCD'.includes(i.data.name))
  for (const i of l.slice(0, 3)) await as(b, 'rest', { long: false, used: {}, attune: i.id }); await expect(as(b, 'rest', { long: false, used: {}, attune: l[3].id })).rejects.toThrow()
})
test('the fight: order, turns, skipping the dead, rounds, and ending a turn', async () => {
  await dm('foes', { list: [{ name: 'Goblin', max_hp: 7, init: 10 }, { name: 'Goblin', max_hp: 7, init: 5 }] }); await dm('gather')
  await as(a, 'init', { total: 20 }); await as(b, 'init', { total: 7 }); let s = await dm('start')
  const n = (x: any) => x.foes.find((f: any) => f.id === x.turn).name
  expect(s.foes.map((f: any) => f.name)).toEqual(['Ash', 'Goblin 1', 'Birch', 'Goblin 2']); expect(n(s)).toBe('Ash')
  await as(a, 'used', { set: { turn: { action: true }, slot1: 1 } }); await expect(as(b, 'endturn')).rejects.toThrow(/not your turn/)
  await dm('hp', { foe: s.foes[1].id, by: -9 }); s = await as(a, 'endturn'); expect(n(s)).toBe('Birch')
  expect((await see(b)).foes.find((f: any) => f.name === 'Goblin 1').state).toBe('down')
  await as(b, 'endturn'); s = await dm('next'); expect(s.round).toBe(2); expect(n(s)).toBe('Ash'); expect(who(s, a).used).toEqual({ slot1: 1 })
  s = await dm('back'); expect(s.round).toBe(1); expect(n(s)).toBe('Goblin 2')
  s = await dm('hp', { foe: s.foes[0].id, by: -3 }); expect(who(s, a).hp).toBe(27)
  s = await dm('delfoe', { id: s.turn }); expect(n(s)).toBe('Birch'); s = await dm('next'); expect(n(s)).toBe('Ash'); await dm('savefight', { name: 'Ambush' }); s = await dm('end', { clear: true })
  expect(s.foes).toEqual([]); expect(s.fighting).toBe(false); expect(s.saved[0].foes.map((f: any) => [f.kind, f.name, f.hp])).toEqual([['player', 'Ash', 27], ['monster', 'Goblin 1', -2], ['player', 'Birch', 20]])
})
test('the library is only sent when it changed', async () => {
  const s = await see(); expect(s.library).toBeTruthy(); expect((await L.call('dnd_state', { code: L.dm, lib: s.libRev })).library).toBeUndefined()
})
test('the web roles cannot reach the tables', async () => {
  await L.db.exec('set role anon'); await expect(L.db.query('select * from dnd.player')).rejects.toThrow(/permission denied/); await expect(L.db.query("select dnd.new_campaign('x')")).rejects.toThrow(/permission denied/)
  expect((await see()).role).toBe('dm'); await L.db.exec('reset role')
})
test('gear swaps in one step, and only your own', async () => {
  let s = await as(a, 'add', { data: { name: 'Club', kind: 'weapon', base: 'club' } }); s = await as(a, 'add', { data: { name: 'Whip', kind: 'weapon', base: 'whip' } })
  const id = (n: string) => s.inv.find((i: any) => i.data.name === n).id, worn = (x: any) => x.inv.filter((i: any) => i.worn && ['Club', 'Whip'].includes(i.data.name)).map((i: any) => i.data.name)
  expect(worn(await as(a, 'wear', { on: [id('Club')], off: [] }))).toEqual(['Club']); expect(worn(await as(a, 'wear', { on: [id('Whip')], off: [id('Club')] }))).toEqual(['Whip'])
  await as(b, 'wear', { on: [id('Club')], off: [id('Whip')] }); expect(worn(await see(a))).toEqual(['Whip'])
})
test('a spreadsheet of items keeps the DM columns away from players', async () => {
  const rows = readItems('Name,Type,Player description (for them),Hidden until revealed (DM),Rarity,Attunement,Value,Loose notes\n"Tin crown",ring,"Bent, ""royal""\nand dull.",SECRET heir,Common,yes,"1,200 gp to a fence",SECRET plan\nOld boot,,,,,,Nothing,\n')
  expect(rows).toHaveLength(2)
  expect(rows[0].data).toEqual({ name: 'Tin crown', kind: 'ring', rarity: 'common', att: true, text: 'Bent, "royal"\nand dull.', cp: 120000 })
  expect(rows[0].dm).toMatchObject({ hidden: 'SECRET heir', rules: 'Loose notes: SECRET plan', value: '1,200 gp to a fence' }); expect(rows[1].data).toEqual({ name: 'Old boot', kind: 'gear' })
  await dm('saveitems', { items: rows }); const s = await dm('saveitems', { items: rows })
  expect(s.library.filter((i: any) => i.data.name === 'Tin crown')).toHaveLength(1)
  await dm('add', { player: a.id, item: s.library.find((i: any) => i.data.name === 'Tin crown').id }); expect(JSON.stringify(await see(a))).not.toContain('SECRET')
  await expect(as(a, 'saveitems', { items: rows })).rejects.toThrow(/Only the DM/)
})
test('an item with a cover name: players never receive the real one until it is revealed', async () => {
  const rows = readItems('Name,Name players see,Type,Player description (give),Hidden\nPoisoned Wine,Bottle of Red Wine,potion,Wine.,Deadly\nPlain Cup,,gear,A cup.,\n')
  expect(rows[0].data.name).toBe('Bottle of Red Wine'); expect(rows[0].dm.real).toBe('Poisoned Wine'); expect(rows[1].dm.real).toBeUndefined()
  let s = await dm('saveitems', { items: rows }); const it = s.library.find((i: any) => i.dm.real === 'Poisoned Wine')
  expect(rowsOf(s.library).find(i => i.lib === it)).toMatchObject({ name: 'Poisoned Wine', as: 'Bottle of Red Wine' })
  await dm('add', { player: a.id, item: it.id }); await dm('add', { item: it.id })
  s = await dm('shop', { name: 'Wine cellar', open: true }); const shop = s.shops.find((x: any) => x.name === 'Wine cellar'); await dm('stock', { shop: shop.id, items: [{ item: it.id, price: 5, qty: 1 }] })
  for (const p of [a, b]) { const t = JSON.stringify(await see(p)); expect(t).toContain('Bottle of Red Wine'); expect(t).not.toMatch(/Poisoned|Deadly/) }
  expect(unmask((await see()).log.find((l: any) => l.text.includes('Bottle')).text, (await see()).library)).toContain('(Poisoned Wine)')
  await dm('saveitem', { id: it.id, data: { ...it.data, name: 'Poisoned Wine' }, dm: { hidden: 'Deadly' }, tell: 'yes' })
  const t = JSON.stringify(await see(a)); expect(t).toContain('Poisoned Wine'); expect(t).not.toContain('Deadly')
  await dm('shop', { id: shop.id, open: false })
})
test('money reads the way people type it', () => {
  for (const [t, n] of [['12', 1200], ['1 gp 5 sp', 150], ['3sp', 30], ['2.5 gp', 250], ['1,000 gp', 100000], ['lots', undefined]] as const) expect(readCoins(t)).toBe(n)
})

const PLAYER = ['hp', 'temp', 'conditions', 'used', 'deaths', 'rest', 'money', 'pay', 'buy', 'give', 'drop', 'item', 'wear', 'add', 'stats', 'sheet', 'init', 'endturn', 'roll', 'strike']
test('every action that is not on the short player list is refused by the database itself', async () => {
  const sql = readFileSync('db/live.sql', 'utf8'), body = sql.slice(sql.indexOf('function public.dnd_act'), sql.indexOf('-- Adds to a matching stack')), all = [...body.matchAll(/^  when ('.*?') then/gm)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1])), before = JSON.stringify({ ...(await see()), now: 0 })
  const dmOnly = all.filter(x => !PLAYER.includes(x)); expect(dmOnly.length).toBeGreaterThan(20); expect(dmOnly).toEqual(expect.arrayContaining(['newdmcode', 'selfserve', 'foes', 'saveitem', 'shop', 'sethp']))
  for (const x of [...dmOnly, 'HP', ' next', "x'; drop table dnd.player; --"]) await expect(as(a, x, { player: b.id, on: true, dm: true, role: 'dm' }), x).rejects.toThrow(/Only the DM/)
  expect(JSON.stringify({ ...(await see()), now: 0 })).toBe(before)
})
test('player actions aimed at someone else or at a creature change nothing of theirs', async () => {
  let s = await dm('foes', { list: [{ name: 'Target', max_hp: 40 }] }); const foe = s.foes.find((f: any) => f.name === 'Target'), birch = JSON.stringify(who(s, b)), bag = JSON.stringify(s.inv.filter((i: any) => i.player === b.id))
  for (const [x, v] of [['hp', { by: -9 }], ['conditions', { list: ['prone'] }]] as const) await expect(as(a, x, { ...v, foe: foe.id })).rejects.toThrow(/Only the DM/)
  for (const [x, v] of [['temp', { to: 5 }], ['stats', { ac: 16 }], ['used', { set: { k: 1 } }], ['rest', { long: false }], ['sheet', { sheet: null }], ['deaths', { ok: 0, bad: 0 }]] as const) await as(a, x, { ...v, player: b.id })
  await expect(as(a, 'pay', { to: b.id, cp: -500 })).rejects.toThrow(/amount/); await expect(as(a, 'pay', { player: b.id, to: a.id, cp: 5 })).rejects.toThrow()
  await expect(as(a, 'used', { set: { junk: 'x'.repeat(30000) } })).rejects.toThrow(/too much/); await expect(as(a, 'endturn')).rejects.toThrow()
  s = await see(); expect(JSON.stringify(who(s, b))).toBe(birch); expect(JSON.stringify(s.inv.filter((i: any) => i.player === b.id))).toBe(bag); expect(s.foes.find((f: any) => f.id === foe.id).hp).toBe(40)
  expect(s.log.some((l: any) => /Ash changed: AC \d+ to 16/.test(l.text))).toBe(true); await dm('end', { clear: true })
})
test('gold and items only come from the DM unless the DM allows it', async () => {
  const own = await dm('selfserve', { on: false }); await expect(as(a, 'money', { by: 1 })).rejects.toThrow(/Your DM/); await expect(as(a, 'add', { data: { name: 'Vorpal Sword' } })).rejects.toThrow(/Your DM/)
  await as(a, 'money', { by: -1 }); expect(who(await see(), a).cp).toBe(who(own, a).cp - 1); await dm('money', { player: a.id, by: 1 })
})
test('the tables cannot be reached around the two functions', async () => {
  for (const role of ['anon', 'authenticated']) { await L.db.exec(`set role ${role}`)
    try { for (const q of ['select * from dnd.campaign', 'select code from dnd.player', 'update dnd.player set cp = 1', "select dnd.new_campaign('x')", "select dnd.hash('x')", "select dnd.put(null, null, null, '{}', 1)"]) await expect(L.db.query(q), q).rejects.toThrow(/permission denied/) } finally { await L.db.exec('reset role') } }
})
test('a replaced DM code works at once and the old one is dead; no code reaches a player', async () => {
  const s = await dm('newdmcode'), old = L.dm; expect(s.newCode).toMatch(/^(\w{4}-){3}\w{4}$/); L.dm = s.newCode
  await expect(L.call('dnd_state', { code: old })).rejects.toThrow(/does not match/); expect((await see()).role).toBe('dm'); expect(JSON.stringify(await see())).not.toContain(s.newCode); expect(JSON.stringify(await see(a))).not.toMatch(/newCode|dm_hash/)
})

test('a player calling the database directly cannot multiply items or save something that breaks the DM screen', async () => {
  let s = await dm('add', { player: a.id, data: { name: 'Healing potion' }, qty: 2 }); const pot = s.inv.find((i: any) => i.player === a.id && i.data.name === 'Healing potion')
  s = await as(a, 'item', { inv: pot.id, setqty: 999, qty: 999, data: { name: 'Vorpal' } }); expect(s.inv.find((i: any) => i.id === pot.id)).toMatchObject({ qty: 2, data: { name: 'Healing potion' } })
  s = await as(a, 'give', { inv: pot.id, qty: 999, to: b.id }); expect((await see()).inv.filter((i: any) => i.data.name === 'Healing potion').reduce((n: number, i: any) => n + i.qty, 0)).toBe(2)
  for (const list of [[{ a: 1 }], [['x']], [1], [null], 'x', { a: 1 }, ['y'.repeat(2000)]]) await expect(as(a, 'conditions', { list }), JSON.stringify(list).slice(0, 30)).rejects.toThrow()
  for (const set of [{ own: 'x' }, { own: [1] }, { own: [{ n: {}, max: 1, u: 0 }] }, { own: { a: 1 } }, { turn: 'x' }, { 'slot:1': { a: 1 } }, [1]]) { await expect(as(a, 'used', { set }), JSON.stringify(set)).rejects.toThrow(); await expect(as(a, 'rest', { long: false, used: set }), JSON.stringify(set)).rejects.toThrow() }
  await as(a, 'used', { set: { 'slot:1': 1, turn: { action: true, move: 5 }, own: [{ n: 'Dice', max: 4, u: 1, rest: 'short' }] } }); await as(a, 'used', { set: { 'slot:1': null, own: null, turn: null } }); await as(a, 'rest', { long: true, used: {} })
  await dm('selfserve', { on: true }); for (const data of [{ name: 'X', rarity: 5 }, { name: { a: 1 } }, { name: 'X', text: ['a'] }, { name: 'X', revealed: 'fake' }, [1], 'x']) await expect(as(a, 'add', { data }), JSON.stringify(data)).rejects.toThrow()
  await as(a, 'add', { data: { name: 'Rope', kind: 'gear', cp: 100, att: false } }); await dm('selfserve', { on: false })
})
test('the DM is told when players change their own temporary HP, death saves or sheet', async () => {
  await as(a, 'temp', { to: 500 }); await as(a, 'deaths', { ok: 1, bad: 0 }); await as(a, 'sheet', { sheet: { level: 1 } }); const s = await as(a, 'sheet', { sheet: { level: 20 } }), t = (await see()).log.map((l: any) => l.text)
  for (const x of ['Ash set temporary HP to 500.', 'Ash death saves: 1 passed, 0 failed.', 'Ash added a character sheet.', 'Ash changed level from 1 to 20.']) expect(t).toContain(x)
  expect(s.role).toBe('player')
})

test('the board works like the DM Screen: its own order until sorted, rolls plus bonus, copies next to the original', async () => {
  let s = await dm('foes', { list: [{ name: 'Wolf', max_hp: 11, init_bonus: 2 }] }); await dm('party'); s = await dm('foes', { list: [{ name: 'Lair Action', kind: 'lair', init: 20 }] }); const names = (x: any) => x.foes.map((f: any) => f.name), f = (n: string) => s.foes.find((y: any) => y.name === n)
  expect(names(s)).toEqual(['Wolf', 'Ash', 'Birch', 'Lair Action']); expect((await see(a)).foes).toEqual([])   // nothing reaches the phones while the DM sets up
  s = await dm('foe', { id: f('Wolf').id, roll: 10 }); expect(f('Wolf')).toMatchObject({ roll: 10, init: 12 }); s = await dm('foe', { id: f('Wolf').id, init_bonus: 5 }); expect(f('Wolf').init).toBe(15)
  s = await dm('dupfoe', { id: f('Wolf').id }); expect(names(s)).toEqual(['Wolf 1', 'Wolf 2', 'Ash', 'Birch', 'Lair Action']); expect(f('Wolf 2')).toMatchObject({ init: null, roll: null })
  await expect(dm('dupfoe', { id: f('Ash').id })).rejects.toThrow(/gone/)
  s = await dm('rollinit', { all: true }); expect(s.fighting).toBe(true); expect(f('Wolf 2').init).toBe(f('Wolf 2').roll + 5); await as(a, 'init', { total: 40 }); s = await dm('sort'); expect(names(s)[0]).toBe('Ash'); expect(s.turn).toBe(f('Ash').id)
  s = await dm('hp', { foe: f('Wolf 1').id, by: -15 }); expect(f('Wolf 1').hp).toBe(-4); s = await dm('hp', { foe: f('Wolf 1').id, by: 5 }); expect(f('Wolf 1').hp).toBe(1); s = await dm('foehp', { list: [{ id: f('Wolf 1').id, hp: 17 }] }); expect(f('Wolf 1')).toMatchObject({ hp: 17, max_hp: 17 })
  await dm('next'); s = await dm('resetround'); expect([s.round, s.turn]).toEqual([1, null]); await dm('showfight', { on: false }); expect((await see(a)).foes).toEqual([])
  await dm('temp', { player: a.id, to: 0 });  await dm('foe', { id: f('Wolf 1').id, notes: 'SECRET plan' }); await dm('hp', { player: a.id, by: -7 }); const hurt = who(await see(), a).hp; await dm('savefight', { name: 'Kept' }); await dm('end', { clear: true }); await dm('hp', { player: a.id, by: 7 })
  const kept = (await see()).saved.find((x: any) => x.name === 'Kept').foes; s = await dm('foes', { list: kept, exact: true }); expect(names(s)).toContain('Wolf 1'); expect(f('Wolf 1').notes).toBe('SECRET plan'); expect(who(s, a).hp).toBe(hurt + 7)
  await dm('end', { clear: true }); s = await dm('foes', { list: kept, exact: true, hp: true }); expect(who(s, a).hp).toBe(hurt); await dm('showfight', { on: true }); expect(JSON.stringify(await see(a))).not.toContain('SECRET'); await dm('end', { clear: true })
})
test('a DM Screen backup brings everything over once, and nothing private reaches a phone', async () => {
  const { importBackup } = await import('../src/live/backup'), run = async () => importBackup(JSON.stringify(file), async (x, v = {}) => { await dm(x, v); return true }, await see())
  const mage = { name: 'Cedar', ac: 12, maxHp: 22, initBonus: 1, sc: { str: 8, dex: 12, con: 14, int: 18, wis: 10, cha: 9 }, pp: 11, pi: 12, pv: 16, sdc: 14, spells: ['shield'], slots: { 1: { max: 4, used: 3 } }, res: [{ name: 'Misty Step', free: true, sk: 'misty step', max: 1, used: 0, rest: 'long' }], mans: [{ name: 'Push', desc: '15 ft' }], traits: [{ name: 'Fey Ancestry', note: 'Charm' }] }
  const file = { app: 'dmscreen', parties: { Main: [mage] }, encounters: { Bridge: [{ type: 'player', name: 'Cedar', hp: 9, maxHp: 20, initRoll: '', initTotal: 0, st: {} }, { type: 'monster', name: 'Troll 1', ac: 15, hp: 40, maxHp: 84, initBonus: 1, initRoll: 9, initTotal: 10, st: { prone: true }, notes: 'SECRET' }] }, lootTables: { Vault: { name: 'Vault', items: [{ t: 'A crown [300 gp].', n: 'SECRET heir' }] } } }
  expect(await run()).toBe('1 player, 1 saved encounter, 1 loot table'); expect(await run()).toBe('Nothing new')
  let s = await see(); const c = s.players.find((x: any) => x.name === 'Cedar'); expect(c).toMatchObject({ max_hp: 22, hp: 22, pp: 11, extra: { party: 'Main', sc: { int: 18 }, pv: 16, sdc: 14, spells: ['shield'] } }); expect(c.used.own).toEqual([{ n: 'Level 1 spell slots', max: 4, u: 3, rest: 'long' }, { n: 'Misty Step', max: 1, u: 0, rest: 'long', free: true, sk: 'misty step', src: '' }])
  expect(s.loot.Vault.items[0]).toMatchObject({ v: 'minor', n: 'SECRET heir' }); expect(s.saved.find((x: any) => x.name === 'Bridge').foes[1]).toMatchObject({ name: 'Troll 1', hp: 40, init: 10, roll: 9, conditions: ['prone'] })
  const mine = await L.call('dnd_state', { code: c.code }); expect(who(mine, c).extra.sdc).toBe(14); expect(who(mine, a).extra).toBeUndefined(); expect(JSON.stringify(mine)).not.toMatch(/SECRET|Vault/); await expect(as(c, 'extra', { set: { sdc: 30 } })).rejects.toThrow(/Only the DM/)
  await dm('loot', { name: 'Vault', table: null }); expect((await see()).loot).toEqual({}); await dm('delplayer', { player: c.id })
})

test('worn gear changes Armor Class, and gear in the bag does not', async () => {
  const { armorClass } = await import('../src/rules/engine'), { dressed } = await import('../src/live/Player'), { autofill } = await import('../src/rules/choices'), { blank } = await import('../src/rules/character'), { default: srd } = await import('../src/live/data/items.json')
  const it = (name: string, more = {}) => ({ id: name, player: 'x', item: null, data: (srd as any[]).find(i => i.name === name) ?? { name, kind: 'armor' }, qty: 1, worn: true, attuned: true, note: '', ...more }) as any
  const wiz = autofill({ ...blank(), id: 't', name: 'Test', classId: 'wizard', level: 4, species: 'orc', base: { str: 10, dex: 12, con: 14, int: 15, wis: 11, cha: 10 }, background: 'sage', picks: { boost: ['int', 'int', 'con'] } }), ac = (...bag: any[]) => armorClass(dressed(wiz, bag)).value
  expect(ac()).toBe(11); expect(ac(it('Robe', { data: { name: 'Robe', kind: 'wondrous' } }))).toBe(11)
  expect(ac(it('Studded Leather Armor'))).toBe(13); expect(ac(it('Studded Leather Armor', { worn: false }))).toBe(11)
  expect(ac(it('Ring of Protection'))).toBe(12); expect(ac(it('Ring of Protection', { attuned: false }))).toBe(11)
  expect(ac(it('Bracers of Defense'))).toBe(13); expect(ac(it('Scarab of Protection'))).toBe(12); expect(ac(it('Robe of the Archmagi'))).toBe(16)
  expect(ac(it('Lucky Helmet', { data: { name: 'Lucky Helmet', kind: 'armor', bonus: 1 } }))).toBe(12)
  expect(equipped([it('Leather Armor', { worn: false })])).toEqual([])
})

test('custom armor takes any Armor Class the DM types', async () => {
  const { armorClass } = await import('../src/rules/engine'), { dressed } = await import('../src/live/Player'), { autofill } = await import('../src/rules/choices'), { blank } = await import('../src/rules/character')
  const man = autofill({ ...blank(), id: 't', name: 'Test', classId: 'fighter', level: 4, species: 'orc', base: { str: 15, dex: 14, con: 13, int: 8, wis: 10, cha: 12 }, background: 'soldier', picks: { boost: ['str', 'str', 'con'], 'style:1': ['archery'] } })
  const ac = (...on: object[]) => armorClass(dressed(man, on.map((d, i) => ({ id: `${i}`, player: 'x', item: null, data: { name: `Custom ${i}`, kind: 'armor', ...d }, qty: 1, worn: true, attuned: false, note: '' })) as any)).value
  expect(ac({ base: 'plate-armor', bonus: 4 })).toBe(22); expect(ac({ base: 'plate-armor', bonus: -2 })).toBe(16)
  expect(ac({ base: 'breastplate', bonus: 2 }, { bonus: 1 })).toBe(19); expect(ac({})).toBe(12)
})
test('boosts reach the friend, stay private to them, and only the giver or a rest ends them', async () => {
  let s = await dm('player', { name: 'Cedar', max_hp: 20 }); const c = s.players.find((p: any) => p.name === 'Cedar')
  const buff = (p: any, x: object) => L.call('dnd_buff', { code: p.code, a: x }), has = async (p: any, k: string) => who(await see(p), p).used['buff:' + k]
  await buff(a, { kind: 'bardic', to: c.id, die: 'd8' }); expect(await has(c, 'bardic')).toBe(`${a.id}|Ash|d8`)
  expect((await see(c)).log[0].text).toBe('Ash gave you Bardic Inspiration (d8).'); expect(JSON.stringify(await see(b))).not.toContain('buff:')
  await buff(a, { kind: 'bless', to: a.id }); await buff(a, { kind: 'bless', to: c.id }); await buff(b, { kind: 'bless', off: true }); expect(await has(c, 'bless')).toBe(`${a.id}|Ash|d4`)
  await buff(a, { kind: 'bless', off: true }); expect(await has(c, 'bless')).toBeUndefined(); expect(await has(a, 'bless')).toBeUndefined()
  await expect(buff(a, { kind: 'wish', to: c.id })).rejects.toThrow(/does not know/); await expect(buff({ code: 'nope' }, { kind: 'help', to: c.id })).rejects.toThrow(/does not match/)
  // Help ends when the helper's turn comes round again.
  await buff(c, { kind: 'help', to: a.id }); await dm('foes', { list: [{ kind: 'player', name: 'Ash' }, { kind: 'player', name: 'Cedar' }], exact: true }); await dm('next'); await dm('next')
  const first = (await see()).foes[0].player_id; if (first === c.id) await dm('next')
  if (await has(a, 'help')) await dm('next')
  expect(await has(a, 'help')).toBeUndefined(); expect(await has(c, 'bardic')).toBeDefined()
  await dm('end', { clear: true }); await dm('delplayer', { player: c.id })
})
test('a hit reaches only visible creatures, is shown to the DM, and marks end with concentration', async () => {
  const hit = (p: any, x: object) => L.call('dnd_hit', { code: p.code, a: x })
  let s = await dm('player', { name: 'Dune', max_hp: 20 }); const d = s.players.find((p: any) => p.name === 'Dune')
  s = await dm('foes', { list: [{ name: 'Ogre', alias: 'Big shape', max_hp: 30 }, { name: 'Sneak', hidden: true, max_hp: 9 }], exact: true })
  const [ogre, sneak] = ['Ogre', 'Sneak'].map(n => s.foes.find((f: any) => f.name === n).id)
  await expect(hit(d, { hits: [{ id: ogre, by: 5 }] })).rejects.toThrow(/not in the fight/)
  await dm('gather')
  await expect(hit(d, { hits: [{ id: sneak, by: 5 }] })).rejects.toThrow(/not in the fight/); await expect(hit(d, { hits: [{ id: ogre, by: -5 }] })).rejects.toThrow(/1 to 1000/)
  const v = await hit(d, { hits: [{ id: ogre, by: 9 }], what: 'Longsword' }); expect(JSON.stringify(v.log)).not.toContain('HP 30')
  s = await see(); expect(s.foes.find((f: any) => f.id === ogre).hp).toBe(21); expect(s.log[0].text).toBe('Dune hit Ogre for 9 with Longsword (HP 30 → 21).')
  await dm('hp', { player: d.id, by: -8 }); await hit(a, { hits: [{ id: d.id, by: 50 }], heal: true }); expect(who(await see(), d).hp).toBe(20)
  await as(d, 'conditions', { list: ['concentrating'] }); await hit(d, { mark: 'faerie-fire', on: [ogre] })
  const marks = async () => (await see(a)).foes.find((f: any) => f.id === ogre).conditions
  expect(await marks()).toEqual([`faerie-fire:${d.id}`]); expect((await see(a)).log[0].text).toBe('Big shape is lit by Faerie Fire. Attacks against it have Advantage.')
  await as(d, 'conditions', { list: [] }); expect(await marks()).toEqual([])
  await hit(d, { mark: 'guiding-bolt', on: [ogre] }); await hit(a, { spent: [ogre] }); expect(await marks()).toEqual([])
  await dm('end', { clear: true }); await dm('delplayer', { player: d.id })
})
test('the 3D map: its key does only what a map does, and an area reaches the phones without giving hidden creatures away', async () => {
  let s = await dm('mapkey'); const key = s.mapKey, map = (act: string, x: object = {}) => L.call('dnd_act', { code: key, act, a: x }), look = (rev?: number) => L.call('dnd_map', { key, rev })
  expect(key).toMatch(/^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/); expect((await see()).mapKey).toBeUndefined(); expect((await see()).map.on).toBe(true)
  s = await map('foes', { list: [{ name: 'Gnoll', max_hp: 22, notes: 'SECRET' }, { name: 'Lurker', hidden: true, max_hp: 9 }, { kind: 'player', name: 'Ash', hp: 1 }], exact: true, hp: true }); await dm('hp', { player: a.id, by: -1 })
  const [gnoll, lurker, ash] = ['Gnoll', 'Lurker', 'Ash'].map(n => s.foes.find((f: any) => f.name === n)); expect(ash.hp).toBeGreaterThan(1)
  s = await look(); expect(s.foes.find((f: any) => f.name === 'Ash').hp).toBe(ash.hp - 1); expect(await look(s.rev)).toEqual({ rev: s.rev }); expect(JSON.stringify(s)).not.toMatch(new RegExp(`SECRET|${a.code}|"cp"|sheet`))
  // what a character has equipped, and nothing else from the bag, so the figure on the map wears the same
  const gear = async () => (await look()).players.find((p: any) => p.id === a.id).gear, mine = async () => (await see(a)).inv.filter((i: any) => i.player === a.id)
  await as(a, 'wear', { on: [], off: (await mine()).map((i: any) => i.id) }); expect(await gear()).toEqual([])
  await dm('add', { player: a.id, data: { name: 'Moon Blade', kind: 'weapon', base: 'scimitar', text: 'A LONG STORY' } }); expect(await gear()).toEqual([])
  await as(a, 'wear', { on: [(await mine()).find((i: any) => i.data.name === 'Moon Blade').id], off: [] }); expect(await gear()).toEqual([{ name: 'Moon Blade', kind: 'weapon', base: 'scimitar' }]); expect(JSON.stringify(await look())).not.toContain('LONG STORY')
  for (const x of ['hp', 'sethp', 'delfoe', 'end', 'newdmcode', 'mapkey', 'player', 'saveitem', 'say', 'roll']) await expect(map(x, { foe: gnoll.id, by: -5, player: a.id })).rejects.toThrow(/map cannot/)
  await expect(L.call('dnd_state', { code: key })).rejects.toThrow(/does not match/); await expect(L.call('dnd_hit', { code: key, a: {} })).rejects.toThrow(/does not match/); await expect(as(a, 'area', { who: [] })).rejects.toThrow(/Only the DM/); await expect(L.call('dnd_map', { key: a.code })).rejects.toThrow(/does not match/); await expect(L.call('dnd_map', { key: '' })).rejects.toThrow(/does not match/)
  await map('next'); const put = (id: string) => map('area', { id, shape: 'circle', feet: 20, who: [gnoll.id, lurker.id, ash.id, b.id, 'not-an-id'] })
  await put('s1'); expect((await see()).area).toMatchObject({ shape: 'circle', feet: 20 }); expect((await see()).area.who.sort()).toEqual([gnoll.id, lurker.id, a.id, b.id].sort())
  const v = await see(a); expect(v.area.who.sort()).toEqual([gnoll.id, a.id, b.id].sort()); expect(JSON.stringify(v)).not.toContain(lurker.id); expect(v.map).toBeUndefined()
  await map('area', { id: 'older' }); expect((await see(a)).area).not.toBeNull(); await map('area', { id: 's1' }); expect((await see(a)).area).toBeNull()
  await put('s2'); await map('next'); expect((await see()).area).toBeNull()
  await put('s3'); await dm('end', { clear: true }); expect((await see()).area).toBeNull()
  await dm('mapkey', { off: true }); await expect(look()).rejects.toThrow(/does not match/); expect((await see()).map.on).toBe(false); await expect(L.call('dnd_map', { key: '' })).rejects.toThrow(/does not match/)
  await dm('hp', { player: a.id, by: 1 })
})
test('a hit while concentrating leaves a save to roll, and temporary hit points can be handed to a friend', async () => {
  const hit = (p: any, x: object) => L.call('dnd_hit', { code: p.code, a: x })
  let s = await dm('player', { name: 'Elm', max_hp: 40 }); const e = s.players.find((p: any) => p.name === 'Elm')
  await as(e, 'conditions', { list: ['concentrating'] })
  await dm('hp', { player: e.id, by: -7 }); await as(e, 'hp', { by: -30 }); expect(who(await see(e), e).used.conc).toBe('10,15')
  await as(e, 'used', { set: { conc: null } }); await hit(a, { hits: [{ id: e.id, by: 2 }] }); expect(who(await see(e), e).used.conc).toBe('10')
  await hit(a, { hits: [{ id: e.id, by: 100 }] }); const down = who(await see(e), e); expect(down.used.conc).toBeUndefined(); expect(down.conditions).toEqual([])
  await hit(a, { hits: [{ id: e.id, by: 8 }], temp: true, what: 'Mantle of Inspiration' }); await hit(a, { hits: [{ id: e.id, by: 4 }], temp: true })
  const up = who(await see(e), e); expect([up.hp, up.temp]).toEqual([0, 8])
  await expect(hit(a, { hits: [{ id: '00000000-0000-0000-0000-000000000000', by: 4 }], temp: true })).rejects.toThrow(/Only players/)
  await dm('delplayer', { player: e.id })
})
test('the DM can change what a hit did, settle group saves, and gets a recap', async () => {
  const hit = (p: any, x: object) => L.call('dnd_hit', { code: p.code, a: x })
  await dm('end', { clear: true })
  let s = await dm('player', { name: 'Fir', max_hp: 30 }); const p = s.players.find((x: any) => x.name === 'Fir')
  await dm('foes', { list: [{ name: 'Imp', max_hp: 20 }, { name: 'Imp', max_hp: 20 }] }); await dm('gather'); s = await see()
  const imps = s.foes.filter((f: any) => f.kind === 'monster'), [one, two] = imps.map((f: any) => f.id), hp = async () => (await see()).foes.filter((f: any) => f.kind === 'monster').map((f: any) => f.hp)
  await dm('goto', { id: s.foes.find((f: any) => f.player_id === p.id).id })
  await hit(p, { hits: [{ id: one, by: 7 }], what: 'Axe' }); let line = (await see()).log[0]
  expect(line.data.hit).toMatchObject({ to: one, n: -7, dhp: -7, from: p.id }); expect(JSON.stringify((await see(p)).log)).not.toContain('"data":{')
  await expect(as(p, 'fix', { log: line.id, to: two, by: 3 })).rejects.toThrow(/Only the DM/)
  await dm('fix', { log: line.id, to: two, by: 5 }); expect(await hp()).toEqual([20, 15])
  await dm('fix', { log: line.id, to: two, by: 0 }); expect(await hp()).toEqual([20, 20])
  await dm('fix', { log: line.id, to: one, by: 6 }); expect(await hp()).toEqual([14, 20])
  // a miss can become a hit
  await as(p, 'roll', { text: 'misses.', miss: { to: two, what: 'Axe' } }); line = (await see()).log[0]; await dm('fix', { log: line.id, to: two, by: 4 }); expect(await hp()).toEqual([14, 16])
  await as(p, 'roll', { text: 'casts.', ask: { ab: 'dex', dc: 13, by: 10, half: true, what: 'Flame', to: [one, two, p.id] } }); line = (await see()).log[0]
  const settle = { log: line.id, ab: 'dex', dc: 13, by: 10, half: true, what: 'Flame', players: [p.id], foes: [{ id: one, by: 10 }, { id: two, by: 5 }] }
  await dm('save', settle); expect(await hp()).toEqual([4, 11]); await expect(dm('save', settle)).rejects.toThrow(/already settled/)
  expect(JSON.parse(who(await see(p), p).used.saves)).toEqual([{ ab: 'dex', dc: 13, by: 10, half: true, what: 'Flame', from: p.id }])
  await as(p, 'hp', { by: -5, from: p.id })
  await dm('end', { clear: true }); const recap = (await see()).log[0].data.recap
  expect(recap.players.find((x: any) => x.id === p.id)).toMatchObject({ dealt: 25, biggest: 10, taken: 5 })
  await dm('delplayer', { player: p.id })
})
test('magic item effects, curses, short rest attunement and loot packs', async () => {
  await dm('end', { clear: true })
  let s = await dm('player', { name: 'Ash', max_hp: 30 }); const p = s.players.find((x: any) => x.name === 'Ash')
  s = await dm('saveitem', { data: { name: 'Bad Knife', kind: 'weapon', base: 'dagger', att: true }, dm: { fx: { hit: [{ dice: '2d1', type: 'poison', save: { ab: 'con', dc: 30 } }, { dice: '3', type: 'piercing', beat: 6 }] }, curse: { text: 'It bites.', stuck: true, nat1: { dice: '4', type: 'poison', unattune: true } } } })
  const item = s.library.find((x: any) => x.data.name === 'Bad Knife').id
  s = await dm('add', { player: p.id, item }); const inv = s.inv.find((x: any) => x.data.name === 'Bad Knife').id, held = async () => (await see(p)).inv.find((x: any) => x.id === inv)
  await expect(as(p, 'item', { inv, attuned: true })).rejects.toThrow(/short rest/)
  await as(p, 'rest', { long: false, used: {}, attune: inv }); expect((await held()).attuned).toBe(true)
  await dm('foes', { list: [{ name: 'Rat', max_hp: 40, ac: 10 }] }); await dm('gather'); const rat = (await see()).foes.find((f: any) => f.name === 'Rat').id, hp = async () => (await see()).foes.find((f: any) => f.id === rat).hp
  await as(p, 'strike', { inv, total: 12, nat: 10, targets: [rat] }); expect(await hp()).toBe(38)
  await as(p, 'strike', { inv, total: 16, nat: 14, targets: [rat] }); expect(await hp()).toBe(33)
  expect(JSON.stringify(await see(p))).not.toContain('It bites')
  await as(p, 'item', { inv, attuned: false }); expect(await held()).toMatchObject({ attuned: true, data: { curse: 'It bites.' } })
  await dm('curse', { item, on: false }); expect((await held()).data.curse).toBeUndefined()
  const before = who(await see(p), p).hp; await as(p, 'strike', { inv, total: 9, nat: 1, targets: [] }); expect(await held()).toMatchObject({ attuned: false, data: { curse: 'It bites.' } }); expect(before - who(await see(p), p).hp).toBe(4)
  await as(p, 'strike', { inv, total: 30, nat: 19, targets: [rat] }); expect(await hp()).toBe(33)
  await expect(as(p, 'pack', { id: 'x', name: 'x', items: [] })).rejects.toThrow(/Only the DM/)
  await dm('pack', { id: 'k1', name: 'Hoard', cp: 1001, items: [{ item, qty: 1 }, { data: { name: 'Rope', kind: 'gear' }, qty: 2 }] })
  const n = (await see()).players.length; await dm('givepack', { id: 'k1' }); const after = await see()
  expect(after.inv.filter((x: any) => !x.player && ['Bad Knife', 'Rope'].includes(x.data.name)).map((x: any) => x.qty).sort()).toEqual([1, 2])
  expect(after.players.reduce((t: number, x: any) => t + x.cp, 0) - s.players.reduce((t: number, x: any) => t + x.cp, 0)).toBe(1001); expect(n).toBeGreaterThan(0)
  expect(JSON.stringify(await see(p))).not.toContain('Hoard'); await dm('delpack', { id: 'k1' }); expect((await see()).packs).toEqual([]); await dm('delplayer', { player: p.id })
})
test('the DM clears the log and exports a whole fight', async () => {
  const fight = (a: object = {}, code = L.dm) => L.call('dnd_fight', { code, a })
  await dm('end', { clear: true })
  let s = await dm('player', { name: 'Elm', max_hp: 30 }); const p = s.players.find((x: any) => x.name === 'Elm')
  await dm('say', { text: 'Before the fight' }); await dm('foes', { list: [{ name: 'Wolf', max_hp: 10 }, { name: 'Bear', max_hp: 30 }] }); await dm('gather', { ids: [p.id] }); s = await see()
  const id = (n: string) => s.foes.find((f: any) => f.name === n).id, wolf = id('Wolf'), bear = id('Bear')
  await dm('goto', { id: s.foes.find((f: any) => f.player_id === p.id).id })
  await L.call('dnd_hit', { code: p.code, a: { hits: [{ id: wolf, by: 12 }], what: 'Axe' } })
  await dm('goto', { id: bear }); await dm('hp', { player: p.id, by: -4 })
  await dm('hp', { foe: bear, by: -9 }); await dm('sethp', { foe: bear, undo: true, hp: 30 })
  // clearing hides lines from the DM's panel only, and can be taken back
  s = await see(); const top = s.log[0].id, was = s.cleared; s = await dm('clearlog'); expect(s.cleared).toBe(top); expect(s.log[0].id).toBe(top)
  expect((await dm('clearlog', { to: was })).cleared).toBe(was); await dm('clearlog')
  await expect(as(p, 'clearlog')).rejects.toThrow(/Only the DM/); await expect(fight({}, p.code)).rejects.toThrow(/Only the DM/); expect(await see(p)).not.toHaveProperty('cleared')
  const going = fightNote(await see(), (await fight()).lines).text
  expect(going).toContain('still going'); expect(going).toContain('| Elm | 12 | 12 | 0 | 4 | 26 of 30 HP |'); expect(going).toContain('| Wolf | 12 | Down |')
  await dm('end', { clear: true }); s = await see(); const end = s.log[0].id
  await dm('say', { text: 'After the fight' })
  const { lines } = await fight(); expect((await fight({ log: end })).lines).toEqual(lines); expect(lines.at(-1).id).toBe(end)
  const { name, text } = fightNote(await see(), lines, new Map([[p.id, 'Spell slots: none']]))
  expect(name).toMatch(/^Fight \d{4}-\d\d-\d\d \d\d\.\d\d\.md$/)
  for (const x of ['## Players', '| Elm | 12 | 12 | 0 | 4 | 26 of 30 HP |', '| Wolf | 12 | Down |', '| Bear | 0 | 30 of 30 HP |', '### Round 1', '**Elm’s turn**', '**Bear’s turn**', '- Elm took 4 damage.', '- **Elm**: Spell slots: none']) expect(text).toContain(x)
  for (const x of ['Before the fight', 'After the fight', 'took 9 damage', 'it is your turn']) expect(text).not.toContain(x)
  // an earlier fight can still be exported after another one
  await dm('gather'); await dm('end', { clear: true }); expect((await fight({ log: end })).lines).toEqual(lines); expect((await fight()).lines.at(-1).id).toBeGreaterThan(end)
  await dm('delplayer', { player: p.id })
})
test('a fight note keeps odd names from turning into formatting', () => {
  const s: any = { campaign: 'A "b"', round: 2, now: '2026-01-02T03:04:00Z', players: [], foes: [{ id: 'x', kind: 'monster', name: 'A|b *c*', hp: 3, max_hp: 5 }], library: [] }
  const { text } = fightNote(s, []); expect(text).toContain('| A\\|b \\*c\\* | 0 | 3 of 5 HP |'); expect(text).toContain('campaign: "A \\"b\\""'); expect(text).toContain('Nothing was recorded.')
})
