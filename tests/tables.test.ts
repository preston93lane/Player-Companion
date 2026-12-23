import { expect, test } from 'vitest'
import { readTables } from '../src/live/DmLoot'
import { takeOver } from '../src/live/Mine'
import { autofill } from '../src/rules/choices'
import { blank } from '../src/rules/character'
import { slots } from '../src/rules/engine'
import type { Player } from '../src/live/types'
import { arrayFor } from './helpers'
test('the DM Screen loot tables are read as data, never run', () => {
  const t = readTables('// note\nconst LOOT = {\n  pocket: [\n    "A coin: old",\n    "Two, dice",\n  ],\n  salvage: ["x"],\n};\n')
  expect(t).toEqual({ pocket: ['A coin: old', 'Two, dice'], salvage: ['x'] })
})
test('trackers from a paper sheet move onto the full sheet once', () => {
  const c = autofill({ ...blank(), id: 't', name: 'T', classId: 'bard', level: 5, species: 'halfling', background: 'criminal', base: arrayFor('bard') })
  const me = { used: { own: [{ n: 'Level 1 spell slots', max: 4, u: 3, rest: 'long' }, { n: 'Wand of Fog', max: 3, u: 1, rest: 'long' }] } } as unknown as Player
  expect(slots(c)[0].n).toBe(4)
  expect(takeOver(c, me)).toEqual({ 'slot:1': 3, own: [{ n: 'Wand of Fog', max: 3, u: 1, rest: 'long' }] })
  expect(takeOver(c, { used: { own: [] } } as unknown as Player)).toBeNull()
})
test('a spreadsheet type that names a rulebook weapon or armor brings its numbers', async () => {
  const { readItems } = await import('../src/live/csv')
  const l = readItems('Name,Type,Hidden until revealed (DM)\nOld Blade,longsword,secret\nCoat,breastplate,\nHorn,trophy,\nAxe,battleaxe,\nSash,wondrous item,\n')
  expect(l.map(i => [i.data.kind, i.data.base])).toEqual([['weapon', 'longsword'], ['armor', 'breastplate'], ['gear', undefined], ['weapon', 'battleaxe'], ['wondrous', undefined]])
  expect(JSON.stringify(l[0].data)).not.toContain('secret')
})
