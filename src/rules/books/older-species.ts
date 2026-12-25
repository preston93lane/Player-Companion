// Species from the older books, as our own short summaries moved to 2024 terms: their ability score bonuses are gone, because backgrounds give those now.
// Do not paste book text into this file.
import type { Ab } from '../meta'
import type { Species, Trait } from '../data'
import type { SpeciesKit } from './more-origins'

const MM = 'Monsters of the Multiverse', RL = 'Van Richten’s Guide', SJ = 'Spelljammer', FZ = 'Fizban’s Treasury', TH = 'Theros', RV = 'Ravnica'
const w = (s: string) => s.split(' ')
const t = (id: string, name: string, text: string, level = 1): Trait => ({ id, name, text, level })
const dark = (n: 60 | 120) => t(`darkvision-${n}`, 'Darkvision', `You can see in the dark out to ${n} feet.`)
const fey = t('fey-ancestry', 'Fey Ancestry', 'You have Advantage on saving throws you make to avoid or end the Charmed condition.')
const cantrip = (id: string, name: string, note = '') => t(`lineage-spell-${id}`, name, `You know the ${name} cantrip.${note}`)
const spell = (id: string, name: string, level = 1, note = '') => t(`lineage-spell-${id}`, name, `You always have ${name} ready. You can cast it once per long rest without a spell slot, or use your spell slots.${note}`, level)
const resist = (type: string) => t(`${type.toLowerCase()}-resistance`, `${type} Resistance`, `You resist ${type} damage.`)
const amphibious = t('amphibious', 'Amphibious', 'You can breathe air and water.')
const swim = t('swimmer', 'Swimmer', 'You have a Swim Speed equal to your Speed.')
const build = t('bigger-build', 'Powerful Build', 'You count as one size larger for how much you can carry, push, drag or lift.')
const trance = t('elven-trance', 'Trance', 'You don’t need sleep, and magic can’t put you to sleep. You finish a long rest in 4 hours of calm trance. After it, you are trained with two weapons or tools of your choice until your next long rest.')
const sentry = t('sentrys-rest', 'Sentry’s Rest', 'You don’t need sleep, and magic can’t put you to sleep. You finish a long rest in 6 hours of standing still, and you stay awake for it.')
const senses = t('sharp-senses', 'Keen Senses', 'You are trained in Perception.')
const wardMind = t('magic-resistance', 'Magic Resistance', 'You have Advantage on saves against spells.')
const PB = 'You can do this a number of times equal to your Proficiency Bonus per long rest.'
const claws = (id: string, name: string, die: string, type: string) => t(id, name, `Your Unarmed Strikes with them deal ${die} plus your Strength modifier ${type} damage.`)

