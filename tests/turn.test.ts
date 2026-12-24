import { expect, test } from 'vitest'
import { blank } from '../src/rules/character'
import { autofill } from '../src/rules/choices'
import { attacked, attacksLeft, attacksPer, spent } from '../src/live/turn'
import { arrayFor } from './helpers'

const per = (classId: string, level: number) => attacksPer(autofill({ ...blank(), id: 't', name: 'Test', classId, level, species: 'orc', background: 'soldier', base: arrayFor(classId) }))
test('attacks in one Attack action', () => {
  expect([1, 5, 11, 20].map(l => per('fighter', l))).toEqual([1, 2, 3, 4])
  expect([per('barbarian', 5), per('monk', 5), per('paladin', 5), per('ranger', 5), per('rogue', 5), per('wizard', 20)]).toEqual([2, 2, 2, 2, 1, 1])
})
test('Extra Attack uses one action, and only an attack can be finished', () => {
  const one = attacked({ move: 10 }, 2); expect(one).toEqual({ move: 10, action: true, atk: 1 }); expect(attacksLeft(one, 2)).toBe(1)
  const two = attacked(one, 2); expect(attacksLeft(two, 2)).toBe(0); expect(attacksLeft(attacked(two, 2), 2)).toBe(0)
  expect(attacksLeft(spent({}, 'action'), 2)).toBe(0); expect(attacksLeft(attacked({}, 2, { spell: true }), 2)).toBe(0)
})
test('Action Surge gives the action back with all its attacks', () => {
  const again = spent(attacked(attacked({ bonus: true }, 2), 2), 'action', false); expect(again).toEqual({ bonus: true, action: false })
  expect(attacksLeft(attacked(again, 2), 2)).toBe(1)
})
test('bonus and reaction attacks', () => {
  expect(attacked({}, 1, { with: 'bonus' })).toEqual({ bonus: true, action: true, atk: 1 })
  expect(attacked({ action: true, atk: 1 }, 2, { off: true })).toEqual({ action: true, atk: 1, reaction: true })
  expect(attacked({}, 2, { with: 'reaction' })).toEqual({ reaction: true })
})
