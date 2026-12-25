// Every subclass from the Player's Handbook and the other books that isn't in the SRD, in one list the rest of the app reads.
import type { ClassData } from '../data'
import type { Ab } from '../meta'
import { asClass, slugify, type Book, type Power } from './kit'
import { PHB_MARTIAL } from './phb-martial'
import { PHB_MAGIC } from './phb-magic'
import { ARTIFICERS } from './artificer'
import { FAERUN } from './faerun'
import { OLDER_ARCANE } from './older-arcane'
import { OLDER_DIVINE } from './older-divine'
import { OLDER_MARTIAL } from './older-martial'
import { FR } from './feats'
export const OLDER = [...OLDER_MARTIAL, ...OLDER_DIVINE, ...OLDER_ARCANE]
export const BOOKS: Book[] = [...PHB_MARTIAL, ...PHB_MAGIC, ...ARTIFICERS, ...FAERUN, ...OLDER]
/** Which book a subclass is from, for the ones outside the Player's Handbook and the Artificer's own book. */
export const SUB_BOOK: Record<string, string> = Object.fromEntries([...FAERUN.map(b => [b.id, FR]), ...OLDER.map(b => [b.id, b.book])])
export const BOOK = new Map(BOOKS.map(b => [b.id, b]))
const built = BOOKS.map(b => ({ cls: b.cls, sub: asClass(b) }))
export const bookSubs = (cls: string): ClassData['subclass'][] => built.filter(x => x.cls === cls).map(x => x.sub)
export const POWER = new Map<string, Power>(BOOKS.flatMap(b => b.powers.map(f => [`${b.id}_${slugify(f.name)}`, f] as const)))
export const BOOK_GIST: Record<string, string> = Object.fromEntries([...POWER].map(([id, f]) => [id, f.line]))
/** The spells, cantrips and slots of a class that borrows a little wizardry, such as the Eldritch Knight. */
const PREPARED = [3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13]
export const borrowed = (L: number) => L < 3 ? { cantrips: 0, prepared: 0, slots: [0, 0, 0, 0] }
  : { cantrips: L >= 10 ? 3 : 2, prepared: PREPARED[L - 3], slots: L >= 19 ? [4, 3, 3, 1] : L >= 16 ? [4, 3, 3, 0] : L >= 13 ? [4, 3, 2, 0] : L >= 10 ? [4, 3, 0, 0] : L >= 7 ? [4, 2, 0, 0] : L >= 4 ? [3, 0, 0, 0] : [2, 0, 0, 0] }
export const borrows = (sub?: string): Ab | undefined => BOOK.get(sub ?? '')?.casts
/** Wizards who add free spells of their own school to their book. */
export const SAVANT: Record<string, string> = { evoker: 'evocation', abjurer: 'abjuration', diviner: 'divination', illusionist: 'illusion' }