// ---------------------------------------------------------------- numbers the traits change
/** A hide, shell or fur that sets Armor Class when it beats what you wear. */
export const NATURAL_AC: Record<string, { label: string; n: number; ab?: Ab; noArmor?: boolean }> = {
  'natural-armor-scales': { label: 'Scales', n: 13, ab: 'dex' }, 'armored-casing': { label: 'Armored casing', n: 13, ab: 'dex' }, 'chameleon-carapace': { label: 'Carapace', n: 13, ab: 'dex' },
  'natural-armor-hide': { label: 'Thick hide', n: 12, ab: 'con' }, 'natural-armor-shell': { label: 'Shell', n: 17, noArmor: true },
}
/** Unarmed strikes that hurt more. */
export const NATURAL: Record<string, { name: string; die: number; type: string }> = {
  talons: { name: 'Talons', die: 6, type: 'slashing' }, bite: { name: 'Bite', die: 6, type: 'piercing' }, ram: { name: 'Ram', die: 6, type: 'bludgeoning' }, 'cats-claws': { name: 'Claws', die: 6, type: 'slashing' },
  'tortle-claws': { name: 'Claws', die: 6, type: 'slashing' }, 'leonin-claws': { name: 'Claws', die: 4, type: 'slashing' }, horns: { name: 'Horns', die: 6, type: 'piercing' }, hooves: { name: 'Hooves', die: 6, type: 'bludgeoning' },
  'grappling-appendages': { name: 'Appendages', die: 6, type: 'bludgeoning' },
}
/** What a trait lets you do a few times before a rest. */
export const TRAIT_USES: Record<string, [name: string, n: number | 'prof' | 'con', back: 'long' | 'short', what: string]> = {
  'surprise-attack': ['Surprise Attack', 1, 'short', '2d6 more damage to someone who hasn’t acted yet. Back with every new fight.'],
  'deep-gnome-camouflage': ['Svirfneblin Camouflage', 'prof', 'long', 'Advantage on a Stealth check.'],
  'hidden-step': ['Hidden Step', 'prof', 'long', 'Bonus action: turn invisible until your next turn starts.'],
  'earth-blade-ward': ['Bonus action Blade Ward', 'prof', 'long', 'Cast Blade Ward as a bonus action.'],
  'rabbit-hop': ['Rabbit Hop', 'prof', 'long', 'Bonus action: jump 5 feet for each point of Proficiency Bonus.'],
  'kenku-recall': ['Kenku Recall', 'prof', 'long', 'Advantage on a check with a skill you know from Kenku Recall.'],
  'hungry-jaws': ['Hungry Jaws', 'prof', 'long', 'Bonus action: bite, and gain temporary hit points if you hit.'],
  'blessing-of-the-raven-queen': ['Blessing of the Raven Queen', 'prof', 'long', 'Bonus action: teleport up to 30 feet.'],
  'astral-step': ['Starlight Step', 'prof', 'long', 'Bonus action: teleport up to 30 feet.'],
  'fey-step': ['Fey Step', 'prof', 'long', 'Bonus action: teleport up to 30 feet. From level 3, your season adds to it.'],
  'built-for-success': ['Built for Success', 'prof', 'long', 'Add a d4 to an attack roll, check or save after you roll it.'],
  'hadozee-dodge': ['Hadozee Dodge', 'prof', 'long', 'Reaction: take 1d6 plus your Proficiency Bonus less damage.'],
  'kender-fearless': ['Fearless', 1, 'long', 'Turn a failed save against being Frightened into a success.'],
  'kender-taunt': ['Taunt', 'prof', 'long', 'Bonus action: goad someone within 60 feet.'],
  'daunting-roar': ['Daunting Roar', 1, 'short', 'Bonus action: frighten creatures within 10 feet.'],
  'acid-spit': ['Acid Spit', 'con', 'long', 'Spray acid at someone within 30 feet.'],
  'partially-amphibious': ['Breathe water', 1, 'long', 'Breathe underwater for 1 hour.'],
  'fey-gift-hobgoblin': ['Fey Gift', 'prof', 'long', 'Bonus action: Help, with an extra gift from level 3.'],
  'fortune-from-the-many': ['Fortune from the Many', 'prof', 'long', 'Add 1 for each ally within 30 feet, 3 at most, to a miss or a failed check or save.'],
  'draconic-cry': ['Draconic Cry', 'prof', 'long', 'Bonus action: you and your friends get Advantage on enemies within 10 feet of you.'],
  'knowledge-from-a-past-life': ['Knowledge from a Past Life', 'prof', 'long', 'Add a d6 to a check that uses a skill.'],
  'eerie-token': ['Eerie Token', 1, 'long', 'Bonus action: make a token to whisper or see through from miles away.'],
  'astral-spark': ['Astral Spark', 'prof', 'long', 'Deal your Proficiency Bonus as extra force damage on a weapon hit, once a turn.'],
  'chromatic-warding': ['Chromatic Warding', 1, 'long', 'Action: ignore the damage of your dragon’s type for 1 minute.'],
  'metallic-breath': ['Metallic Breath', 1, 'long', 'In place of an attack: breathe weakness or a shove in a 15-foot cone.'],
  'gem-flight': ['Gem Flight', 1, 'long', 'Bonus action: grow ghostly wings and fly for 1 minute.'],
  'goblin-fury': ['Fury of the Small', 'prof', 'long', 'Deal more damage to someone bigger than you, once a turn.'],
}
/** Traits that help with saves: which abilities, and what to say. */
export const SAVE_HELP: Record<string, { ab?: Ab[]; note: string }> = {
  'magic-resistance': { note: 'Advantage against spells, from Magic Resistance.' }, 'gnomish-magic-resistance': { ab: ['int', 'wis', 'cha'], note: 'Advantage against spells, from Gnomish Magic Resistance.' },
  'vedalken-dispassion': { ab: ['int', 'wis', 'cha'], note: 'Advantage, from Vedalken Dispassion.' }, 'giff-hippo-build': { ab: ['str'], note: 'Advantage, from Hippo Build.' },
}
/** A choice that comes later than level 1. */
export const LATER: Record<string, { lv: number; title: string; help: string; rec: string[]; opts: Trait[] }> = {}

export const OLDER_KIT: Record<string, SpeciesKit> = {}
export const OLDER_SPECIES: Species[] = [], OLDER_SPECIES_LINE: Record<string, string> = {}
type Line = { id: string; name: string; line: string; traits: Trait[] }
const add = (book: string, id: string, name: string, line: string, traits: Trait[], kit: SpeciesKit = {}, speed = 30, lineages: Line[] = []) => {
  OLDER_SPECIES.push({ id, name, speed, book, traits, lineages }); OLDER_SPECIES_LINE[id] = line; OLDER_KIT[id] = kit
}
const one = (title: string, from: string, rec: string, help = 'Pick one skill.', count = 1) => ({ skills: { count, title, help, from: w(from), rec: w(rec) } })
const WILD = 'animal-handling medicine nature perception stealth survival'

// ---------------------------------------------------------------- Monsters of the Multiverse
add(MM, 'aarakocra', 'Aarakocra', 'Bird folk with real wings from level 1.', [
  t('aarakocra-flight', 'Flight', 'You can fly at your Speed while you aren’t wearing medium or heavy armor.'), claws('talons', 'Talons', '1d6', 'Slashing'), spell('gust-of-wind', 'Gust of Wind', 3) ], { magic: true })
add(MM, 'bugbear', 'Bugbear', 'Long arms, sneaky for their size, and deadly when they strike first.', [ dark(60), fey, build,
  t('long-limbed', 'Long-Limbed', 'When you make a melee attack on your turn, your reach is 5 feet longer.'),
  t('bugbear-sneaky', 'Sneaky', 'You are trained in Stealth. You can move through and stop in spaces big enough for a Small creature without squeezing.'),
  t('surprise-attack', 'Surprise Attack', 'When you hit a creature that hasn’t taken a turn yet in this fight, deal 2d6 more damage to it. Once per fight.') ], { knows: ['stealth'] })
