import { expect, test } from 'vitest'
import { blank } from '../src/rules/character'
import { autofill } from '../src/rules/choices'
import { BASICS } from '../src/live/basics'
import { checks } from '../src/live/checks'
import { attacked, attacksLeft, attacksPer, dashes, did, lasting, spent, undo, unready } from '../src/live/turn'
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
test('what a menu pick does to the turn', () => {
  const t = did(did({ move: 10 }, 'action', 'dodge'), 'bonus', 'dash'); expect(t).toMatchObject({ action: true, bonus: true, on: ['dodge:action', 'dash:bonus'] }); expect(dashes(t)).toBe(1)
  expect(lasting(t, false).map(x => x[0])).toEqual(['Dodging']); const back = undo(t, 'action'); expect(back.action).toBe(false); expect(dashes(back)).toBe(1); expect(lasting(back, true)).toEqual([])
  expect(dashes(did(spent(did({}, 'action', 'dash'), 'action', false), 'action', 'dash'))).toBe(2)
})
test('disengaging only lasts for your own turn, and a readied action goes when it is used or taken back', () => {
  const t = did({}, 'action', 'disengage'); expect(lasting(t, true)).toHaveLength(1); expect(lasting(t, false)).toHaveLength(0)
  const r = { ...did({}, 'action', 'ready'), ready: 'When it moves, I shoot' }; expect(lasting(r, false)).toEqual([['Readied', 'When it moves, I shoot']])
  for (const x of [unready(r), undo(r, 'action')]) { expect(lasting(x, false)).toEqual([]); expect(x.ready).toBeUndefined() }
  expect(unready(r).action).toBe(true); expect(attacked({}, 2, { with: 'offhand' })).toEqual({ bonus: true })
})
test('the basic actions only ask for skills that exist', () => {
  const all = checks(null, { conditions: [] }).map(x => x.id); for (const b of BASICS) for (const x of b.checks ?? []) expect(all).toContain(x)
})
