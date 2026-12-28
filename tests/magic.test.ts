import { expect, it } from 'vitest'
import { equipped } from '../src/live/items'
import { afterRest } from '../src/live/Play'
import { swapAfter, swapped } from '../src/live/magic'
import { readDice } from '../src/live/Roller'

it('a changing damage die follows its rule', () => {
  expect([swapAfter('hit', false, true, 12), swapAfter('hit', true, false, 4), swapAfter('miss', false, false, 4), swapAfter('nat1', false, false, 1), swapAfter('nat20', true, true, 20), swapAfter('attack', true, false, 3)]).toEqual([true, true, true, true, false, false])
  expect([swapAfter('hitmiss', false, true, 12), swapAfter('hitmiss', true, false, 2)]).toEqual([true, false])
})
it('the other die is used while it is in force', () => {
  const h = { id: 'x', data: { name: 'S', kind: 'weapon', dice: '1d5', swap: { dice: '1d7', on: 'hit' } } } as never
  expect(swapped([h], {})[0].data.dice).toBe('1d5'); expect(swapped([h], { 'swap:x': true })[0].data.dice).toBe('1d7')
})
it('remembers how a versatile weapon is held', () => {
  const h = { id: 'x', worn: true, data: { name: 'Quarterstaff', kind: 'weapon', base: 'quarterstaff' } } as never
  expect(equipped(swapped([h], {}))[0]).not.toHaveProperty('grip'); expect(equipped(swapped([h], { 'grip:x': 1 }))[0]).toMatchObject({ id: 'quarterstaff', grip: 1 })
  expect(afterRest({ 'grip:x': 1, 'slot:1': 2 }, null, true)).toEqual({ 'grip:x': 1 })
})
it('reads odd dice', () => expect(readDice('2d7 + 1 slashing')).toMatchObject({ dice: [7, 7], flat: 1 }))
