import { expect, it } from 'vitest'
import items from '../src/live/data/items.json'
import { coatAfter, coatOf, coatOn, dosesLeft, takesCoat } from '../src/live/magic'
import { afterRest } from '../src/live/Play'
import type { Item } from '../src/live/types'

const poison = (items as Item[]).find(i => i.id === 'poison-basic')!, by = (base: string) => ({ name: base, kind: 'weapon', base })
it('Basic Poison is a coating by its own words, and nothing else in the rulebook is mistaken for one', () => {
  expect(coatOf(poison)).toEqual({ dice: '1d4', type: 'poison', edged: true })
  expect((items as Item[]).filter(coatOf).map(i => i.id)).toEqual(['poison-basic'])
})
it('poison needs an edge or a point, and an oil the DM made does not', () => {
  expect([takesCoat(coatOf(poison)!, by('dagger')), takesCoat(coatOf(poison)!, by('club')), takesCoat({ dice: '1d4', type: 'fire' }, by('club')), takesCoat({ dice: '1d4', type: 'fire' }, { name: 'Rope', kind: 'gear' })]).toEqual([true, false, true, false])
})
it('one hit uses a coating up, unless it is good for more', () => {
  const k = { name: 'Oil', dice: '1d4', type: 'fire' }
  expect(coatAfter(k)).toBeNull(); expect(JSON.parse(coatAfter({ ...k, hits: 3 })!)).toEqual({ ...k, hits: 2 }); expect(coatAfter({ ...k, hits: 1 })).toBeNull(); expect(JSON.parse(coatAfter({ ...k, lasts: true })!).lasts).toBe(true)
})
it('only the coated weapon carries it, and broken data is ignored', () => {
  const used = { 'coat:a': JSON.stringify({ name: 'Oil', dice: '1d4', type: 'fire' }), 'coat:c': '{' }
  expect([coatOn({ id: 'a' }, used)?.name, coatOn({ id: 'b' }, used), coatOn({ id: 'c' }, used)]).toEqual(['Oil', null, null])
})
it('counts what is left across several mushrooms, one of them opened', () => {
  const h = { id: 'm', qty: 3, data: { name: 'M', kind: 'gear', fx: { coat: { dice: '1d4', type: 'fire', doses: 3 } } } } as never
  expect([dosesLeft(h, {}), dosesLeft(h, { 'dose:m': 2 })]).toEqual([9, 7])
})
it('any rest wears a coating off, and an opened vial stays opened', () => {
  for (const long of [true, false]) expect(afterRest({ 'coat:a': '{}', 'dose:m': 1 }, null, long)).toEqual({ 'dose:m': 1 })
})
