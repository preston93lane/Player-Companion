import { expect, it } from 'vitest'
import { blank } from '../src/rules/character'
import { autofill, choices, status } from '../src/rules/choices'
import { ALL_BACKGROUNDS, ALL_SPECIES, arrayFor } from './helpers'
export const originsWork = (half: 0 | 1) => it.each(ALL_SPECIES.filter((_, i) => i % 2 === half))('%s with every background', species => {
  for (const background of ALL_BACKGROUNDS) for (const classId of ['wizard', 'fighter']) {
    const c = autofill({ ...blank(), id: 't', name: 'Test', classId, level: 5, species, background, base: arrayFor(classId) })
    expect(choices(c).filter(q => status(c, q) === 'todo').map(q => q.key), `${species} ${background} ${classId}`).toEqual([])
  }
})