add(MM, 'centaur', 'Centaur', 'Horse from the waist down. The fastest feet around.', [
  t('centaur-charge', 'Charge', 'When you move at least 30 feet straight toward a target and then hit it with a melee weapon attack on the same turn, you can attack it with your hooves as a Bonus Action.'),
  claws('hooves', 'Hooves', '1d6', 'Bludgeoning'), t('equine-build', 'Equine Build', 'You count as one size larger for how much you can carry, push or drag. A climb that needs hands and feet costs you 4 extra feet for each foot. Your creature type is Fey.'),
  t('natural-affinity', 'Natural Affinity', 'You are trained in Animal Handling, Medicine, Nature or Survival.') ], one('Natural Affinity', 'animal-handling medicine nature survival', 'survival nature'), 40)
add(MM, 'deep-gnome', 'Deep Gnome', 'A gnome of the Underdark. Hides well and shrugs off magic.', [ dark(120),
  t('gnomish-magic-resistance', 'Gnomish Magic Resistance', 'You have Advantage on Intelligence, Wisdom and Charisma saves against spells.'),
  t('deep-gnome-camouflage', 'Svirfneblin Camouflage', `When you make a Stealth check, give yourself Advantage on it. ${PB}`), spell('disguise-self', 'Disguise Self', 3), spell('nondetection', 'Nondetection', 5, ' It needs no materials when you cast it on yourself.') ], { magic: true })
add(MM, 'duergar', 'Duergar', 'A gray dwarf who can grow and vanish.', [ dark(120),
  t('dwarven-poison-ward', 'Dwarven Resilience', 'You resist Poison damage and have Advantage on saves against being Poisoned.'), t('psionic-fortitude', 'Psionic Fortitude', 'You have Advantage on saves against being Charmed or Stunned.'),
  spell('enlargereduce', 'Enlarge/Reduce', 3, ' It only works on yourself and needs no materials.'), spell('invisibility', 'Invisibility', 5, ' It only works on yourself and needs no materials.') ], { magic: true })
const season = (id: string, name: string, line: string, text: string): Line => ({ id: `eladrin-${id}`, name, line, traits: [t(`fey-step-${id}`, `Fey Step: ${name}`, text, 3)] })
const DC = 'a save against 8 plus your Proficiency Bonus plus your Intelligence, Wisdom or Charisma modifier'
add(MM, 'eladrin', 'Eladrin', 'An elf of the Feywild who teleports and changes with the seasons.', [ dark(60), fey, senses, trance,
  t('fey-step', 'Fey Step', `As a Bonus Action, teleport up to 30 feet to an empty space you can see. ${PB} From level 3, your season adds an effect. You can change season after a long rest.`) ], { knows: ['perception'], lineage: ['Which season are you in?', 'eladrin-summer'] }, 30, [
  season('autumn', 'Autumn', 'Calm and kind. From level 3, charm up to two creatures as you arrive.', `Right after you teleport, pick up to two creatures you can see within 10 feet. Each makes ${DC.replace('a save', 'a Wisdom save')}. If it fails, it is Charmed by you for 1 minute, or until you or your friends hurt it.`),
  season('winter', 'Winter', 'Quiet and sad. From level 3, frighten a creature before you leave.', `Just before you teleport, pick a creature you can see within 5 feet. It makes ${DC.replace('a save', 'a Wisdom save')}. If it fails, it is Frightened of you until the end of your next turn.`),
  season('spring', 'Spring', 'Cheerful and bold. From level 3, send a friend in your place.', 'When you use Fey Step, you can touch one willing creature within 5 feet. It teleports instead of you, to a space you can see within 30 feet of you.'),
  season('summer', 'Summer', 'Fierce and hot. From level 3, burn those around you as you arrive.', 'Right after you teleport, each creature of your choice you can see within 5 feet takes Fire damage equal to your Proficiency Bonus.') ])
add(MM, 'goblin', 'Goblin', 'Small and quick. Hits bigger foes harder and slips away.', [ dark(60), fey,
  t('goblin-fury', 'Fury of the Small', `When you damage a creature bigger than you with an attack or spell, deal more damage equal to your Proficiency Bonus. Once per turn. ${PB}`), t('nimble-escape', 'Nimble Escape', 'You can Disengage or Hide as a Bonus Action.') ])
add(MM, 'fairy', 'Fairy', 'Small, with real wings from level 1 and a little fey magic.', [ t('faerie-flight', 'Flight', 'You can fly at your Speed while you aren’t wearing medium or heavy armor.'),
  cantrip('druidcraft', 'Druidcraft'), spell('faerie-fire', 'Faerie Fire', 3), spell('enlargereduce', 'Enlarge/Reduce', 5) ], { magic: true })
add(MM, 'firbolg', 'Firbolg', 'A gentle forest giant who can vanish and talk to plants.', [ build, spell('detect-magic', 'Detect Magic'), spell('disguise-self', 'Disguise Self', 1, ' It can make you look up to 3 feet shorter or taller.'),
  t('hidden-step', 'Hidden Step', `As a Bonus Action, turn Invisible until the start of your next turn, or until you attack, deal damage or make someone roll a save. ${PB}`),
  t('speech-of-beast-and-leaf', 'Speech of Beast and Leaf', 'Beasts, plants and Plant creatures understand what you say, though you can’t understand them this way. You have Advantage on Charisma checks to influence them.') ], { magic: true })
