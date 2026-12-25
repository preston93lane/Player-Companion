// Backgrounds and species from the newer books, as our own short summaries. Do not paste book text into this file.
import { OLDER_KIT, OLDER_SPECIES, OLDER_SPECIES_LINE } from './older-species'
import { OLDER_PASTS } from './older-pasts'
import type { Species } from '../data'
import { AB, EB, FR, LW } from './feats'
/** Same shape as the backgrounds in origins.ts, with the book first. An empty tool asks the player to pick a craft or an instrument. */
export type Past = [string, string, string, string, string, string, string, string, string, number, string?]
const from = (book: string, l: Past[]): Past[] => l.map(p => [...p.slice(0, 10), book] as unknown as Past)
export const BOOK_PASTS: Past[] = [ ...OLDER_PASTS,
  ...from(FR, [
    ['chondathan-freebooter', 'Chondathan Freebooter', 'str dex wis', 'skilled', 'athletics sleight-of-hand', 'Weaver’s Tools', 'You sailed for coin and loot.', 'dagger', 'weaver’s tools, backpack, ball bearings, basket, bedroll, bucket, 3 days of rations, rope, signal whistle, traveler’s clothes', 38],
    ['dead-magic-dweller', 'Dead Magic Dweller', 'str con wis', 'healer', 'medicine survival', 'Leatherworker’s Tools', 'You grew up where magic doesn’t work.', 'greatclub', 'leatherworker’s tools, bedroll, blanket, healer’s kit, pole, 3 days of rations, tent, tinderbox, 5 torches, traveler’s clothes, waterskin', 32],
    ['dragon-cultist', 'Dragon Cultist', 'dex con int', 'cult-of-the-dragon-initiate', 'deception stealth', 'Calligrapher’s Supplies', 'You served those who worship dragons.', 'dagger', 'calligrapher’s supplies, glass bottle, lamp, manacles, 5 flasks of oil, 2 pouches, robe, rope', 30],
    ['emerald-enclave-caretaker', 'Emerald Enclave Caretaker', 'con int wis', 'emerald-enclave-fledgling', 'nature survival', 'Herbalism Kit', 'You looked after the wild places.', 'shortbow', '20 arrows, herbalism kit, bedroll, blanket, pouch, tent, traveler’s clothes', 13],
    ['flaming-fist-mercenary', 'Flaming Fist Mercenary', 'str con cha', 'tough', 'intimidation perception', 'Smith’s Tools', 'You fought for pay around Baldur’s Gate.', 'mace', 'smith’s tools, fine clothes, manacles, portable ram', 4],
    ['genie-touched', 'Genie Touched', 'dex wis cha', 'magic-initiate', 'perception persuasion', 'Glassblower’s Tools', 'A genie changed the course of your life.', 'light-hammer', 'glassblower’s tools, fine clothes, lamp, 3 flasks of oil, waterskin', 2],
    ['harper', 'Harper', 'dex int cha', 'harper-agent', 'performance sleight-of-hand', 'Disguise Kit', 'You work in secret against tyrants.', '', 'disguise kit, bedroll, costume, grappling hook, rope, traveler’s clothes', 14],
    ['ice-fisher', 'Ice Fisher', 'str dex con', 'alert', 'animal-handling athletics', 'Woodcarver’s Tools', 'You fed your people from frozen water.', '', 'woodcarver’s tools, basket, block and tackle, bucket, chain, hunting trap, net, pole, 3 days of rations, rope, traveler’s clothes', 32],
    ['knight-of-the-gauntlet', 'Knight of the Gauntlet', 'str int wis', 'tyro-of-the-gauntlet', 'athletics medicine', 'Smith’s Tools', 'You trained with holy knights who hunt evil.', 'spear', 'smith’s tools, bullseye lantern, holy symbol, manacles, 5 flasks of oil, tinderbox, traveler’s clothes', 9],
    ['lords-alliance-vassal', 'Lords’ Alliance Vassal', 'str int cha', 'lords-alliance-agent', 'insight persuasion', 'Calligrapher’s Supplies', 'You served the great cities of the north.', 'javelin', '2 javelins, calligrapher’s supplies, fine clothes, ink, 5 ink pens, 9 sheets of parchment', 13],
    ['moonwell-pilgrim', 'Moonwell Pilgrim', 'con wis cha', 'magic-initiate', 'nature performance', 'Painter’s Supplies', 'You walked far to drink from holy moonlit water.', 'quarterstaff', 'painter’s supplies, bedroll, bell, pouch, robe, string, traveler’s clothes, waterskin', 34],
    ['mulhorandi-tomb-raider', 'Mulhorandi Tomb Raider', 'dex con int', 'lucky', 'investigation religion', 'Mason’s Tools', 'You robbed old graves and lived to tell of it.', 'dagger light-hammer', 'mason’s tools, backpack, bedroll, crowbar, ladder, pole, 2 pouches, rope, string, tinderbox, 5 torches, traveler’s clothes, waterskin', 26],
    ['mythalkeeper', 'Mythalkeeper', 'int wis cha', 'crafter', 'arcana history', 'Jeweler’s Tools', 'You tended ancient elven magic.', 'quarterstaff', 'jeweler’s tools, perfume, pouch, robe, shovel, string, waterskin', 16],
    ['purple-dragon-squire', 'Purple Dragon Squire', 'str wis cha', 'purple-dragon-rook', 'animal-handling insight', 'Navigator’s Tools', 'You trained under the knights of Cormyr.', 'spear', 'navigator’s tools, fine clothes', 9],
    ['rashemi-wanderer', 'Rashemi Wanderer', 'str con cha', 'tough', 'intimidation perception', 'Cartographer’s Tools', 'You left a hard, cold land to see the world.', '', 'cartographer’s tools, backpack, bedroll, hooded lantern, 3 flasks of oil, rope, tinderbox, traveler’s clothes, waterskin', 23],
    ['shadowmasters-exile', 'Shadowmasters Exile', 'dex int cha', 'savage-attacker', 'acrobatics stealth', 'Thieves’ Tools', 'You ran with a thieves’ guild, until you didn’t.', 'dagger', '2 daggers, thieves’ tools, caltrops, costume, grappling hook, iron spikes, mirror, 2 pouches, rope, traveler’s clothes', 3],
    ['spellfire-initiate', 'Spellfire Initiate', 'con int cha', 'spellfire-spark', 'arcana perception', 'Gaming Set', 'Raw magic woke up inside you.', '', 'gaming set, arcane focus, 2 pouches, traveler’s clothes', 36],
    ['zhentarim-mercenary', 'Zhentarim Mercenary', 'str dex cha', 'zhentarim-ruffian', 'intimidation perception', 'Forgery Kit', 'You did the Black Network’s work.', 'club dagger', 'forgery kit, fine clothes, hooded lantern, 3 flasks of oil, 2 pouches, string, tinderbox', 11],
  ]),
  ...from(EB, [
    ['aberrant-heir', 'Aberrant Heir', 'str con cha', 'aberrant-dragonmark', 'history intimidation', 'Disguise Kit', 'You carry a mark that people fear.', 'dagger', 'disguise kit, costume, traveler’s clothes', 16],
    ['archaeologist', 'Archaeologist', 'dex int wis', 'skilled', 'history survival', 'Cartographer’s Tools', 'You dug up the secrets of the past.', '', 'cartographer’s tools, bullseye lantern, map, map case, shovel, tent, traveler’s clothes', 17],
    ['house-agent', 'House Agent', 'str int cha', 'lucky', 'investigation persuasion', '', 'You worked for a powerful trading house.', '', 'artisan’s tools, fine clothes', 20],
    ['house-cannith-heir', 'House Cannith Heir', 'str dex int', 'mark-of-making', 'investigation sleight-of-hand', '', 'Your family makes wonders.', '', 'artisan’s tools, crowbar, fine clothes, 2 pouches', 17],
    ['house-deneith-heir', 'House Deneith Heir', 'str con wis', 'mark-of-sentinel', 'insight perception', 'Gaming Set', 'Your family are famous bodyguards.', 'spear shortbow', '20 arrows, gaming set, fine clothes, healer’s kit, quiver', 1],
    ['house-ghallanda-heir', 'House Ghallanda Heir', 'dex wis cha', 'mark-of-hospitality', 'insight persuasion', 'Cook’s Utensils', 'Your family runs the best inns.', '', 'cook’s utensils, fine clothes, iron pot, lamp, 5 flasks of oil, perfume', 26],
    ['house-jorasco-heir', 'House Jorasco Heir', 'dex con wis', 'mark-of-healing', 'medicine stealth', 'Herbalism Kit', 'Your family heals the world, for a fee.', '', 'herbalism kit, fine clothes, healer’s kit', 25],
    ['house-kundarak-heir', 'House Kundarak Heir', 'str con int', 'mark-of-warding', 'arcana investigation', 'Thieves’ Tools', 'Your family guards vaults and banks.', '', 'thieves’ tools, fine clothes', 10],
    ['house-lyrandar-heir', 'House Lyrandar Heir', 'str dex cha', 'mark-of-storm', 'acrobatics nature', 'Navigator’s Tools', 'Your family commands ships of sea and sky.', '', 'navigator’s tools, fine clothes', 10],
    ['house-medani-heir', 'House Medani Heir', 'dex int wis', 'mark-of-detection', 'insight investigation', 'Disguise Kit', 'Your family uncovers plots.', '', 'disguise kit, fine clothes', 10],
    ['house-orien-heir', 'House Orien Heir', 'dex con int', 'mark-of-passage', 'acrobatics athletics', 'Cartographer’s Tools', 'Your family moves people and mail.', '', 'cartographer’s tools, fine clothes, map, map case', 18],
    ['house-phiarlan-heir', 'House Phiarlan Heir', 'dex wis cha', 'mark-of-shadow', 'deception stealth', 'Disguise Kit', 'Your family entertains, and spies.', '', 'disguise kit, fine clothes', 10],
    ['house-sivis-heir', 'House Sivis Heir', 'int wis cha', 'mark-of-scribing', 'history perception', 'Calligrapher’s Supplies', 'Your family carries the world’s messages.', '', 'calligrapher’s supplies, fine clothes, ink, 5 ink pens, 30 sheets of paper, 9 sheets of parchment', 8],
    ['house-tharashk-heir', 'House Tharashk Heir', 'con int wis', 'mark-of-finding', 'perception survival', 'Gaming Set', 'Your family finds people and treasure.', '', 'gaming set, climber’s kit, fine clothes, hunting trap, manacles', 2],
    ['house-thuranni-heir', 'House Thuranni Heir', 'dex int cha', 'mark-of-shadow', 'performance stealth', '', 'Your family’s art hides its knives.', '', 'instrument, costume, fine clothes', 13],
    ['house-vadalis-heir', 'House Vadalis Heir', 'con wis cha', 'mark-of-handling', 'animal-handling nature', 'Herbalism Kit', 'Your family breeds amazing beasts.', '', 'herbalism kit, fine clothes, net', 29],
    ['inquisitive', 'Inquisitive', 'con int cha', 'alert', 'insight investigation', 'Thieves’ Tools', 'You solved crimes for a living.', '', 'thieves’ tools, bullseye lantern, crowbar, 10 flasks of oil, traveler’s clothes', 10],
  ]),
  ...from(AB, [
    ['carouser', 'Carouser', 'dex int cha', 'tireless-reveler', 'deception persuasion', 'Gaming Set', 'You never missed a party.', 'dagger', 'gaming set, fine clothes, glass bottle, mirror, perfume, pouch, tinderbox', 19],
    ['vampire-devotee', 'Vampire Devotee', 'str con cha', 'vampires-plaything', 'persuasion stealth', 'Cook’s Utensils', 'You served a vampire, willingly or not.', '', 'cook’s utensils, fine clothes, 2 glass bottles, healer’s kit, perfume, lamp, 3 flasks of oil, waterskin', 19],
    ['vampire-survivor', 'Vampire Survivor', 'dex con wis', 'vampire-hunter', 'insight religion', 'Woodcarver’s Tools', 'A vampire hunted you, and you lived.', '', 'woodcarver’s tools, crowbar, hooded lantern, holy symbol, holy water, mirror, 3 flasks of oil, tinderbox, traveler’s clothes, waterskin', 4],
  ]),
  ...from(LW, [
    ['lorwyn-expert', 'Lorwyn Expert', 'str con wis', 'child-of-the-sun', 'athletics nature', 'Cartographer’s Tools', 'You know the land where the sun never sets.', 'quarterstaff', 'cartographer’s tools, backpack, basket, 4 sheets of parchment, rope, traveler’s clothes', 29],
    ['shadowmoor-expert', 'Shadowmoor Expert', 'dex int cha', 'shadowmoor-hexer', 'acrobatics deception', 'Glassblower’s Tools', 'You know the land of endless dusk.', 'dagger', 'glassblower’s tools, backpack, hunting trap, lamp, 3 flasks of oil, traveler’s clothes, waterskin', 8],
  ]),
]

