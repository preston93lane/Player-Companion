import { expect, test } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill } from '../src/rules/choices'
import { mod, save, skill } from '../src/rules/engine'
import { checks } from '../src/live/checks'
import { numbers } from '../src/live/PcSheet'
import { dressed } from '../src/live/Player'
import { afterRest } from '../src/live/Play'
import type { Held } from '../src/live/types'
import { arrayFor } from './helpers'

const make = (classId: string, level: number, species = 'orc') => autofill({ ...blank(), id: 't', name: 'Test', classId, level, species, background: 'soldier', base: arrayFor(classId) })
const get = (c: Character | null, id: string, conditions: string[] = [], sc?: Record<string, number>) => checks(c, { conditions, extra: sc && { sc } }).find(x => x.id === id)!
test('every skill, save and check is there with the sheet’s own bonus', () => {
  const c = make('fighter', 5), l = checks(c, { conditions: [] }); expect(l).toHaveLength(18 + 6 + 6)
  for (const x of l.filter(x => x.kind === 'skill')) expect(x.hit).toBe(skill(c, x.id.slice(6)).value)
  for (const a of ['str', 'dex', 'wis'] as const) expect(get(c, 'save:' + a).hit).toBe(save(c, a).value)
})
test('advantage and disadvantage start in the right place', () => {
  const b = make('barbarian', 5); expect(get(b, 'save:dex').adv).toBe(1); expect(get(b, 'save:dex', ['restrained']).adv).toBe(0); expect(get(b, 'skill:perception', ['poisoned']).adv).toBe(-1)
  expect(get(b, 'save:con', ['poisoned']).adv).toBe(0); expect(get(b, 'save:str', ['stunned']).note).toMatch(/fail this save/)
})
test('class features that change checks', () => {
  const r = checks(make('rogue', 7), { conditions: [] }); expect(r.filter(x => x.floor).every(x => x.trained && x.kind === 'skill')).toBe(true); expect(r.some(x => x.floor === 10)).toBe(true)
  const bard = make('bard', 5), fighter = { ...bard, classId: 'fighter' }; expect(get(bard, 'check:int').hit).toBe(get(fighter, 'check:int').hit)   // Jack of All Trades is for skills only
  const untrained = checks(bard, { conditions: [] }).filter(x => x.kind === 'skill' && !x.trained); expect(untrained.length).toBeGreaterThan(0); for (const x of untrained) expect(x.hit - get(fighter, x.id).hit).toBe(1)
})
test('a paper sheet only knows the ability scores', () => {
  expect(get(null, 'skill:stealth', [], { dex: 16 }).hit).toBe(3); expect(get(null, 'skill:stealth').hit).toBe(0); expect(get(null, 'save:dex', [], { dex: 16 }).note).toMatch(/proficiency/)
})
test('Heroic Inspiration outlasts a rest, and humans wake up with it', () => {
  expect(afterRest({ insp: true, 'slot:1': 1 }, null, true)).toEqual({ insp: true }); expect(afterRest({ insp: true }, null, false).insp).toBe(true)
  expect(afterRest({}, make('fighter', 1, 'human'), true).insp).toBe(true); expect(afterRest({}, make('fighter', 1), true).insp).toBeUndefined()
})
test('the DM’s ability row shows the same saves the player rolls', () => {
  const x = (extra = {}) => ({ id: 'p', name: 'Test', line: '', hp: 1, max_hp: 1, temp: 0, conditions: [], extra }), c = make('fighter', 5), worn = dressed(c, [{ id: 'h', player: 'p', qty: 1, worn: true, data: { name: 'Cloak', kind: 'wondrous', saves: 1 } } as unknown as Held])
  for (const who of [c, worn]) for (const [id, , sv] of numbers(x(), who).sc) expect(sv).toBe(get(who, 'save:' + id).hit)
  const at = (who: Character, id: string) => numbers(x(), who).sc.find(([k]) => k === id)!
  expect(at(c, 'str')[2]).toBe(mod(at(c, 'str')[1]!) + 3); expect(at(c, 'dex')[2]).toBe(mod(at(c, 'dex')[1]!)); expect(at(worn, 'dex')[2]).toBe(at(c, 'dex')[2]! + 1)
  expect(numbers(x({ sc: { str: 16 } }), null).sc[0]).toEqual(['str', 16, undefined])   // the DM’s notes don’t say who has proficiency
})