add(MM, 'genasi', 'Genasi', 'Touched by air, earth, fire or water, with magic to match.', [dark(60)], { magic: true, lineage: ['Which element?', 'genasi-air'] }, 30, [
  { id: 'genasi-air', name: 'Air', line: 'Faster, resists lightning, and learns to float.', traits: [ t('air-genasi-speed', 'Swift as Wind', 'Your Speed is 35 feet.'), t('unending-breath', 'Unending Breath', 'You can hold your breath for as long as you like while you aren’t Incapacitated.'), resist('Lightning'), cantrip('shocking-grasp', 'Shocking Grasp'), spell('feather-fall', 'Feather Fall', 3), spell('levitate', 'Levitate', 5) ] },
  { id: 'genasi-earth', name: 'Earth', line: 'Steady on any ground, with quick protection.', traits: [ t('earth-walk', 'Earth Walk', 'Difficult Terrain on the ground or a floor doesn’t slow you.'), t('earth-blade-ward', 'Merge with Stone', `You can cast Blade Ward as a Bonus Action. ${PB}`), cantrip('blade-ward', 'Blade Ward'), spell('pass-without-trace', 'Pass without Trace', 5) ] },
  { id: 'genasi-fire', name: 'Fire', line: 'Resists fire and throws it.', traits: [ resist('Fire'), cantrip('produce-flame', 'Produce Flame'), spell('burning-hands', 'Burning Hands', 3), spell('flame-blade', 'Flame Blade', 5) ] },
  { id: 'genasi-water', name: 'Water', line: 'Swims, breathes water and resists acid.', traits: [ swim, amphibious, resist('Acid'), cantrip('acid-splash', 'Acid Splash'), spell('create-or-destroy-water', 'Create or Destroy Water', 3), spell('water-walk', 'Water Walk', 5) ] } ])
add(MM, 'githyanki', 'Githyanki', 'An astral warrior with mind magic and new skills every day.', [
  t('astral-knowledge', 'Astral Knowledge', 'After each long rest, pick a skill and a weapon or tool. You are trained in them until your next long rest.'), t('gith-mental-discipline', 'Mental Discipline', 'You resist Psychic damage.'),
  cantrip('mage-hand', 'Mage Hand', ' The hand is Invisible, and you cast it with no words or materials.'), spell('jump', 'Jump', 3), spell('misty-step', 'Misty Step', 5) ], { skills: { count: 1, title: 'Astral Knowledge', help: 'You can change it after a long rest.', rec: w('perception athletics stealth') }, tool: ['A tool you remember', 'You can change it after a long rest, or pick a weapon instead.'], magic: true })
add(MM, 'githzerai', 'Githzerai', 'A monk of the mind: a hidden hand, a shield and read thoughts.', [
  t('githzerai-calm', 'Mental Discipline', 'You resist Psychic damage, and have Advantage on saves against being Charmed or Frightened.'),
  cantrip('mage-hand', 'Mage Hand', ' The hand is Invisible, and you cast it with no words or materials.'), spell('shield', 'Shield', 3), spell('detect-thoughts', 'Detect Thoughts', 5) ], { magic: true })
add(MM, 'harengon', 'Harengon', 'Rabbit folk. First to act, and hard to catch.', [
  t('hare-trigger', 'Hare-Trigger', 'Add your Proficiency Bonus to your Initiative rolls.'), t('leporine-senses', 'Leporine Senses', 'You are trained in Perception.'),
  t('lucky-footwork', 'Lucky Footwork', 'When you fail a Dexterity save, use your Reaction to roll a d4 and add it. You can’t do this while you are Prone or your Speed is 0.'),
  t('rabbit-hop', 'Rabbit Hop', `As a Bonus Action, jump a number of feet equal to 5 times your Proficiency Bonus. It doesn’t provoke Opportunity Attacks. ${PB}`) ], { knows: ['perception'] })
add(MM, 'hobgoblin', 'Hobgoblin', 'A born teammate who makes helping others pay off.', [ dark(60), fey,
  t('fey-gift-hobgoblin', 'Fey Gift', `You can Help as a Bonus Action. ${PB} From level 3, add one of these each time. **Hospitality:** you both gain 1d6 plus your Proficiency Bonus Temporary Hit Points. **Passage:** both your Speeds go up by 10 feet until the start of your next turn. **Spite:** when the creature you helped next hits with an attack before your next turn, its target has Disadvantage on its next attack roll within a minute.`),
  t('fortune-from-the-many', 'Fortune from the Many', `When you miss an attack or fail a check or save, add 1 to the roll for each ally you can see within 30 feet, up to 3. ${PB}`) ])
add(MM, 'kenku', 'Kenku', 'Raven folk who copy voices, writing and craft.', [
  t('expert-duplication', 'Expert Duplication', 'When you copy writing or craftwork that you or someone else made, you have Advantage on the check.'), t('kenku-recall', 'Kenku Recall', `You are trained in two skills. When you make a check with a skill you are trained in, give yourself Advantage. ${PB}`),
  t('mimicry', 'Mimicry', 'You can copy sounds and voices you have heard. A listener can tell with an Insight check against 8 plus your Proficiency Bonus plus your Charisma modifier.') ], { skills: { count: 2, title: 'Kenku Recall', help: 'Two skills you picked up by watching.', rec: w('stealth deception perception') } })
const legacy = (id: string, name: string, line: string, text: string): Line => ({ id: `kobold-${id}`, name, line, traits: [t(`kobold-legacy-${id}`, `Kobold Legacy: ${name}`, text)] })
add(MM, 'kobold', 'Kobold', 'Small, with a dragon’s pride and a rallying cry.', [ dark(60),
  t('draconic-cry', 'Draconic Cry', `As a Bonus Action, cry out at your enemies within 10 feet. Until the start of your next turn, you and your allies have Advantage on attacks against any of them who could hear you. ${PB}`) ], { lineage: ['Which kobold legacy?', 'kobold-craftiness'] }, 30, [
  legacy('craftiness', 'Craftiness', 'Learn one more skill.', 'You are trained in Arcana, Investigation, Medicine, Sleight of Hand or Survival.'),
  legacy('defiance', 'Defiance', 'Hard to scare.', 'You have Advantage on saves against being Frightened.'),
  legacy('sorcery', 'Draconic Sorcery', 'Know a sorcerer cantrip.', 'You know one Sorcerer cantrip.') ])
