import { beforeAll, expect, test } from 'vitest'
import { localDb } from '../dev/localdb'
import { inBag, onShelf } from '../src/live/DmItem'
import type { DmProps } from '../src/live/Dm'
import type { State } from '../src/live/types'

let s: State, p: DmProps
const act = async (name: string, a: object = {}) => { try { s = await call(name, a); return true } catch { return false } }
let call: (name: string, a: object) => Promise<State>
const own = async (name: string) => { const had = new Set(s.library!.map(l => l.id)); await act('saveitem', { data: { name, kind: 'weapon' }, dm: { rules: 'Mine' } }); return s.library!.find(l => !had.has(l.id))!.id }
beforeAll(async () => {
  const t = await localDb(); call = (name, a) => t.call('dnd_act', { code: t.dm, act: name, a, lib: -1 }); p = { act, now: () => s } as unknown as DmProps
  await act('player', { name: 'Rook' }); await act('shop', { name: 'Forge' })
})
test('editing a rulebook item on a shelf swaps it in at the same price, count and visibility', async () => {
  const shop = s.shops[0].id; await act('stock', { shop, items: [{ data: { name: 'Mace', kind: 'weapon' }, price: 500, qty: 3, hidden: true }, { data: { name: 'Club', kind: 'weapon' }, price: 10, qty: null }] })
  const id = await own('Heavy mace'); expect(await onShelf(p, shop, s.shops[0].stock.find(k => k.data.name === 'Mace')!)(id)).toBe(true)
  expect(s.shops[0].stock).toHaveLength(2); expect(s.shops[0].stock.find(k => k.item === id)).toMatchObject({ price: 500, qty: 3, hidden: true, data: { name: 'Heavy mace' } })
})
test('a name the shelf already has leaves the old item where it was', async () => {
  const shop = s.shops[0].id, id = await own('Heavy mace'); expect(await onShelf(p, shop, s.shops[0].stock.find(k => k.data.name === 'Club')!)(id)).toBe(false)
  expect(s.shops[0].stock.find(k => k.data.name === 'Club')).toMatchObject({ price: 10, qty: null, hidden: false }); expect(s.shops[0].stock).toHaveLength(2)
})
test('editing a rulebook item in a bag keeps it equipped, attuned and noted', async () => {
  const player = s.players[0].id; await act('add', { player, data: { name: 'Ring', kind: 'ring', att: true }, qty: 2 }); const was = s.inv[0]
  await act('item', { inv: was.id, worn: true, attuned: true, note: 'From the crypt' }); const id = await own('Odd ring')
  expect(await inBag(p, was)(id)).toBe(true); expect(s.inv).toHaveLength(1); expect(s.inv[0]).toMatchObject({ item: id, player, qty: 2, worn: true, attuned: true, note: 'From the crypt' })
})