const t = (id: string, name: string, text: string, level = 1) => ({ id, name, text, level })
const dark = (n: number) => t(`darkvision-${n}`, `Darkvision (${n} ft.)`, `You have Darkvision with a range of ${n} feet.`)
const fey = t('fey-ancestry', 'Fey Ancestry', 'You have Advantage on saving throws you make to avoid or end the Charmed condition.')
const spell = (id: string, name: string, level = 1, note = '') => t(`lineage-spell-${id}`, name, `${level > 1 ? `You always have ${name} ready. You can cast it once per long rest without a spell slot, or use your spell slots.` : `You know the ${name} cantrip.`}${note}`, level)
/** What a species asks the player to pick. */
export type SpeciesKit = { skills?: { count: number; from?: string[]; title: string; help: string; rec: string[] }; knows?: string[]; magic?: boolean; cantrip?: true | { title: string; help: string; cls?: string[]; ids?: string[]; rec: string[] }; tool?: true | [title: string, help: string, count?: number | 'instrument']; lineage?: [title: string, rec: string] }
/** Its own questions, plus any that come with the kind the player picked. */
export const speciesKit = (species: string, lineage = ''): SpeciesKit | undefined => SPECIES_KIT[species] && { ...SPECIES_KIT[species], ...SPECIES_KIT[lineage] }
export const SPECIES_KIT: Record<string, SpeciesKit> = {
  ...OLDER_KIT,
  changeling: { skills: { count: 2, title: 'Changeling Instincts', help: 'Two skills for blending in.', from: ['deception', 'insight', 'intimidation', 'performance', 'persuasion'], rec: ['deception', 'persuasion', 'insight'] } },
  kalashtar: { skills: { count: 1, title: 'A skill from your dream spirit', help: 'You can change it after a long rest.', rec: ['perception', 'insight', 'persuasion'] } },
  khoravar: { skills: { count: 1, title: 'Skill Versatility', help: 'You can change it after a long rest.', rec: ['perception', 'persuasion', 'stealth'] }, magic: true, cantrip: true },
  shifter: { skills: { count: 1, title: 'Bestial Instincts', help: 'One skill from your animal side.', from: ['acrobatics', 'athletics', 'intimidation', 'survival'], rec: ['athletics', 'survival'] }, lineage: ['What kind of shifter?', 'shifting-beasthide'] },
  warforged: { skills: { count: 1, title: 'Specialized Design', help: 'One skill you were built for.', rec: ['athletics', 'perception', 'investigation'] }, tool: true },
  faerie: { magic: true, lineage: ['Which kind of faerie?', 'faerie-lorwyn'] }, flamekin: { magic: true }, rimekin: { magic: true },
  'lorwyn-changeling': { skills: { count: 1, title: 'Delightful Imitator', help: 'One skill for playing a part.', from: ['deception', 'performance'], rec: ['deception'] } },
}
export const BOOK_SPECIES: Species[] = [ ...OLDER_SPECIES,
  { id: 'changeling', name: 'Changeling', speed: 30, book: EB, lineages: [], traits: [
    t('changeling-instincts', 'Changeling Instincts', 'You are trained in two of these: Deception, Insight, Intimidation, Performance or Persuasion.'),
    t('shape-shifter', 'Shape-Shifter', 'As an action, change your looks and voice, your height and weight, and even switch between Medium and Small. While changed, you have Advantage on Charisma checks. It lasts until you use an action to change back.') ] },
  { id: 'kalashtar', name: 'Kalashtar', speed: 30, book: EB, lineages: [], traits: [
    t('dual-mind', 'Dual Mind', 'You have Advantage on Wisdom and Charisma saves.'),
    t('mental-discipline', 'Mental Discipline', 'You resist Psychic damage.'),
    t('mind-link', 'Mind Link', 'You can speak by thought with creatures within a number of feet equal to 10 times your level. As a Magic action, let one creature answer you this way for 1 hour.'),
    t('severed-from-dreams', 'Severed from Dreams', 'The Dream spell can’t target you. After each long rest, pick a skill. You are trained in it until your next long rest.') ] },
  { id: 'khoravar', name: 'Khoravar', speed: 30, book: EB, lineages: [], traits: [ dark(60), fey,
    t('fey-gift', 'Fey Gift', 'You know the Friends cantrip. After a long rest, you can swap it for a Cleric, Druid or Wizard cantrip.'),
    t('lethargy-resilience', 'Lethargy Resilience', 'When you fail a save against falling Unconscious, you can succeed instead. After you do, you need 1d4 long rests before you can do it again.'),
    t('skill-versatility', 'Skill Versatility', 'You are trained in one skill or tool. You can change it after a long rest.') ] },
  { id: 'shifter', name: 'Shifter', speed: 30, book: EB, traits: [ dark(60),
    t('bestial-instincts', 'Bestial Instincts', 'You are trained in Acrobatics, Athletics, Intimidation or Survival.'),
    t('shifting', 'Shifting', 'As a Bonus Action, let your animal side out for 1 minute, or until you end it as a Bonus Action. You gain Temporary Hit Points equal to twice your Proficiency Bonus. You can do this a number of times equal to your Proficiency Bonus per long rest.') ],
    lineages: [
      { id: 'shifting-beasthide', name: 'Beasthide', line: 'Tougher: more temporary hit points and +1 Armor Class while shifted.', traits: [t('shifting-beasthide', 'Shifting: Beasthide', 'When you shift, you gain 1d6 more Temporary Hit Points, and your Armor Class goes up by 1 while shifted.')] },
      { id: 'shifting-longtooth', name: 'Longtooth', line: 'Fiercer: bite as a bonus action while shifted.', traits: [t('shifting-longtooth', 'Shifting: Longtooth', 'When you shift, and as a Bonus Action on your later turns while shifted, make an Unarmed Strike with your fangs. It deals 1d6 plus your Strength modifier Piercing damage.')] },
      { id: 'shifting-swiftstride', name: 'Swiftstride', line: 'Faster: 10 more feet of speed, and dart away from enemies.', traits: [t('shifting-swiftstride', 'Shifting: Swiftstride', 'While shifted, your Speed goes up by 10 feet. When a creature ends its turn within 5 feet of you, you can use your Reaction to move up to 10 feet without provoking Opportunity Attacks.')] },
      { id: 'shifting-wildhunt', name: 'Wildhunt', line: 'Sharper: Advantage on Wisdom checks, and nobody near gets the drop on you.', traits: [t('shifting-wildhunt', 'Shifting: Wildhunt', 'While shifted, you have Advantage on Wisdom checks, and no creature within 30 feet has Advantage on attacks against you unless you are Incapacitated.')] } ] },
  { id: 'warforged', name: 'Warforged', speed: 30, book: EB, lineages: [], traits: [
    t('construct-resilience', 'Construct Resilience', 'You resist Poison damage and have Advantage on saves against being Poisoned.'),
    t('integrated-protection', 'Integrated Protection', 'Your Armor Class goes up by 1. Nobody can take off your armor against your will while you live.'),
    t('sentrys-rest', 'Sentry’s Rest', 'You don’t need sleep, and magic can’t put you to sleep. You finish a long rest in 6 hours of standing still, and you stay awake for it.'),
    t('specialized-design', 'Specialized Design', 'You are trained in one skill and with one tool of your choice.'),
    t('tireless-warforged', 'Tireless', 'Hunger, thirst and lack of air don’t give you Exhaustion.') ] },
  { id: 'boggart', name: 'Boggart', speed: 30, book: LW, lineages: [], traits: [ dark(60), fey,
    t('fury-of-the-small', 'Fury of the Small', 'When you damage a creature bigger than you with an attack or spell, deal more damage equal to your Proficiency Bonus. Once per turn, a number of times equal to your Proficiency Bonus per long rest.'),
    t('nimble-escape', 'Nimble Escape', 'You can Disengage or Hide as a Bonus Action.') ] },
  { id: 'faerie', name: 'Faerie', speed: 30, book: LW, traits: [
    t('faerie-flight', 'Flight', 'You can fly at your Speed while you aren’t wearing medium or heavy armor.'),
    spell('druidcraft', 'Druidcraft'), spell('faerie-fire', 'Faerie Fire', 3), spell('enlargereduce', 'Enlarge/Reduce', 5) ],
    lineages: [{ id: 'faerie-lorwyn', name: 'Lorwyn faerie', line: 'From the land of endless day.', traits: [] }, { id: 'faerie-shadowmoor', name: 'Shadowmoor faerie', line: 'From the land of dusk. You see 120 feet in the dark.', traits: [dark(120)] }] },
  { id: 'flamekin', name: 'Flamekin', speed: 30, book: LW, lineages: [], traits: [ dark(60),
    t('fire-resistance', 'Fire Resistance', 'You resist Fire damage.'), spell('produce-flame', 'Produce Flame'), spell('burning-hands', 'Burning Hands', 3), spell('flame-blade', 'Flame Blade', 5, ' It needs no materials.') ] },
  { id: 'lorwyn-changeling', name: 'Lorwyn Changeling', speed: 30, book: LW, lineages: [], traits: [ dark(120),
    t('shape-self', 'Shape Self', 'As an action, reshape yourself into a two-legged or a four-legged form. On two legs, you can wear clothes and armor of your size.'),
    t('delightful-imitator', 'Delightful Imitator', 'You are trained in Deception or Performance.'),
    t('unpredictable-movement', 'Unpredictable Movement', 'When you roll Initiative, you can move up to half your Speed right away, unless you had Disadvantage on the roll.') ] },
  { id: 'rimekin', name: 'Rimekin', speed: 30, book: LW, lineages: [], traits: [ dark(60),
    t('cold-resistance', 'Cold Resistance', 'You resist Cold damage.'), spell('ray-of-frost', 'Ray of Frost'), spell('ice-knife', 'Ice Knife', 3), spell('flame-blade', 'Flame Blade', 5, ' Yours deals Cold damage instead of Fire.') ] },
  { id: 'dhampir', name: 'Dhampir', speed: 35, book: AB, lineages: [], traits: [ dark(60),
    t('dhampir-climb', 'Spider Climb', 'You have a Climb Speed equal to your Speed. From level 3, you can walk on walls and ceilings with your hands free.'),
    t('trace-of-undeath', 'Trace of Undeath', 'You resist Necrotic damage.'),
    t('vampiric-bite', 'Vampiric Bite', 'When you hit with an Unarmed Strike, you can bite. It deals 1d4 plus your Constitution modifier Piercing damage instead. If the target isn’t a Construct or Undead, pick one: regain Hit Points equal to the damage, or add the damage to your next ability check or attack roll within 1 minute. You can do that a number of times equal to your Proficiency Bonus per long rest.') ] },
]
export const BOOK_SPECIES_LINE: Record<string, string> = {
  ...OLDER_SPECIES_LINE,
  changeling: 'Change your face and voice whenever you like.', kalashtar: 'Bound to a dream spirit. Speaks by thought and resists mind magic.',
  khoravar: 'Half-elf. Hard to charm, with a cantrip and a skill you can swap each day.', shifter: 'Part beast. Shifts to get tougher, faster or fiercer.',
  warforged: 'A living machine. +1 Armor Class, never sleeps, and resists poison.', boggart: 'A small trickster goblin. Hits bigger foes harder and slips away.',
  faerie: 'Small, with real wings from level 1 and a little fey magic.', flamekin: 'Made of living flame. Resists fire and throws it.',
  'lorwyn-changeling': 'A playful shape-changer that moves before the fight starts.', rimekin: 'Cold fire in your veins. Resists cold and throws it.',
  dhampir: 'Half vampire. Climbs walls, and heals by biting.',
}