OLDER_KIT['kobold-craftiness'] = one('Craftiness', 'arcana investigation medicine sleight-of-hand survival', 'sleight-of-hand investigation')
OLDER_KIT['kobold-sorcery'] = { magic: true, cantrip: { title: 'Draconic Sorcery: one cantrip', help: 'From the sorcerer list.', cls: ['sorcerer'], rec: w('fire-bolt ray-of-frost shocking-grasp') } }
add(MM, 'lizardfolk', 'Lizardfolk', 'Tough scales, a mean bite, and at home in the water.', [ swim, t('lizard-breath', 'Hold Breath', 'You can hold your breath for 15 minutes.'),
  t('natural-armor-scales', 'Natural Armor', 'Your scales give you a base Armor Class of 13 plus your Dexterity modifier. Use it when your armor would leave you lower. A shield still counts.'), claws('bite', 'Bite', '1d6', 'Piercing'),
  t('hungry-jaws', 'Hungry Jaws', `As a Bonus Action, make a bite attack. If it hits, you also gain Temporary Hit Points equal to your Proficiency Bonus. ${PB}`),
  t('natures-intuition', 'Nature’s Intuition', 'You are trained in two of these: Animal Handling, Medicine, Nature, Perception, Stealth or Survival.') ], one('Nature’s Intuition', WILD, 'perception stealth survival', 'Two skills of the wild.', 2))
add(MM, 'minotaur', 'Minotaur', 'Charge in, gore them, and shove them away.', [ claws('horns', 'Horns', '1d6', 'Piercing'),
  t('goring-rush', 'Goring Rush', 'When you Dash and move at least 20 feet, you can make one attack with your horns as a Bonus Action.'),
  t('hammering-horns', 'Hammering Horns', 'After you hit a creature within 5 feet with a melee attack as part of the Attack action, you can use a Bonus Action to shove it with your horns. If it is no more than one size larger than you, it makes a Strength save against 8 plus your Proficiency Bonus plus your Strength modifier, or it is pushed up to 10 feet.'),
  t('labyrinthine-recall', 'Labyrinthine Recall', 'You always know which way is north, and you have Advantage on Survival checks to find your way or track.') ])
add(MM, 'satyr', 'Satyr', 'A fey party animal who shrugs off spells.', [ wardMind, claws('ram', 'Ram', '1d6', 'Bludgeoning'), t('mirthful-leaps', 'Mirthful Leaps', 'When you jump, roll a d8 and add that many feet to how far you go.'),
  t('reveler', 'Reveler', 'You are trained in Performance and Persuasion, and you can play one instrument.') ], { knows: ['performance', 'persuasion'], tool: ['Reveler: your instrument', 'What you can play.', 'instrument'] }, 35)
add(MM, 'sea-elf', 'Sea Elf', 'An elf of the deep who swims, breathes water and resists cold.', [ dark(60), fey, senses, trance, swim, amphibious, resist('Cold'), t('friend-of-the-sea', 'Friend of the Sea', 'You can share simple ideas with any Beast that can swim.') ], { knows: ['perception'] })
add(MM, 'shadar-kai', 'Shadar-kai', 'An elf of the Shadowfell who teleports and resists death.', [ dark(60), fey, senses, trance, resist('Necrotic'),
  t('blessing-of-the-raven-queen', 'Blessing of the Raven Queen', `As a Bonus Action, teleport up to 30 feet to an empty space you can see. From level 3, you also resist all damage until the start of your next turn. ${PB}`) ], { knows: ['perception'] })
add(MM, 'tabaxi', 'Tabaxi', 'Cat folk. Sneaky, sharp-eyed, and fast in bursts.', [ dark(60), claws('cats-claws', 'Cat’s Claws', '1d6', 'Slashing'), t('tabaxi-climb', 'Climber', 'You have a Climb Speed equal to your Speed.'),
  t('cats-talent', 'Cat’s Talent', 'You are trained in Perception and Stealth.'), t('feline-agility', 'Feline Agility', 'When you move on your turn in combat, you can double your Speed until the end of the turn. You can’t do it again until you spend a turn without moving.') ], { knows: ['perception', 'stealth'] })
add(MM, 'tortle', 'Tortle', 'A turtle with a shell better than most armor.', [ t('natural-armor-shell', 'Natural Armor', 'Your shell gives you an Armor Class of 17. Your Dexterity doesn’t change it, and you can’t wear armor over it. A shield still counts.'), claws('tortle-claws', 'Claws', '1d6', 'Slashing'),
  t('tortle-breath', 'Hold Breath', 'You can hold your breath for 1 hour.'), t('shell-defense', 'Shell Defense', 'As an action, pull into your shell. You gain +4 Armor Class and Advantage on Strength and Constitution saves. Until you come out as a Bonus Action, you are Prone, your Speed is 0, you have Disadvantage on Dexterity saves and you can’t use Reactions.'),
  t('tortle-intuition', 'Nature’s Intuition', 'You are trained in one of these: Animal Handling, Medicine, Nature, Perception, Stealth or Survival.') ], one('Nature’s Intuition', WILD, 'perception survival'))
