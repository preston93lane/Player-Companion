import { expect, it } from 'vitest'
import { boons, boost, spendBoons } from '../src/live/boons'
import { healed } from '../src/live/HitDice'

const me = { id: 'm', conditions: [] as string[], used: { 'buff:bless': 'c|Cleo|d4', 'buff:help': 'f|Finn|', 'buff:bardic': 'f|Finn|d8' } }
const caster = (on: boolean) => [{ id: 'c', conditions: on ? ['concentrating'] : [] }]

it('a spell lasts only while its caster concentrates', () => {
  expect(boons(me, caster(true)).map(b => b.kind)).toEqual(['bardic', 'bless', 'help'])
  expect(boons(me, caster(false)).map(b => b.kind)).toEqual(['bardic', 'help'])
})
it('puts the right dice and Advantage on each roll', () => {
  const l = boons(me, caster(true)), look = (k: 'attack' | 'save' | 'check') => { const b = boost(l, k, { conditions: [] }); return [b.adv, b.auto.map(x => x.label), b.offer.map(x => x.dice)] }
  expect(look('attack')).toEqual([true, ['Bless'], ['1d8']])
  expect(look('save')).toEqual([false, ['Bless'], ['1d8']])
  expect(look('check')).toEqual([true, [], ['1d8']])
  expect(spendBoons(l, 'attack', [{ label: 'Bardic Inspiration' }])).toEqual({ 'buff:bardic': null, 'buff:help': null })
  expect(spendBoons(l, 'save', [{ label: 'Bless' }])).toEqual({})
})
it('each Hit Die heals at least 1', () => { expect(healed([5, 1], 2)).toBe(10); expect(healed([1, 1], -3)).toBe(2) })
