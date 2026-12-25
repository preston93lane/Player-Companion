import { boost, startAt } from '../src/live/boons'
import { expect, it } from 'vitest'
import { autofill } from '../src/rules/choices'
import { blank } from '../src/rules/character'
import { attacks } from '../src/rules/engine'
import { asExtra, mark, owed, vexed } from '../src/live/mastery'
import { arrayFor } from './helpers'

const c = autofill({ ...blank(), id: 't', name: 'T', classId: 'fighter', level: 4, species: 'orc', background: 'soldier', base: arrayFor('fighter') })
c.gear = { ...c.gear, equipped: [{ id: 'shortsword', name: 'Shortsword' }, { id: 'scimitar', name: 'Scimitar' }] }
const [sword, scim] = attacks(c)
sword.mastery = 'Vex'; scim.mastery = 'Nick'
const after = (first: typeof sword) => mark({ action: true, atk: 1 }, `light.${first.key}:action`)

it('the other Light weapon is owed an attack, free with Nick, whichever went first', () => {
  expect(owed(c, [sword, scim], after(sword)).map(x => [x.a.name, x.nick])).toEqual([['Scimitar', true]])
  expect(asExtra(c, [sword, scim], after(scim), sword, 1)).toBe('nick')
  expect(asExtra(c, [sword, scim], after(sword), sword, 1)).toBeUndefined()
  expect(owed(c, [sword, scim], mark(after(sword), 'extra:action'))).toEqual([])
})
it('without Nick it takes the bonus action', () => {
  const plain = [{ ...sword, mastery: undefined }, { ...scim, mastery: undefined }]
  expect(asExtra(c, plain, after(sword), plain[1], 1)).toBe('offhand')
  expect(owed(c, plain, { ...after(sword), bonus: true })).toEqual([])
})
it('Vex lasts to the end of the next turn', () => {
  expect(vexed('2|g|Goblin', true, 3)?.name).toBe('Goblin'); expect(vexed('2|g|Goblin', true, 4)).toBeUndefined(); expect(vexed('2|g|Goblin', false, 1)).toBeUndefined()
})

it('conditions give an attack Disadvantage, and it cancels against Advantage', () => {
  expect(startAt(boost([], 'attack', { conditions: ['poisoned'] }))).toBe(-1)
  expect(startAt(boost([], 'attack', { conditions: ['prone'] }), true)).toBe(0)
  expect(startAt(boost([], 'attack', { conditions: ['invisible'] }))).toBe(1)
  expect(boost([], 'check', { conditions: ['prone'] }).dis).toBe(false)
})