add(MM, 'triton', 'Triton', 'A guardian of the deep with water and wind magic.', [ dark(60), swim, amphibious, resist('Cold'), t('emissary-of-the-sea', 'Emissary of the Sea', 'Beasts, Elementals and Monstrosities that can swim understand simple ideas you share. You can’t understand them this way.'),
  spell('fog-cloud', 'Fog Cloud'), spell('gust-of-wind', 'Gust of Wind', 3), spell('water-walk', 'Water Walk', 5) ], { magic: true })
add(MM, 'yuan-ti', 'Yuan-ti', 'Part snake. Shrugs off spells and poison.', [ dark(60), wardMind, t('yuan-ti-poison', 'Poison Resilience', 'You resist Poison damage and have Advantage on saves against being Poisoned.'),
  t('snake-friend', 'Friend of Snakes', 'You can cast Animal Friendship on snakes as often as you like, without a spell slot.'), cantrip('poison-spray', 'Poison Spray'), spell('suggestion', 'Suggestion', 3) ], { magic: true })

// ---------------------------------------------------------------- Van Richten's Guide to Ravenloft
add(RL, 'hexblood', 'Hexblood', 'Touched by a hag, with curses and a creepy keepsake.', [ dark(60), t('hexblood-past', 'Ancestral Legacy', 'You are trained in two skills. Your creature type is Fey.'),
  t('eerie-token', 'Eerie Token', 'As a Bonus Action, turn a lock of hair, a nail or a tooth into a token until your next long rest. Within 10 miles, you can use an action to send its holder a message of up to 25 words. Or see and hear from the token for up to 1 minute, blind and deaf to what is around you. That uses it up.'),
  spell('disguise-self', 'Disguise Self'), spell('hex', 'Hex') ], { skills: { count: 2, title: 'Two skills from before', help: 'What you knew before the hag’s magic took hold.', rec: w('deception perception arcana') }, magic: true })
add(RL, 'reborn', 'Reborn', 'Back from the dead. Hard to kill twice.', [ t('reborn-past', 'Ancestral Legacy', 'You are trained in two skills.'),
  t('deathless-nature', 'Deathless Nature', 'You resist Poison damage. You have Advantage on saves against disease and being Poisoned, and on Death Saving Throws. You don’t need to eat, drink, breathe or sleep. You finish a long rest in 4 hours of staying still and awake.'),
  t('knowledge-from-a-past-life', 'Knowledge from a Past Life', `When you make a check that uses a skill, roll a d6 and add it. ${PB}`) ], { skills: { count: 2, title: 'Two skills from before', help: 'What you remember from your first life.', rec: w('perception insight history') } })

// ---------------------------------------------------------------- Spelljammer
add(SJ, 'astral-elf', 'Astral Elf', 'An elf of starlight who teleports and knows old things.', [ dark(60), fey, senses,
  t('astral-fire', 'Astral Fire', 'You know Dancing Lights, Light or Sacred Flame.'), t('astral-step', 'Starlight Step', `As a Bonus Action, teleport up to 30 feet to an empty space you can see. ${PB}`),
  t('astral-trance', 'Astral Trance', 'You don’t need sleep, and magic can’t put you to sleep. You finish a long rest in 4 hours of calm trance. After it, you are trained in a skill and with a weapon or tool of your choice until your next long rest.') ],
  { knows: ['perception'], skills: { count: 1, title: 'Astral Trance: a skill', help: 'You can change it after a long rest.', rec: w('stealth insight persuasion') }, magic: true, cantrip: { title: 'Astral Fire: one cantrip', help: 'A little light from the stars.', ids: w('dancing-lights light sacred-flame'), rec: ['sacred-flame'] } })
add(SJ, 'autognome', 'Autognome', 'A little clockwork gnome with luck built in.', [ t('armored-casing', 'Armored Casing', 'Your plating gives you a base Armor Class of 13 plus your Dexterity modifier. Use it when your armor would leave you lower. A shield still counts.'),
  t('built-for-success', 'Built for Success', `When you make an attack roll, check or save, add a d4 to it after you see the d20 but before you know how it goes. ${PB}`),
  t('healing-machine', 'Healing Machine', 'When someone casts Mending on you, you can spend a Hit Die, roll it and regain that much plus your Constitution modifier, at least 1. Healing spells work on you too.'),
  t('mechanical-nature', 'Mechanical Nature', 'You resist Poison damage. You have Advantage on saves against being Paralyzed or Poisoned, and you don’t need to eat, drink or breathe.'), sentry, t('autognome-design', 'Specialized Design', 'You are trained with two tools of your choice.') ], { tool: ['Two tools you were built for', 'You are trained with them.', 2] })
add(SJ, 'giff', 'Giff', 'A big hippo with a taste for gunpowder.', [ swim, t('astral-spark', 'Astral Spark', `When you hit with a simple or martial weapon, deal more Force damage equal to your Proficiency Bonus. Once per turn. ${PB}`),
  t('firearms-mastery', 'Firearms Mastery', 'You are trained with all firearms and ignore their Loading property. Attacking at long range with one doesn’t give you Disadvantage.'), t('giff-hippo-build', 'Hippo Build', 'You have Advantage on Strength checks and Strength saves. You count as one size larger for how much you can carry, push, drag or lift.') ])
