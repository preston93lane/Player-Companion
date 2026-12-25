import { ARTIFICER_GIST, ARTIFICER_META } from './books/artificer'
import { MORE_FEAT_LINE } from './more-feats'
import { MORE_BG_LINE, MORE_BG_PACKS, MORE_SPECIES_LINE } from './origins'
// What the SRD tables don't say in a usable form: training, starter gear, and our own advice.
export type Ab = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
export const ABILITIES: { id: Ab; name: string; use: string }[] = [
  { id: 'str', name: 'Strength', use: 'Heavy weapons, climbing, shoving' },
  { id: 'dex', name: 'Dexterity', use: 'Bows, light blades, dodging, stealth, going first' },
  { id: 'con', name: 'Constitution', use: 'Hit points and holding on to spells' },
  { id: 'int', name: 'Intelligence', use: 'Knowledge, clues, wizard spells' },
  { id: 'wis', name: 'Wisdom', use: 'Noticing things, cleric, druid and ranger spells' },
  { id: 'cha', name: 'Charisma', use: 'Talking, bard, paladin, sorcerer and warlock spells' },
]
export const abName = (a: string) => ABILITIES.find(x => x.id === a)!.name

export const SKILLS: Record<string, [string, Ab, string]> = {
  acrobatics: ['Acrobatics', 'dex', 'Balance, tumble, escape'], 'animal-handling': ['Animal Handling', 'wis', 'Calm or read animals'],
  arcana: ['Arcana', 'int', 'Know about magic'], athletics: ['Athletics', 'str', 'Climb, swim, jump, grapple'],
  deception: ['Deception', 'cha', 'Lie convincingly'], history: ['History', 'int', 'Recall the past'],
  insight: ['Insight', 'wis', 'Tell if someone is lying'], intimidation: ['Intimidation', 'cha', 'Scare people'],
  investigation: ['Investigation', 'int', 'Work out clues'], medicine: ['Medicine', 'wis', 'Diagnose and stabilise'],
  nature: ['Nature', 'int', 'Know plants, beasts, weather'], perception: ['Perception', 'wis', 'Notice things. The most-rolled skill'],
  performance: ['Performance', 'cha', 'Entertain a crowd'], persuasion: ['Persuasion', 'cha', 'Win people over honestly'],
  religion: ['Religion', 'int', 'Know gods and rites'], 'sleight-of-hand': ['Sleight of Hand', 'dex', 'Pick pockets, palm things'],
  stealth: ['Stealth', 'dex', 'Stay unseen and unheard'], survival: ['Survival', 'wis', 'Track, forage, find the way'],
}
export const RARE_LANGUAGES = ['Abyssal', 'Celestial', 'Deep Speech', 'Infernal', 'Primordial', 'Sylvan', 'Undercommon']
export const LANGUAGES = ['Common Sign Language', 'Draconic', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc']
export const INSTRUMENTS = ['Bagpipes', 'Bodhran', 'Drum', 'Dulcimer', 'Flute', 'Horn', 'Lute', 'Lyre', 'Pan flute', 'Shawm', 'Viol']
export const ARTISAN = ["Alchemist's supplies", "Brewer's supplies", "Calligrapher's supplies", "Carpenter's tools", "Cartographer's tools", "Cobbler's tools", "Cook's utensils", "Glassblower's tools", "Jeweler's tools", "Leatherworker's tools", "Mason's tools", "Painter's supplies", "Potter's tools", "Smith's tools", "Tinker's tools", "Weaver's tools", "Woodcarver's tools"]
const w = (s: string) => s.split(' ')
export type Pack = { name: string; ids: string[]; also: string; gp: number }
export type ClassMeta = {
  line: string; plays: string[]; track: 1 | 2 | 3; array: number[]; main: Ab[]; skills: [number, string[]]; recSkills: string[]
  armor: string[]; martial: 'all' | 'light' | 'finesse' | 'none'; mastery: number[]; recMastery: string[]; cast?: Ab; spells: string[]; packs: Pack[]
}
const all = Object.keys(SKILLS)
// `array` is the SRD's suggested standard array in the order Str Dex Con Int Wis Cha.
export const CLASS: Record<string, ClassMeta> = {
  artificer: ARTIFICER_META,
  barbarian: { line: 'Get angry, hit hard, and shrug off damage that would drop anyone else.', plays: w('fight'), track: 1, array: [15, 13, 14, 10, 12, 8], main: ['str', 'con'],
    skills: [2, w('animal-handling athletics intimidation nature perception survival')], recSkills: w('athletics perception'), armor: w('light medium shield'), martial: 'all', mastery: [2, 3, 4], recMastery: w('greataxe handaxe maul javelin'), spells: [],
    packs: [{ name: 'Greataxe and handaxes', ids: w('greataxe handaxe'), also: "4 handaxes, explorer's pack", gp: 15 }, { name: 'Just the gold', ids: [], also: '', gp: 75 }] },
  bard: { line: 'Make your friends better, make your enemies worse, and talk your way into anything.', plays: w('magic help sneak'), track: 2, array: [8, 14, 12, 13, 10, 15], main: ['cha', 'dex'],
    skills: [3, all], recSkills: w('persuasion performance deception perception'), armor: w('light'), martial: 'none', mastery: [], recMastery: [], cast: 'cha',
    spells: w('vicious-mockery dancing-lights minor-illusion mage-hand healing-word dissonant-whispers charm-person faerie-fire hideous-laughter thunderwave invisibility hold-person suggestion shatter aid hypnotic-pattern fear dispel-magic bestow-curse polymorph dimension-door greater-invisibility freedom-of-movement mass-cure-wounds hold-monster greater-restoration dominate-person irresistible-dance mass-suggestion teleport forcecage power-word-stun dominate-monster foresight power-word-kill'),
    packs: [{ name: 'Leather armor and daggers', ids: w('leather-armor dagger'), also: "2 daggers, an instrument, entertainer's pack", gp: 19 }, { name: 'Just the gold', ids: [], also: '', gp: 90 }] },
  cleric: { line: 'Channel a god: heal, protect, and burn whatever needs burning.', plays: w('magic help fight'), track: 2, array: [14, 8, 13, 10, 15, 12], main: ['wis', 'con'],
    skills: [2, w('history insight medicine persuasion religion')], recSkills: w('insight medicine religion'), armor: w('light medium shield'), martial: 'none', mastery: [], recMastery: [], cast: 'wis',
    spells: w('sacred-flame guidance thaumaturgy light spare-the-dying bless cure-wounds guiding-bolt healing-word shield-of-faith spiritual-weapon aid lesser-restoration silence spirit-guardians revivify mass-healing-word dispel-magic banishment death-ward guardian-of-faith freedom-of-movement mass-cure-wounds greater-restoration flame-strike raise-dead heal harm heroes-feast fire-storm resurrection regenerate holy-aura sunburst mass-heal true-resurrection'),
    packs: [{ name: 'Chain shirt, shield and mace', ids: w('chain-shirt shield mace'), also: "holy symbol, priest's pack", gp: 7 }, { name: 'Just the gold', ids: [], also: '', gp: 110 }] },
  druid: { line: 'Turn into animals, command weather and plants, and heal in between.', plays: w('magic help'), track: 3, array: [8, 12, 14, 13, 15, 10], main: ['wis', 'con'],
    skills: [2, w('arcana animal-handling insight medicine nature perception religion survival')], recSkills: w('perception nature survival'), armor: w('light shield'), martial: 'none', mastery: [], recMastery: [], cast: 'wis',
    spells: w('produce-flame druidcraft guidance shillelagh starry-wisp faerie-fire cure-wounds entangle thunderwave animal-friendship goodberry healing-word moonbeam flaming-sphere pass-without-trace spike-growth heat-metal conjure-animals call-lightning dispel-magic plant-growth polymorph wall-of-fire ice-storm conjure-woodland-beings mass-cure-wounds greater-restoration wall-of-stone heal sunbeam fire-storm regenerate sunburst earthquake foresight shapechange'),
    packs: [{ name: 'Leather armor, shield and staff', ids: w('leather-armor shield sickle quarterstaff'), also: "druidic focus, explorer's pack, herbalism kit", gp: 9 }, { name: 'Just the gold', ids: [], also: '', gp: 50 }] },
  fighter: { line: 'Best with weapons and armor. Simple to start, and hard to put down.', plays: w('fight'), track: 1, array: [15, 14, 13, 8, 10, 12], main: ['str', 'con'],
    skills: [2, w('acrobatics animal-handling athletics history insight intimidation perception persuasion survival')], recSkills: w('athletics perception insight'), armor: w('light medium heavy shield'), martial: 'all', mastery: [3, 4, 5, 6], recMastery: w('greatsword flail javelin longsword longbow shortsword scimitar'), spells: [],
    packs: [{ name: 'Chain mail and greatsword', ids: w('chain-mail greatsword flail javelin'), also: "8 javelins, dungeoneer's pack", gp: 4 }, { name: 'Studded leather and longbow', ids: w('studded-leather-armor scimitar shortsword longbow'), also: "20 arrows, quiver, dungeoneer's pack", gp: 11 }, { name: 'Just the gold', ids: [], also: '', gp: 155 }] },
  monk: { line: 'Fast, unarmored, and landing more punches than anyone can count.', plays: w('fight sneak'), track: 2, array: [12, 15, 13, 10, 14, 8], main: ['dex', 'wis'],
    skills: [2, w('acrobatics athletics history insight religion stealth')], recSkills: w('acrobatics stealth insight'), armor: [], martial: 'light', mastery: [], recMastery: [], spells: [],
    packs: [{ name: 'Spear and daggers', ids: w('spear dagger'), also: "5 daggers, your tool or instrument, explorer's pack", gp: 11 }, { name: 'Just the gold', ids: [], also: '', gp: 50 }] },
  paladin: { line: 'An armored champion who smites, heals by touch, and keeps an oath.', plays: w('fight help magic'), track: 2, array: [15, 10, 13, 8, 12, 14], main: ['str', 'cha'],
    skills: [2, w('athletics insight intimidation medicine persuasion religion')], recSkills: w('athletics persuasion insight'), armor: w('light medium heavy shield'), martial: 'all', mastery: [2], recMastery: w('longsword javelin'), cast: 'cha',
    spells: w('bless shield-of-faith heroism searing-smite cure-wounds command divine-favor aid lesser-restoration find-steed magic-weapon revivify daylight dispel-magic create-food-and-water banishment death-ward aura-of-life greater-restoration raise-dead dispel-evil-and-good'),
    packs: [{ name: 'Chain mail, shield and longsword', ids: w('chain-mail shield longsword javelin'), also: "6 javelins, holy symbol, priest's pack", gp: 9 }, { name: 'Just the gold', ids: [], also: '', gp: 150 }] },
  ranger: { line: 'Track it, mark it, shoot it. At home anywhere outdoors.', plays: w('fight sneak magic'), track: 2, array: [12, 15, 13, 8, 14, 10], main: ['dex', 'wis'],
    skills: [3, w('animal-handling athletics insight investigation nature perception stealth survival')], recSkills: w('perception stealth survival nature'), armor: w('light medium shield'), martial: 'all', mastery: [2], recMastery: w('longbow shortsword'), cast: 'wis',
    spells: w('cure-wounds ensnaring-strike goodberry entangle longstrider jump pass-without-trace spike-growth aid lesser-restoration conjure-animals plant-growth dispel-magic daylight freedom-of-movement conjure-woodland-beings greater-restoration tree-stride'),
    packs: [{ name: 'Studded leather, blades and longbow', ids: w('studded-leather-armor scimitar shortsword longbow'), also: "20 arrows, quiver, druidic focus, explorer's pack", gp: 7 }, { name: 'Just the gold', ids: [], also: '', gp: 150 }] },
  rogue: { line: 'One perfect hit at the right moment, then gone. Great at skills.', plays: w('sneak fight'), track: 1, array: [12, 15, 13, 14, 10, 8], main: ['dex', 'con'],
    skills: [4, w('acrobatics athletics deception insight intimidation investigation perception persuasion sleight-of-hand stealth')], recSkills: w('stealth sleight-of-hand perception acrobatics investigation deception'), armor: w('light'), martial: 'finesse', mastery: [2], recMastery: w('shortsword shortbow dagger'), spells: [],
    packs: [{ name: 'Leather armor, shortsword and shortbow', ids: w('leather-armor dagger shortsword shortbow'), also: "2 daggers, 20 arrows, quiver, thieves' tools, burglar's pack", gp: 8 }, { name: 'Just the gold', ids: [], also: '', gp: 100 }] },
  sorcerer: { line: 'Magic in your blood. Fewer spells, but you can bend how they work.', plays: w('magic'), track: 3, array: [10, 13, 14, 8, 12, 15], main: ['cha', 'con'],
    skills: [2, w('arcana deception insight intimidation persuasion religion')], recSkills: w('arcana persuasion deception'), armor: [], martial: 'none', mastery: [], recMastery: [], cast: 'cha',
    spells: w('sorcerous-burst light prestidigitation shocking-grasp fire-bolt mage-hand burning-hands detect-magic shield magic-missile mage-armor scorching-ray misty-step mirror-image web fireball haste counterspell fly wall-of-fire greater-invisibility dimension-door polymorph cone-of-cold hold-monster wall-of-stone chain-lightning disintegrate delayed-blast-fireball teleport incendiary-cloud sunburst meteor-swarm wish'),
    packs: [{ name: 'Spear and daggers', ids: w('spear dagger'), also: "2 daggers, arcane focus, dungeoneer's pack", gp: 28 }, { name: 'Just the gold', ids: [], also: '', gp: 50 }] },
  warlock: { line: 'You made a deal. A few strong spells that come back quickly, and one great blast.', plays: w('magic sneak'), track: 2, array: [8, 14, 13, 12, 10, 15], main: ['cha', 'con'],
    skills: [2, w('arcana deception history intimidation investigation nature religion')], recSkills: w('arcana deception intimidation'), armor: w('light'), martial: 'none', mastery: [], recMastery: [], cast: 'cha',
    spells: w('eldritch-blast prestidigitation minor-illusion mage-hand hex charm-person hellish-rebuke misty-step hold-person invisibility mirror-image counterspell hypnotic-pattern fly fear dimension-door banishment blight hold-monster dream contact-other-plane scrying circle-of-death true-seeing forcecage plane-shift power-word-stun demiplane foresight power-word-kill'),
    packs: [{ name: 'Leather armor, sickle and daggers', ids: w('leather-armor sickle dagger'), also: "2 daggers, arcane focus, a book, scholar's pack", gp: 15 }, { name: 'Just the gold', ids: [], also: '', gp: 100 }] },
  wizard: { line: 'The biggest spell list there is. There is one for every problem.', plays: w('magic'), track: 3, array: [8, 12, 13, 15, 14, 10], main: ['int', 'con'],
    skills: [2, w('arcana history insight investigation medicine nature religion')], recSkills: w('arcana investigation history'), armor: [], martial: 'none', mastery: [], recMastery: [], cast: 'int',
    spells: w('fire-bolt light mage-hand ray-of-frost prestidigitation shield magic-missile mage-armor sleep detect-magic feather-fall thunderwave find-familiar misty-step scorching-ray web invisibility mirror-image hold-person fireball counterspell haste fly dispel-magic hypnotic-pattern polymorph greater-invisibility wall-of-fire dimension-door banishment ice-storm cone-of-cold wall-of-force hold-monster scrying telekinesis chain-lightning disintegrate globe-of-invulnerability delayed-blast-fireball teleport forcecage maze sunburst power-word-stun wish meteor-swarm foresight'),
    packs: [{ name: 'Daggers, staff and spellbook', ids: w('dagger quarterstaff'), also: "2 daggers, robe, spellbook, scholar's pack", gp: 5 }, { name: 'Just the gold', ids: [], also: '', gp: 55 }] },
}
export const BG_PACKS: Record<string, Pack> = {
  ...MORE_BG_PACKS,
  acolyte: { name: '', ids: [], also: "calligrapher's supplies, prayer book, holy symbol, parchment, robe", gp: 8 },
  criminal: { name: '', ids: ['dagger'], also: "2 daggers, thieves' tools, crowbar, 2 pouches, traveler's clothes", gp: 16 },
  sage: { name: '', ids: ['quarterstaff'], also: "calligrapher's supplies, history book, parchment, robe", gp: 8 },
  soldier: { name: '', ids: ['spear', 'shortbow'], also: "20 arrows, gaming set, healer's kit, quiver, traveler's clothes", gp: 14 },
}
export const BG_LINE: Record<string, string> = {
  ...MORE_BG_LINE,
  acolyte: 'You served in a temple.', criminal: 'You made a living outside the law.', sage: 'You spent years among books.', soldier: 'You were trained for war.',
}
export const SPECIES_LINE: Record<string, string> = {
  ...MORE_SPECIES_LINE,
  dragonborn: 'Breathe fire, lightning or worse, and later sprout wings.', dwarf: 'Extra hit points, resists poison, senses through stone.',
  elf: 'Hard to charm, sharp senses, and a few spells for free.', gnome: 'Shrugs off mental magic, with a little magic of its own.',
  goliath: "Fast and big, with a giant's gift to use in fights.", halfling: 'Rerolls every 1 on a d20, and slips past bigger folk.',
  human: 'An extra skill, an extra feat, and Heroic Inspiration every day.', orc: 'Dash as a bonus action, and refuse to go down once a day.',
  tiefling: 'Resists fire, poison or necrotic damage, with infernal spells.',
}
export const MASTERY_LINE: Record<string, string> = {
  Cleave: 'Hit a second enemy next to the first', Graze: 'Deal a little damage even on a miss', Nick: 'Your off-hand attack is part of the action', Push: 'Shove the target 10 feet',
  Sap: "Spoil the target's next attack", Slow: 'Cut its speed by 10 feet', Topple: 'Knock it down if it fails a save', Vex: 'Advantage on your next attack against it',
}
export const FEAT_LINE: Record<string, string> = {
  ...MORE_FEAT_LINE,
  alert: 'Act sooner in every fight, and swap places in the order with a friend.', 'magic-initiate': 'Two cantrips and one spell a day from another class.', 'savage-attacker': 'Once a turn, roll weapon damage twice and keep the better.',
  skilled: 'Three more skills.', 'ability-score-improvement': 'Raise one ability by 2, or two by 1. The steady choice.', grappler: 'Punch and grab in one hit, then attack the target with Advantage.',
  archery: '+2 to hit with ranged weapons.', defense: '+1 Armor Class while wearing armor.', 'great-weapon-fighting': 'Low damage rolls on two-handed weapons count as 3.', 'two-weapon-fighting': 'Add your ability to off-hand damage.',
  'boon-of-combat-prowess': 'Once a turn, turn a miss into a hit.', 'boon-of-dimensional-travel': 'Teleport 30 feet after you attack or cast.', 'boon-of-fate': 'Nudge any nearby d20 roll up or down by 2d4.',
  'boon-of-irresistible-offense': 'Your weapon damage ignores resistance, and 20s hit harder.', 'boon-of-spell-recall': 'Sometimes a spell costs no slot.', 'boon-of-the-night-spirit': 'Turn invisible in the dark, and resist most damage there.', 'boon-of-truesight': 'See through illusions, darkness and invisibility.',
}
// One plain line per feature, shown before the rules text.
export const GIST: Record<string, string> = Object.assign(Object.fromEntries(`
barbarian_rage|Bonus action. Take half damage from weapons and hit harder with Strength.
barbarian_unarmored-defense|Without armor, your Armor Class uses Dexterity and Constitution.
barbarian_weapon-mastery|Your chosen weapons do something extra when they hit.
barbarian_danger-sense|Advantage on Dexterity saves, such as dodging a fireball.
barbarian_reckless-attack|Attack with Advantage, but enemies get Advantage on you too.
barbarian_primal-knowledge|One more skill, and use Strength for some skills while raging.
barbarian_extra-attack|Attack twice each time you take the Attack action.
barbarian_fast-movement|Move 10 feet farther when not in heavy armor.
barbarian_feral-instinct|Advantage on initiative.
barbarian_instinctive-pounce|Move up to half your speed as you start raging.
barbarian_brutal-strike|Give up Advantage to deal extra damage and push or slow the target.
barbarian_relentless-rage|While raging, a save can keep you standing at 0 HP.
barbarian_improved-brutal-strike|More ways to use Brutal Strike.
barbarian_persistent-rage|Your rage lasts, and you can refill it when a fight starts.
barbarian_improved-brutal-strike-enhanced|Brutal Strike hits harder and can do two things at once.
barbarian_indomitable-might|Your Strength rolls are never lower than your Strength score.
barbarian_primal-champion|Strength and Constitution go up by 4.
path-of-the-berserker_frenzy|Reckless attacks while raging deal extra dice of damage once a turn.
path-of-the-berserker_mindless-rage|You can't be charmed or frightened while raging.
path-of-the-berserker_retaliation|Reaction: hit back at someone next to you who hurt you.
path-of-the-berserker_intimidating-presence|Bonus action: frighten everyone close to you.
bard_bardic-inspiration|Bonus action: give a friend a die they can add to a failed roll.
bard_expertise|Double your proficiency bonus in two skills.
bard_jack-of-all-trades|Add half your proficiency to skills you don't have.
bard_font-of-inspiration|Inspiration comes back on a short rest, or for a spell slot.
bard_countercharm|Reaction: let a friend reroll a save against being charmed or frightened.
bard_magical-secrets|Choose from the cleric, druid and wizard spell lists too.
bard_superior-inspiration|Start every fight with at least two inspiration dice.
bard_words-of-creation|Two of the strongest spells, always ready, on two targets.
college-of-lore_bonus-proficiencies|Three more skills.
college-of-lore_cutting-words|Reaction: subtract your inspiration die from an enemy's roll.
college-of-lore_magical-discoveries|Two spells from other classes, always ready.
college-of-lore_peerless-skill|Use an inspiration die on your own failed roll.
cleric_divine-order|Choose armor and weapons, or an extra cantrip.
cleric_channel-divinity|Heal, harm, or drive off undead, a few times a day.
cleric_sear-undead|Turn Undead now also burns them.
cleric_blessed-strikes|Extra damage with weapons or cantrips.
cleric_divine-intervention|Once a day, cast a cleric spell for free.
cleric_improved-blessed-strikes|Your Blessed Strikes choice gets stronger.
cleric_greater-divine-intervention|Divine Intervention can be a Wish.
life-domain_disciple-of-life|Your healing spells heal more.
life-domain_life-domain-spells|Healing and protection spells that are always ready.
life-domain_preserve-life|Channel Divinity: split a pool of healing between hurt friends.
life-domain_blessed-healer|Healing someone else heals you too.
life-domain_supreme-healing|Your healing dice always roll their maximum.
druid_druidic|You know the druids' secret language, and can talk to animals.
druid_primal-order|Choose an extra cantrip, or armor and weapons.
druid_wild-companion|Spend a Wild Shape to call an animal friend.
druid_wild-shape|Bonus action: turn into an animal you know.
druid_wild-resurgence|Trade spell slots for Wild Shape uses, or the other way.
druid_elemental-fury|Extra damage with cantrips or weapons.
druid_improved-elemental-fury|Your Elemental Fury choice gets stronger.
druid_beast-spells|Cast spells while in animal form.
druid_archdruid|Never run out of Wild Shape.
circle-of-the-land_lands-aid|Spend a Wild Shape to hurt enemies and heal a friend at once.
circle-of-the-land_spell-list|Extra spells set by the kind of land you choose each day.
circle-of-the-land_natural-recovery|Cast a circle spell free, and get slots back on a short rest.
circle-of-the-land_natures-ward|Immune to poison, and resist one damage type.
circle-of-the-land_natures-sanctuary|Call up trees that give your side cover.
fighter_fighting-style|A permanent bonus for the way you fight.
fighter_second-wind|Bonus action: heal yourself.
fighter_weapon-mastery|Your chosen weapons do something extra when they hit.
fighter_tactical-mind|Spend a Second Wind to rescue a failed ability check.
fighter_action-surge|Once per rest, take a whole extra action.
fighter_extra-attack|Attack twice each time you take the Attack action.
fighter_tactical-shift|Second Wind also lets you move safely.
fighter_tactical-master|Swap a weapon's mastery for push, sap or slow.
fighter_indomitable|Reroll a failed save with a big bonus.
fighter_two-extra-attacks|Attack three times each time you take the Attack action.
fighter_studied-attacks|After you miss, your next attack on that target has Advantage.
fighter_three-extra-attacks|Attack four times each time you take the Attack action.
champion_improved-critical|Critical hits on a 19 or 20.
champion_remarkable-athlete|Advantage on initiative and Athletics.
champion_additional-fighting-style|A second fighting style.
champion_heroic-warrior|Gain Heroic Inspiration every turn in a fight.
champion_superior-critical|Critical hits on 18, 19 or 20.
champion_survivor|Heal every turn while badly hurt.
monk_martial-arts|Punch as a bonus action, using Dexterity and a bigger die.
monk_unarmored-defense|Without armor, your Armor Class uses Dexterity and Wisdom.
monk_monks-focus|Focus points for extra punches, dodging, or dashing.
monk_uncanny-metabolism|Once a day, refill Focus and heal when a fight starts.
monk_unarmored-movement|You move faster, and it keeps growing.
monk_deflect-attacks|Reaction: reduce a hit's damage, and maybe throw it back.
monk_slow-fall|Reaction: take far less damage from falling.
monk_extra-attack|Attack twice each time you take the Attack action.
monk_stunning-strike|Once a turn, spend Focus to try to stun what you hit.
monk_empowered-strikes|Your punches can deal force damage.
monk_evasion|Dodge area effects: half damage at worst, often none.
monk_acrobatic-movement|Run up walls and across water.
monk_heightened-focus|Your Focus moves all get better.
monk_self-restoration|Shake off charm, fear or poison at the end of your turn.
monk_deflect-energy|Deflect Attacks works on any damage type.
monk_disciplined-survivor|Proficient in every saving throw.
monk_perfect-focus|Start every fight with at least 4 Focus.
monk_superior-defense|Spend Focus to resist nearly all damage for a minute.
monk_body-and-mind|Dexterity and Wisdom go up by 4.
warrior-of-the-open-hand_open-hand-technique|Flurry punches can push, trip or rattle the target.
warrior-of-the-open-hand_wholeness-of-body|Bonus action: heal yourself.
warrior-of-the-open-hand_fleet-step|Step of the Wind comes free with other bonus actions.
warrior-of-the-open-hand_quivering-palm|Plant a deadly vibration and set it off when you like.
paladin_lay-on-hands|A pool of healing you give by touch, as a bonus action.
paladin_weapon-mastery|Your chosen weapons do something extra when they hit.
paladin_fighting-style|A permanent bonus for the way you fight.
paladin_paladins-smite|Divine Smite is always ready, with one free use a day.
paladin_channel-divinity|Sense holy and unholy things, plus your oath's powers.
paladin_extra-attack|Attack twice each time you take the Attack action.
paladin_faithful-steed|Call a magical mount, free once a day.
paladin_aura-of-protection|You and friends near you add your Charisma to every save.
paladin_abjure-foes|Channel Divinity: frighten enemies so they can barely act.
paladin_aura-of-courage|You and friends near you can't be frightened.
paladin_radiant-strikes|Every weapon hit deals extra radiant damage.
paladin_restoring-touch|Lay On Hands also removes conditions.
paladin_aura-expansion|Your auras reach 30 feet.
oath-of-devotion_sacred-weapon|Channel Divinity: add Charisma to your attack rolls.
oath-of-devotion_spells|Protective spells that are always ready.
oath-of-devotion_aura-of-devotion|You and friends near you can't be charmed.
oath-of-devotion_smite-of-protection|Smiting gives your side cover.
oath-of-devotion_holy-nimbus|Bonus action: your aura burns enemies.
ranger_favored-enemy|Hunter's Mark is always ready, with free uses each day.
ranger_weapon-mastery|Your chosen weapons do something extra when they hit.
ranger_deft-explorer|Double proficiency in one skill, and two more languages.
ranger_fighting-style|A permanent bonus for the way you fight.
ranger_extra-attack|Attack twice each time you take the Attack action.
ranger_roving|Move faster, and climb and swim at full speed.
ranger_expertise|Double proficiency in two more skills.
ranger_tireless|Give yourself temporary hit points, and rest off exhaustion.
ranger_relentless-hunter|Damage can't break your Hunter's Mark.
ranger_natures-veil|Bonus action: turn invisible briefly.
ranger_precise-hunter|Advantage against whatever you've marked.
ranger_feral-senses|Sense creatures you can't see within 30 feet.
ranger_foe-slayer|Hunter's Mark deals a bigger die.
hunter_hunters-lore|See a marked creature's strengths and weaknesses.
hunter_hunters-prey|Extra damage to hurt enemies, or an extra attack on a group.
hunter_defensive-tactics|Get safer when leaving a fight, or when hit repeatedly.
hunter_superior-hunters-prey|Hunter's Mark damage spreads to a second enemy.
hunter_superior-hunters-defense|Reaction: resist the damage you just took.
rogue_sneak-attack|Once a turn, deal extra damage when you have Advantage or a friend is next to the target.
rogue_expertise|Double proficiency in two skills.
rogue_thieves-cant|You know thieves' secret signs, and one more language.
rogue_weapon-mastery|Your chosen weapons do something extra when they hit.
rogue_cunning-action|Dash, Disengage or Hide as a bonus action.
rogue_steady-aim|Stand still to get Advantage on your next attack.
rogue_cunning-strike|Trade sneak attack dice to poison, trip, or slip away.
rogue_uncanny-dodge|Reaction: halve the damage from one attack.
rogue_evasion|Dodge area effects: half damage at worst, often none.
rogue_reliable-talent|Rolls of 9 or lower count as 10 on skills you have.
rogue_improved-cunning-strike|Use two Cunning Strike effects at once.
rogue_devious-strikes|New effects: daze, knock out, or blind.
rogue_slippery-mind|Proficient in Wisdom and Charisma saves.
rogue_elusive|Nobody gets Advantage against you.
rogue_stroke-of-luck|Once per rest, turn a failed roll into a 20.
thief_fast-hands|Bonus action: pick a lock, pick a pocket, or use an item.
thief_second-story-work|Climb at full speed and jump with Dexterity.
thief_supreme-sneak|Attack from hiding and stay hidden.
thief_use-magic-device|Use more magic items, and scrolls you shouldn't be able to.
thief_thiefs-reflexes|Take two turns in the first round.
sorcerer_innate-sorcery|Bonus action: your spells get harder to resist for a minute.
sorcerer_font-of-magic|Sorcery points, which can become spell slots and back.
sorcerer_metamagic|Spend sorcery points to change how a spell works.
sorcerer_sorcerous-restoration|Get some sorcery points back on a short rest.
sorcerer_sorcery-incarnate|Restart Innate Sorcery with points, and use two Metamagics at once.
sorcerer_arcane-apotheosis|One free Metamagic each turn during Innate Sorcery.
draconic-sorcery_draconic-resilience|More hit points, and scales for armor.
draconic-sorcery_draconic-spells|Dragon-themed spells that are always ready.
draconic-sorcery_elemental-affinity|Resist one element, and add Charisma to its damage.
draconic-sorcery_dragon-wings|Bonus action: fly at 60 feet.
draconic-sorcery_dragon-companion|Summon a dragon without the usual cost.
warlock_eldritch-invocations|Permanent magical tricks you pick from a list.
warlock_pact-magic|Few spell slots, always at full strength, back on a short rest.
warlock_magical-cunning|Once a day, take a minute to get slots back.
warlock_contact-patron|Ask your patron questions, free once a day.
warlock_mystic-arcanum|A very strong spell, once a day, without a slot.
warlock_eldritch-master|Magical Cunning gives back every slot.
fiend-patron_dark-ones-blessing|Gain temporary hit points when an enemy near you drops.
fiend-patron_fiend-spells|Fire and command spells that are always ready.
fiend-patron_dark-ones-own-luck|Add a d10 to a check or save after seeing the roll.
fiend-patron_fiendish-resilience|Resist one damage type, chosen at each rest.
fiend-patron_hurl-through-hell|Once a day, send what you hit through the Lower Planes.
wizard_arcane-recovery|Once a day, get spell slots back on a short rest.
wizard_ritual-adept|Cast the ritual spells in your book without a slot, by taking 10 more minutes.
wizard_memorize-spell|Not needed here: every spell in your book is always ready.
wizard_scholar|Double proficiency in one field of study.
wizard_spell-mastery|Cast one level 1 and one level 2 spell as often as you like.
wizard_signature-spells|Two level 3 spells always ready, each free once per rest.
inv_agonizing-blast|Add Charisma to the damage of one cantrip. Most warlocks take this.
inv_armor-of-shadows|Cast Mage Armor on yourself for free.
inv_ascendant-step|Float up and down with Levitate for free.
inv_devils-sight|See normally in darkness, even magical darkness.
inv_devouring-blade|Your pact weapon attacks three times instead of two.
inv_eldritch-mind|Advantage on saves to keep a spell going when you are hit.
inv_eldritch-smite|Spend a slot on a pact weapon hit for big extra damage, and knock the target down.
inv_eldritch-spear|One cantrip reaches hundreds of feet.
inv_fiendish-vigor|Give yourself temporary hit points for free.
inv_gaze-of-two-minds|Bonus action: see and hear through a willing friend.
inv_gift-of-the-depths|Breathe underwater and swim at full speed.
inv_gift-of-the-protectors|Friends named in your book stay up at 1 HP instead of dropping, once a day.
inv_investment-of-the-chain-master|Your familiar flies or swims, and fights much better.
inv_lessons-of-the-first-ones|Take one starting feat.
inv_lifedrinker|Pact weapon hits deal extra damage and can heal you.
inv_mask-of-many-faces|Change how you look with Disguise Self, as often as you like.
inv_master-of-myriad-forms|Change your body with Alter Self, as often as you like.
inv_misty-visions|Make silent illusions as often as you like.
inv_one-with-shadows|Turn invisible for free while in dim light or darkness.
inv_otherworldly-leap|Jump much farther, for free.
inv_pact-of-the-blade|Bonus action: summon a weapon that uses Charisma to hit.
inv_pact-of-the-chain|A magical familiar, such as an imp or a pseudodragon, that can attack.
inv_pact-of-the-tome|A magic book with three more cantrips and two rituals.
inv_repelling-blast|One attack cantrip also pushes targets back 10 feet.
inv_thirsting-blade|Attack twice with your pact weapon.
inv_visions-of-distant-realms|Scout with an invisible eye, for free.
inv_whispers-of-the-grave|Question the dead, for free.
inv_witch-sight|See through illusions and invisibility within 30 feet.
meta_careful-spell|Keep friends safe from your own area spells.
meta_distant-spell|Double a spell's range, or cast a touch spell from 30 feet.
meta_empowered-spell|Reroll low damage dice.
meta_extended-spell|Make a spell last twice as long.
meta_heightened-spell|Give one target Disadvantage on its save.
meta_quickened-spell|Cast an action spell as a bonus action.
meta_seeking-spell|Reroll a spell attack that missed.
meta_subtle-spell|Cast without words or gestures, so nobody notices.
meta_transmuted-spell|Swap a spell's damage type.
meta_twinned-spell|Add a second target to spells that allow it at higher levels.
evoker_evocation-savant|Extra evocation spells for your spellbook.
evoker_potent-cantrip|Your cantrips deal half damage even when they fail.
evoker_sculpt-spells|Keep friends safe inside your own blasts.
evoker_empowered-evocation|Add Intelligence to evocation damage.
evoker_overchannel|Deal maximum damage with a spell, at a price.
`.trim().split('\n').map(l => l.split('|') as [string, string])), ARTIFICER_GIST)
