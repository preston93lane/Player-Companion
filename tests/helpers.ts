import type { Scores } from '../src/rules/character'
import { D } from '../src/rules/data'
import { ABILITIES, CLASS } from '../src/rules/meta'
export const arrayFor = (id: string) => Object.fromEntries(ABILITIES.map((a, i) => [a.id, CLASS[id].array[i]])) as Scores
export const ALL_SPECIES = D.species.map(s => s.id), ALL_BACKGROUNDS = D.backgrounds.map(b => b.id)