add(SJ, 'hadozee', 'Hadozee', 'A gliding ape folk with handy feet.', [ t('hadozee-climb', 'Climber', 'You have a Climb Speed equal to your Speed.'), t('dexterous-feet', 'Dexterous Feet', 'As a Bonus Action, pick up or use a simple object with your feet.'),
  t('hadozee-glide', 'Glide', 'When you fall at least 10 feet, use your Reaction to glide up to 5 feet sideways for every foot you drop, and take no damage from the fall. You can’t do this in heavy armor.'), t('hadozee-dodge', 'Hadozee Dodge', `When you take damage, use your Reaction to take 1d6 plus your Proficiency Bonus less. ${PB}`) ])
add(SJ, 'plasmoid', 'Plasmoid', 'Living ooze that can squeeze through a crack.', [ dark(60), t('plasmoid-amorphous', 'Amorphous', 'You can squeeze through a gap 1 inch wide if you aren’t wearing or carrying anything. You have Advantage on checks to start or escape a grapple.'), t('plasmoid-breath', 'Hold Breath', 'You can hold your breath for 1 hour.'), t('natural-resilience', 'Natural Resilience', 'You resist Acid and Poison damage and have Advantage on saves against being Poisoned.'),
  t('shape-self-plasmoid', 'Shape Self', 'As an action, form a head, arms and legs, or melt back into a blob. As a Bonus Action, stretch out a pseudopod up to 10 feet for 1 minute. It can handle small things and lift 10 pounds, but it can’t attack or use magic items.') ])
add(SJ, 'thri-kreen', 'Thri-kreen', 'Insect folk with four arms, a tough shell and no need for sleep.', [ dark(60), t('chameleon-carapace', 'Chameleon Carapace', 'With no armor on, your shell gives you a base Armor Class of 13 plus your Dexterity modifier. As an action, change its color to match what is around you. You have Advantage on Stealth checks to Hide there.'),
  t('secondary-arms', 'Secondary Arms', 'You have two smaller arms. They can handle small things and hold a weapon with the Light property. The app’s two-hand limit doesn’t know about them, so keep track of that yourself.'),
  t('thri-kreen-sleepless', 'Sleepless', 'You don’t need sleep, and can stay awake and do light things during a long rest.'), t('thri-kreen-telepathy', 'Thri-kreen Telepathy', 'You can’t speak other peoples’ languages out loud. Instead, speak by thought to willing creatures you can see within 120 feet.') ])

// ---------------------------------------------------------------- Dragonlance, Strixhaven, Theros, Ravnica
add('Dragonlance', 'kender', 'Kender', 'Small, fearless and very annoying to their enemies.', [ t('kender-fearless', 'Fearless', 'You have Advantage on saves against being Frightened. When you fail one, you can succeed instead, once per long rest.'), t('kender-aptitude', 'Kender Aptitude', 'You are trained in Insight, Investigation, Sleight of Hand, Stealth or Survival.'),
  t('kender-taunt', 'Taunt', `As a Bonus Action, mock a creature within 60 feet that can hear and understand you. It makes a Wisdom save against 8 plus your Proficiency Bonus plus your Intelligence, Wisdom or Charisma modifier. If it fails, it has Disadvantage on attacks against anyone but you until the start of your next turn. ${PB}`) ], one('Kender Aptitude', 'insight investigation sleight-of-hand stealth survival', 'sleight-of-hand stealth'))
add('Strixhaven', 'owlin', 'Owlin', 'Owl folk with silent wings and great night eyes.', [ dark(120), t('owlin-flight', 'Flight', 'You can fly at your Speed while you aren’t wearing medium or heavy armor.'), t('silent-feathers', 'Silent Feathers', 'You are trained in Stealth.') ], { knows: ['stealth'] })
add(TH, 'leonin', 'Leonin', 'Lion folk whose roar scares a whole crowd.', [ dark(60), claws('leonin-claws', 'Claws', '1d4', 'Slashing'), t('hunters-instincts', 'Hunter’s Instincts', 'You are trained in Athletics, Intimidation, Perception or Survival.'),
  t('daunting-roar', 'Daunting Roar', 'As a Bonus Action, roar. Creatures of your choice within 10 feet that can hear you make a Wisdom save against 8 plus your Proficiency Bonus plus your Constitution modifier, or they are Frightened of you until the end of your next turn. Once per short or long rest.') ], one('Hunter’s Instincts', 'athletics intimidation perception survival', 'perception athletics'), 35)
add(RV, 'loxodon', 'Loxodon', 'Elephant folk. Thick-skinned, calm, and good with a trunk.', [ build, t('loxodon-serenity', 'Loxodon Serenity', 'You have Advantage on saves against being Charmed or Frightened.'),
  t('natural-armor-hide', 'Natural Armor', 'Your hide gives you a base Armor Class of 12 plus your Constitution modifier. Use it when your armor would leave you lower. A shield still counts.'), t('trunk', 'Trunk', 'Your trunk reaches 5 feet and lifts up to 5 times your Strength in pounds. It can grapple, make Unarmed Strikes and work as a snorkel, but it can’t hold weapons or shields.'),
  t('keen-smell', 'Keen Smell', 'You have Advantage on Perception, Survival and Investigation checks that use smell.') ])
const grow = { glide: t('manta-glide', 'Manta Glide', 'When you fall, take 100 feet off the fall when working out its damage, and glide up to 2 feet sideways for every foot you drop.'), climb: t('nimble-climber', 'Nimble Climber', 'You have a Climb Speed equal to your Speed.'), water: t('underwater-adaptation', 'Underwater Adaptation', 'You can breathe air and water, and have a Swim Speed equal to your Speed.') }
add(RV, 'simic-hybrid', 'Simic Hybrid', 'Magic-made, with animal parts that keep growing.', [dark(60)], { lineage: ['Your first animal part', 'hybrid-climb'] }, 30, [
  { id: 'hybrid-glide', name: 'Manta glide', line: 'Glide down from high places.', traits: [grow.glide] }, { id: 'hybrid-climb', name: 'Nimble climber', line: 'Climb as fast as you walk.', traits: [grow.climb] }, { id: 'hybrid-water', name: 'Underwater adaptation', line: 'Swim fast and breathe water.', traits: [grow.water] } ])
