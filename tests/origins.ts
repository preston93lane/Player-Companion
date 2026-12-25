import { expect, it } from 'vitest'
import { blank } from '../src/rules/character'
import { autofill, choices, status } from '../src/rules/choices'
import { BACKGROUND, SPECIES } from '../src/rules/data'
import { ALL_BACKGROUNDS, ALL_SPECIES, arrayFor } from './helpers'
// Every pair with the Player's Handbook on one side, and one in four of the pairs where both come from other books.
const pairs = (species: string) => { const s = ALL_SPECIES.indexOf(species); return ALL_BACKGROUNDS.filter((b, i) => !SPECIES.get(species)!.book || !BACKGROUND.get(b)!.book || (i + s) % 4 === 0) }
export const originsWork = (half: 0 | 1) => it.each(ALL_SPECIES.filter((_, i) => i % 2 === half))('%s with the backgrounds', species => {
  for (const background of pairs(species)) for (const classId of ['wizard', 'fighter']) {
    const c = autofill({ ...blank(), id: 't', name: 'Test', classId, level: 5, species, background, base: arrayFor(classId) })
    expect(choices(c).filter(q => status(c, q) === 'todo').map(q => q.key), `${species} ${background} ${classId}`).toEqual([])
  }
})
