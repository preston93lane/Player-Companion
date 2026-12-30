import { expect, it } from 'vitest'
import { training } from '../src/rules/engine'
import { blank, type Character } from '../src/rules/character'
import { autofill } from '../src/rules/choices'
import { arrayFor } from './helpers'

const make = (classId: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'human', background: 'sage', ...over } as Character)

it('a fighter sees all armor, all weapons and each mastery they picked', () => {
  const c = make('fighter', 4), t = training(c), picks = Object.keys(c.picks).filter(k => k.startsWith('mastery:')).flatMap(k => c.picks[k])
  expect(t.armor).toEqual(['Light armor', 'Medium armor', 'Heavy armor', 'Shields']); expect(t.noArmor).toEqual([]); expect(t.weapons).toEqual(['Simple weapons', 'Martial weapons'])
  expect(t.masteries.map(w => w.id).sort()).toEqual([...picks].sort()); expect(t.masteries.length).toBe(4)
})
it('a wizard has no armor training and no masteries', () => {
  const t = training(make('wizard', 4)); expect(t.armor).toEqual([]); expect(t.noArmor.length).toBe(4); expect(t.weapons).toEqual(['Simple weapons']); expect(t.masteries).toEqual([])
})
it('a rogue’s martial weapons are named one by one', () => {
  const t = training(make('rogue', 1)); expect(t.weapons).toEqual(expect.arrayContaining(['Simple weapons', 'Rapier', 'Scimitar', 'Shortsword'])); expect(t.weapons).not.toContain('Greatsword'); expect(t.tools).toContain("Thieves' Tools"); expect(new Set(t.tools).size).toBe(t.tools.length)
})
it('training from a subclass or a feat counts', () => {
  const c = make('wizard', 4); c.picks['asi:4'] = ['lightly-armored']; expect(training(c).armor).toEqual(['Light armor', 'Shields'])
})