LATER['simic-hybrid'] = { lv: 5, title: 'Your second animal part', help: 'Your body changes again.', rec: ['carapace', 'grappling-appendages'], opts: [
  t('carapace', 'Carapace', 'Your Armor Class goes up by 1 while you aren’t wearing heavy armor.'),
  t('grappling-appendages', 'Grappling Appendages', 'You grow two claws or tentacles. Their Unarmed Strikes deal 1d6 plus your Strength modifier Bludgeoning damage, and right after a hit, you can try to grapple the target as a Bonus Action. They can’t hold weapons or other things.'),
  t('acid-spit', 'Acid Spit', `As an action, spit at a creature or object you can see within 30 feet. It makes a Dexterity save against 8 plus your Constitution modifier plus your Proficiency Bonus, or it takes 2d10 Acid damage. That grows to 3d10 at level 11 and 4d10 at level 17. You can do this a number of times equal to your Constitution modifier, at least once, per long rest.`), grow.glide, grow.climb, grow.water ] }
add(RV, 'vedalken', 'Vedalken', 'Cool-headed and precise. Hard to sway, great at one skill.', [ t('vedalken-dispassion', 'Vedalken Dispassion', 'You have Advantage on Intelligence, Wisdom and Charisma saves.'),
  t('tireless-precision', 'Tireless Precision', 'You are trained in Arcana, History, Investigation, Medicine, Performance or Sleight of Hand, and with one tool. When you make a check with that skill or tool, roll a d4 and add it.'), t('partially-amphibious', 'Partially Amphibious', 'You can breathe underwater for up to 1 hour. Once per long rest.') ],
  { ...one('Tireless Precision', 'arcana history investigation medicine performance sleight-of-hand', 'investigation arcana', 'You add a d4 to its checks.'), tool: ['Tireless Precision: a tool', 'You add a d4 to its checks too.'] })

// ---------------------------------------------------------------- Fizban's Treasury of Dragons
const breath = (type: string, shape: string) => t(`fizban-breath-${type.toLowerCase()}`, `Breath Weapon: ${type}`, `When you take the Attack action, you can replace one attack with a breath of ${type} damage in ${shape}. Each creature there makes a Dexterity save against 8 plus your Constitution modifier plus your Proficiency Bonus. It takes 1d10 damage, or half if it succeeds. That grows to 2d10 at level 5, 3d10 at level 11 and 4d10 at level 17. ${PB}`)
const dragons = (kin: string, shape: string, l: [string, string][]): Line[] => l.map(([name, type]) => ({ id: `${kin}-${name.toLowerCase()}`, name, line: `${type} breath, and you resist ${type.toLowerCase()} damage.`, traits: [breath(type, shape), resist(type)] }))
for (const x of w('acid cold fire lightning poison force radiant psychic thunder necrotic')) TRAIT_USES[`fizban-breath-${x}`] = ['Breath Weapon', 'prof', 'long', `In place of an attack: breathe ${x} damage.`]
add(FZ, 'chromatic-dragonborn', 'Chromatic Dragonborn', 'Breathes a long line, and later ignores that damage.', [ t('chromatic-warding', 'Chromatic Warding', 'As an action, become immune to the damage type of your dragon for 1 minute. Once per long rest.', 5) ], { lineage: ['Which dragon?', 'chromatic-red'] }, 30,
  dragons('chromatic', 'a 30-foot Line that is 5 feet wide', [['Black', 'Acid'], ['Blue', 'Lightning'], ['Green', 'Poison'], ['Red', 'Fire'], ['White', 'Cold']]))
add(FZ, 'metallic-dragonborn', 'Metallic Dragonborn', 'Breathes a cone, and later a breath that weakens or shoves.', [ t('metallic-breath', 'Metallic Breath Weapon', 'When you take the Attack action, you can replace one attack with a second kind of breath in a 15-foot Cone. Its save is against the same number as your Breath Weapon. **Enervating:** each creature makes a Constitution save or is Incapacitated until the start of your next turn. **Repulsion:** each creature makes a Strength save or is pushed 20 feet and falls Prone. Once per long rest.', 5) ], { lineage: ['Which dragon?', 'metallic-gold'] }, 30,
  dragons('metallic', 'a 15-foot Cone', [['Brass', 'Fire'], ['Bronze', 'Lightning'], ['Copper', 'Acid'], ['Gold', 'Fire'], ['Silver', 'Cold']]))
add(FZ, 'gem-dragonborn', 'Gem Dragonborn', 'Breathes rare energy, speaks by thought, and later flies.', [ t('psionic-mind', 'Psionic Mind', 'You can speak by thought to any creature you can see within 30 feet. It understands you if it knows a language.'), t('gem-flight', 'Gem Flight', 'As a Bonus Action, grow ghostly wings for 1 minute. You can fly at your Speed and hover. Once per long rest.', 5) ], { lineage: ['Which dragon?', 'gem-sapphire'] }, 30,
  dragons('gem', 'a 15-foot Cone', [['Amethyst', 'Force'], ['Crystal', 'Radiant'], ['Emerald', 'Psychic'], ['Sapphire', 'Thunder'], ['Topaz', 'Necrotic']]))
