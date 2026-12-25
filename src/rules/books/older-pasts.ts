// Backgrounds from the older books. As the 2024 rules say for older backgrounds, they can raise any abilities, and those without a feat let you pick one.
import type { Past } from './more-origins'
export type PastExtra = { skills?: [count: number, from: string[]]; tools?: 'play' | 'either' | 'game'; langs?: number; speaks?: string[]; feats?: string[]; option?: string }
/** What each one leaves up to the player. */
export const BG_EXTRA: Record<string, PastExtra> = {}
export const OLDER_PASTS: Past[] = []
const w = (s: string) => s.split(' '), ANY = 'str dex con int wis cha'
const add = (book: string, id: string, name: string, feat: string, skills: string, tool: string, line: string, gear: string, gold: number, more: PastExtra = {}, arms = '') => {
  OLDER_PASTS.push([id, name, ANY, feat, skills, tool, line, arms, gear, gold, book]); BG_EXTRA[id] = more
}
const SC = 'Sword Coast', RL = 'Van Richten’s Guide', BG = 'Bigby Presents', BM = 'Book of Many Things', DL = 'Dragonlance', PS = 'Planescape', RV = 'Ravnica', SX = 'Strixhaven', WM = 'Wildemount', SJ = 'Spelljammer'
const NONE = 'None', LORE = w('arcana history religion')
add(SC, 'city-watch', 'City Watch', '', 'athletics insight', NONE, 'You kept the peace in a city.', 'uniform, horn, manacles, pouch', 10, { langs: 2 })
add(SC, 'clan-crafter', 'Clan Crafter', '', 'history insight', '', 'You learned your craft from dwarven masters.', 'artisan’s tools, maker’s mark chisel, 10 GP gem, traveler’s clothes, pouch', 5, { speaks: ['Dwarvish'] })
add(SC, 'cloistered-scholar', 'Cloistered Scholar', '', 'history', NONE, 'You studied in a great library.', 'scholar’s robes, writing kit, borrowed book, pouch', 10, { skills: [1, w('arcana nature religion')], langs: 2 })
add(SC, 'courtier', 'Courtier', '', 'insight persuasion', NONE, 'You learned how power works at court.', 'fine clothes, pouch', 5, { langs: 2 })
add(SC, 'faction-agent', 'Faction Agent', '', 'insight', NONE, 'You work for a group that spans the land.', 'faction badge, faction book, common clothes, pouch', 15, { skills: [1, w('arcana history investigation nature religion animal-handling medicine perception survival deception intimidation performance persuasion')], langs: 2 })
add(SC, 'far-traveler', 'Far Traveler', '', 'insight perception', '', 'You came from a land few here have heard of.', 'instrument or gaming set, maps of your homeland, 10 GP jewelry, traveler’s clothes, pouch', 5, { tools: 'game', langs: 1 })
add(SC, 'inheritor', 'Inheritor', '', 'survival', '', 'You were handed something important.', 'your inheritance, instrument or gaming set, traveler’s clothes, pouch', 15, { skills: [1, LORE], tools: 'game', langs: 1 })
add(SC, 'knight-of-the-order', 'Knight of the Order', '', 'persuasion', '', 'You swore yourself to an order of knights.', 'signet or banner, traveler’s clothes, pouch', 10, { skills: [1, w('arcana history nature religion')], tools: 'game', langs: 1 })
add(SC, 'mercenary-veteran', 'Mercenary Veteran', '', 'athletics persuasion', 'Gaming Set', 'You fought for whoever paid.', 'company uniform, insignia of rank, gaming set, pouch', 10)
add(SC, 'urban-bounty-hunter', 'Urban Bounty Hunter', '', '', 'Thieves’ Tools', 'You tracked down people in the city.', 'thieves’ tools, clothes for the job, pouch', 20, { skills: [2, w('deception insight persuasion stealth')] })
add(SC, 'uthgardt-tribe-member', 'Uthgardt Tribe Member', '', 'athletics survival', '', 'You grew up in a tribe of the wild north.', 'hunting trap, totem token, traveler’s clothes, pouch', 10, { tools: 'either', langs: 1 })
add(SC, 'waterdhavian-noble', 'Waterdhavian Noble', '', 'history persuasion', '', 'You come from a great family of Waterdeep.', 'fine clothes, signet ring, scroll of pedigree, skin of wine, purse', 20, { tools: 'game', langs: 1 })
add(RL, 'haunted-one', 'Haunted One', '', '', NONE, 'Something dark happened, and it follows you.', 'monster hunter’s pack, common clothes, special trinket', 0, { skills: [2, w('arcana investigation religion survival')], langs: 2 })
add(RL, 'investigator', 'Investigator', '', '', 'Disguise Kit, Thieves’ Tools', 'You solved strange cases.', 'magnifying glass, evidence from a past case, common clothes', 10, { skills: [2, w('insight investigation perception')] })
add(BG, 'giant-foundling', 'Giant Foundling', 'strike-of-the-giants', 'intimidation survival', NONE, 'Giants raised you.', 'backpack, stone from home, traveler’s clothes, pouch', 10, { speaks: ['Giant'], langs: 1 })
add(BG, 'rune-carver', 'Rune Carver', 'rune-shaper', 'history perception', '', 'You learned the old runes of the giants.', 'artisan’s tools, small knife, whetstone, common clothes, pouch', 10, { speaks: ['Giant'] })
add(BM, 'rewarded', 'Rewarded', '', 'insight persuasion', 'Gaming Set', 'Magic changed your luck for the better.', 'gaming set, ink, ink pen, 5 sheets of paper, signet ring, fine clothes, pouch', 18, { feats: w('lucky magic-initiate skilled'), langs: 1 })
add(BM, 'ruined', 'Ruined', '', 'stealth survival', 'Gaming Set', 'Magic took everything, and you kept going.', 'gaming set, cracked hourglass, rusty manacles, half-empty bottle, hunting trap, traveler’s clothes, pouch', 13, { feats: w('alert skilled tough'), langs: 1 })
add(DL, 'knight-of-solamnia', 'Knight of Solamnia', 'squire-of-solamnia', 'athletics survival', NONE, 'You train with an ancient order of knights.', 'insignia of rank, deck of cards, common clothes, pouch', 10, { langs: 2 })
add(DL, 'mage-of-high-sorcery', 'Mage of High Sorcery', 'initiate-of-high-sorcery', 'arcana history', NONE, 'You study under the three moons of magic.', 'ink, ink pen, common clothes, pouch', 10, { langs: 2 })
add(PS, 'gate-warden', 'Gate Warden', 'scion-of-the-outer-planes', 'persuasion survival', NONE, 'You grew up beside a door to another world.', 'ring of keys, blank book, ink, ink pen, traveler’s clothes, pouch', 10, { langs: 2 })
add(PS, 'planar-philosopher', 'Planar Philosopher', 'scion-of-the-outer-planes', 'arcana', NONE, 'You follow a grand idea about how everything works.', 'portal key, manifesto, common clothes, pouch', 10, { skills: [1, w('acrobatics animal-handling athletics deception history insight intimidation investigation medicine nature perception performance persuasion religion sleight-of-hand stealth survival')], langs: 2 })
add(RV, 'azorius-functionary', 'Azorius Functionary', '', 'insight intimidation', NONE, 'You enforced the law of the guilds.', 'Azorius insignia, law scroll, ink, ink pen, fine clothes, pouch', 10, { langs: 2 })
add(RV, 'boros-legionnaire', 'Boros Legionnaire', '', 'athletics intimidation', 'Gaming Set', 'You marched with an army of angels.', 'Boros insignia, angel feather, banner scrap, common clothes, pouch', 2, { langs: 1 })
add(RV, 'dimir-operative', 'Dimir Operative', '', 'deception stealth', 'Disguise Kit', 'You spied from the shadows.', 'Dimir insignia, 3 small knives, dark clothes', 0, { langs: 1 })
add(RV, 'golgari-agent', 'Golgari Agent', '', 'nature survival', 'Poisoner’s Kit', 'You come from the rot and growth below the city.', 'Golgari insignia, poisoner’s kit, pet beetle or spider, common clothes, pouch', 10, { langs: 1 })
add(RV, 'gruul-anarch', 'Gruul Anarch', '', 'animal-handling athletics', 'Herbalism Kit', 'You ran with clans that hate the city.', 'Gruul insignia, hunting trap, herbalism kit, boar skull, beast-hide cloak, traveler’s clothes, pouch', 10, { langs: 1 })
add(RV, 'izzet-engineer', 'Izzet Engineer', '', 'arcana investigation', '', 'You built things that mostly didn’t explode.', 'Izzet insignia, artisan’s tools, failed experiment, hammer, block and tackle, common clothes, pouch', 5, { langs: 1 })
add(RV, 'orzhov-representative', 'Orzhov Representative', '', 'intimidation religion', NONE, 'You collected debts for a church of ghosts.', 'Orzhov insignia, chain of ten gold coins, vestments, fine clothes, pouch', 10, { langs: 2 })
add(RV, 'rakdos-cultist', 'Rakdos Cultist', '', 'acrobatics performance', '', 'You performed in a demon’s circus.', 'Rakdos insignia, instrument, costume, hooded lantern, spiked chain, tinderbox, 10 torches, common clothes, bottle of red juice, pouch', 10, { tools: 'play', langs: 1 })
add(RV, 'selesnya-initiate', 'Selesnya Initiate', '', 'nature persuasion', '', 'You served the voice of the world-soul.', 'Selesnya insignia, healer’s kit, robes, common clothes, pouch', 5, { tools: 'either', langs: 1 })
add(RV, 'simic-scientist', 'Simic Scientist', '', 'arcana medicine', NONE, 'You tinkered with living things.', 'Simic insignia, book of notes, ink, ink pen, flask of oil, vial of acid, 3 vials of sea samples, bottle of slime, common clothes, pouch', 10, { langs: 2 })
const student = (id: string, name: string, skills: string, tool: string, line: string, gear: string, gold: number, more: PastExtra = {}) => add(SX, `${id}-student`, `${name} Student`, 'strixhaven-initiate', skills, tool, line, `ink, ink pen, ${gear}, school uniform, pouch`, gold, { option: id, ...more })
student('lorehold', 'Lorehold', 'history religion', NONE, 'You study the past, and talk to it.', 'hammer, hooded lantern, tinderbox, history book', 15, { langs: 2 })
student('prismari', 'Prismari', 'acrobatics performance', '', 'You study art made of fire and ice.', 'artisan’s tools or instrument', 10, { tools: 'either', langs: 1 })
student('quandrix', 'Quandrix', 'arcana nature', '', 'You study the math behind nature.', 'abacus, book of theory', 15, { langs: 1 })
student('silverquill', 'Silverquill', 'intimidation persuasion', NONE, 'You study the power of words.', 'book of poetry', 15, { langs: 2 })
student('witherbloom', 'Witherbloom', 'nature survival', 'Herbalism Kit', 'You study life, death and good stew.', 'book of plants, iron pot, herbalism kit', 15, { langs: 1 })
add(WM, 'grinner', 'Grinner', '', 'deception performance', '', 'You spread secret songs against tyrants.', 'fine clothes, disguise kit, instrument, smiling ring, pouch', 15, { tools: 'play' })
add(WM, 'volstrucker-agent', 'Volstrucker Agent', '', 'deception stealth', 'Poisoner’s Kit', 'You were trained as an empire’s hidden knife.', 'common clothes, black cloak, poisoner’s kit, pouch', 10, { langs: 1 })
add(SJ, 'astral-drifter', 'Astral Drifter', 'magic-initiate', 'insight religion', NONE, 'You floated between worlds and met a god.', 'traveler’s clothes, diary, ink, ink pen, pouch', 10, { langs: 2 })
add(SJ, 'wildspacer', 'Wildspacer', 'tough', 'athletics survival', 'Navigator’s Tools', 'You crewed a ship among the stars.', 'belaying pin, grappling hook, rope, traveler’s clothes, pouch', 10, {}, 'club')
add('Theros', 'athlete', 'Athlete', '', 'acrobatics athletics', NONE, 'You competed for glory.', 'bronze discus, lucky charm, traveler’s clothes, pouch', 10, { langs: 1 })
