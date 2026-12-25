// Backgrounds and species that are not in the SRD, as our own short summaries. Do not paste book text into this file.
import type { Background, Species } from './data'
import type { Ab, Pack } from './meta'
import { BOOK_PASTS, BOOK_SPECIES, BOOK_SPECIES_LINE, type Past } from './books/more-origins'
const w = (s: string) => s.split(' ')
/** id, name, abilities, feat, skills, tool, one line, items that count as gear, everything else, gold */
const PASTS: Past[] = [
  ['artisan', 'Artisan', 'str dex int', 'crafter', 'investigation persuasion', '', 'You learned a craft and sold what you made.', '', 'artisan’s tools, 2 pouches, traveler’s clothes', 32],
  ['charlatan', 'Charlatan', 'dex con cha', 'skilled', 'deception sleight-of-hand', 'Forgery Kit', 'You lived off other people’s trust.', '', 'forgery kit, costume, fine clothes', 15],
  ['entertainer', 'Entertainer', 'str dex cha', 'musician', 'acrobatics performance', '', 'You performed for crowds.', '', 'instrument, 2 costumes, mirror, perfume, traveler’s clothes', 11],
  ['farmer', 'Farmer', 'str con wis', 'tough', 'animal-handling nature', 'Carpenter’s Tools', 'You worked the land.', 'sickle', 'carpenter’s tools, healer’s kit, iron pot, shovel, traveler’s clothes', 30],
  ['guard', 'Guard', 'str int wis', 'alert', 'athletics perception', 'Gaming Set', 'You kept watch over a place or its people.', 'spear light-crossbow', '20 bolts, gaming set, hooded lantern, manacles, quiver, traveler’s clothes', 12],
  ['guide', 'Guide', 'dex con wis', 'magic-initiate', 'stealth survival', 'Cartographer’s Tools', 'You grew up outdoors and led others through the wild.', 'shortbow', '20 arrows, cartographer’s tools, bedroll, quiver, tent, traveler’s clothes', 3],
  ['hermit', 'Hermit', 'con wis cha', 'healer', 'medicine religion', 'Herbalism Kit', 'You lived alone and had time to think.', 'quarterstaff', 'herbalism kit, bedroll, philosophy book, lamp, 3 flasks of oil, traveler’s clothes', 16],
  ['merchant', 'Merchant', 'con int cha', 'lucky', 'animal-handling persuasion', 'Navigator’s Tools', 'You bought, sold and travelled the trade roads.', '', 'navigator’s tools, 2 pouches, traveler’s clothes', 22],
  ['noble', 'Noble', 'str int cha', 'skilled', 'history persuasion', 'Gaming Set', 'You were raised with wealth and expectations.', '', 'gaming set, fine clothes, perfume', 29],
  ['sailor', 'Sailor', 'str dex wis', 'tavern-brawler', 'acrobatics perception', 'Navigator’s Tools', 'You lived on the water.', 'dagger', 'navigator’s tools, rope, traveler’s clothes', 20],
  ['scribe', 'Scribe', 'dex int wis', 'skilled', 'investigation perception', 'Calligrapher’s Supplies', 'You copied and kept the written word.', '', 'calligrapher’s supplies, fine clothes, lamp, 3 flasks of oil, 12 sheets of parchment', 23],
  ['wayfarer', 'Wayfarer', 'dex wis cha', 'lucky', 'insight stealth', 'Thieves’ Tools', 'You grew up on the streets and got by.', 'dagger', '2 daggers, thieves’ tools, gaming set, bedroll, 2 pouches, traveler’s clothes', 16],
]
PASTS.push(...BOOK_PASTS)
export const MORE_BACKGROUNDS: Background[] = PASTS.map(([id, name, ab, feat, skills, tool, , , , , book]) => ({ id, name, abilities: w(ab) as Ab[], feat, skills: skills ? w(skills) : [], tool, book }))
export const MORE_BG_LINE: Record<string, string> = Object.fromEntries(PASTS.map(p => [p[0], p[6]]))
export const MORE_BG_PACKS: Record<string, Pack> = Object.fromEntries(PASTS.map(p => [p[0], { name: '', ids: p[7] ? w(p[7]) : [], also: p[8].replace(/’/g, "'"), gp: p[9] }]))
/** Which list Magic Initiate draws from, for the backgrounds that come with it. */
export const BG_MAGIC: Record<string, string> = { acolyte: 'cleric', sage: 'wizard', guide: 'druid', 'genie-touched': 'wizard', 'moonwell-pilgrim': 'druid', 'astral-drifter': 'cleric' }

const t = (id: string, name: string, text: string, level = 1) => ({ id, name, text, level })
export const MORE_SPECIES: Species[] = [ ...BOOK_SPECIES,
  { id: 'aasimar', name: 'Aasimar', speed: 30, lineages: [], traits: [
    t('celestial-resistance', 'Celestial Resistance', 'You have Resistance to Necrotic damage and Radiant damage.'),
    t('darkvision-60', 'Darkvision (60 ft.)', 'You have Darkvision with a range of 60 feet.'),
    t('healing-hands', 'Healing Hands', 'As a Magic action, touch a creature and roll a number of d4s equal to your Proficiency Bonus. It regains that many Hit Points. Once per long rest.'),
    t('light-bearer', 'Light Bearer', 'You know the Light cantrip. Charisma powers it.'),
    t('celestial-revelation', 'Celestial Revelation', 'As a Bonus Action, you change for 1 minute, or until you end it. Once on each of your turns while changed, you can deal more damage to one target you hit or damage with a spell. The extra damage equals your Proficiency Bonus. It is Necrotic for Necrotic Shroud and Radiant for the other two. Pick one each time you change:\n**Heavenly Wings.** You can fly at your Speed.\n**Inner Radiance.** You shed Bright Light for 10 feet and Dim Light for 10 feet more. At the end of each of your turns, each creature within 10 feet of you takes Radiant damage equal to your Proficiency Bonus.\n**Necrotic Shroud.** Creatures within 10 feet other than your allies make a Charisma save against 8 plus your Charisma modifier plus your Proficiency Bonus. Those that fail are Frightened of you until the end of your next turn.\nOnce per long rest.', 3),
  ] },
]
export const MORE_SPECIES_LINE: Record<string, string> = { ...BOOK_SPECIES_LINE, aasimar: 'Touched by the heavens. Heals with a touch and can sprout wings of light.' }
