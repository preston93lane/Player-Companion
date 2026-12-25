// The subclasses that come from the books rather than the SRD.
import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill, choices, status } from '../src/rules/choices'
import { SPELL, WEAPON, subclasses } from '../src/rules/data'
import { abilities, alwaysReady, armorClass, canUseArmor, canUseWeapon, hasFeat, initiative, speed, attacks, casting, features, readySpells, resources, save, skill, slots, spellFor, castOf } from '../src/rules/engine'
import { BOOKS, OLDER, POWER, SAVANT, SUB_BOOK } from '../src/rules/books'
import { ARTIFICER_SPELLS, PLANS } from '../src/rules/books/artificer'
import { CLASS } from '../src/rules/meta'

const make = (classId: string, sub: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'elf', background: 'soldier', ...over, picks: { subclass: [sub], ...over.picks } } as Character)
const open = (c: Character) => choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)

it('the Artificer', () => {
  const c = make('artificer', 'armorer', 9), all = Object.keys(c.picks).filter(k => k.startsWith('plans:')).flatMap(k => c.picks[k])
  expect(all.length).toBe(6); expect(new Set(all).size).toBe(6)                    // 4, one at level 6, one from the Armorer
  expect(features(c).filter(f => f.from === 'Plan').length).toBe(6)
  expect(ARTIFICER_SPELLS.filter(i => !SPELL.has(i))).toEqual([]); expect(new Set(PLANS.map(p => p.id)).size).toBe(PLANS.length)
  expect(CLASS.artificer.spells.filter(i => !SPELL.get(i)?.cls.includes('artificer'))).toEqual([])
  expect(slots(c)).toEqual([{ lv: 1, n: 4 }, { lv: 2, n: 3 }, { lv: 3, n: 2 }])
  const arm = attacks(c).find(a => a.id === 'thunder-pulse')!, int = abilities(c).int.value
  expect(arm.hit!.value).toBe(Math.floor((int - 10) / 2) + 4 + 1)
  expect(canUseArmor(c, 'heavy')).toBe(true); expect(canUseArmor(make('artificer', 'alchemist', 9), 'heavy')).toBe(false)
  expect(canUseWeapon(make('artificer', 'battle-smith', 3), WEAPON.get('longsword')!)).toBe(true)
  expect(canUseWeapon(make('artificer', 'artillerist', 3), WEAPON.get('longbow')!)).toBe(true); expect(canUseWeapon(make('artificer', 'artillerist', 3), WEAPON.get('longsword')!)).toBe(false)
  expect(resources(c).find(r => r.name === 'Flash of Genius')!.max).toBe(Math.floor((int - 10) / 2))
})
it('Heroes of Faerûn', () => {
  const genie = make('paladin', 'oath-of-the-noble-genies', 3, { method: 'typed', base: { str: 15, dex: 12, con: 13, int: 8, wis: 10, cha: 14 }, gear: { ...blank().gear, equipped: [{ id: 'shield' }] } })
  expect(armorClass(genie).why.map(w => w.label)).toEqual(expect.arrayContaining(['Genie’s Splendor', 'Charisma', 'Shield']))
  const know = make('cleric', 'knowledge-domain', 6), two = know.picks['sub:know:both']
  expect(two.length).toBe(2); expect(two.every(x => skill(know, x).expert)).toBe(true); expect(save(know, 'int').trained).toBe(true)
  expect(readySpells(make('rogue', 'scion-of-the-three', 3)).find(r => r.id === 'blade-ward')!.ab).toBe('int')
  expect(readySpells(make('bard', 'college-of-the-moon', 3)).some(r => r.from === 'College of the Moon' && SPELL.get(r.id)!.cls.includes('druid'))).toBe(true)
  expect(canUseWeapon(make('wizard', 'bladesinger', 3), WEAPON.get('rapier')!)).toBe(true); expect(canUseWeapon(make('wizard', 'bladesinger', 3), WEAPON.get('greatsword')!)).toBe(false)
})
it('names and ids never clash', () => {
  expect(new Set(BOOKS.map(b => b.id)).size).toBe(BOOKS.length)
  expect(POWER.size).toBe(BOOKS.reduce((n, b) => n + b.powers.length, 0))
})
it('a fighter or rogue who borrows wizard spells', () => {
  for (const [cls, sub, cans] of [['fighter', 'eldritch-knight', 2], ['rogue', 'arcane-trickster', 3]] as const) {
    const at = (l: number) => make(cls, sub, l)
    expect(castOf(at(3))).toBe('int')
    expect(slots(at(3))).toEqual([{ lv: 1, n: 2 }])
    expect(slots(at(7))).toEqual([{ lv: 1, n: 4 }, { lv: 2, n: 2 }])
    expect(slots(at(20))).toEqual([{ lv: 1, n: 4 }, { lv: 2, n: 3 }, { lv: 3, n: 3 }, { lv: 4, n: 1 }])
    const own = (l: number, cantrip: boolean) => readySpells(at(l)).filter(r => !SPELL.get(r.id)!.lv === cantrip && !['Elf', 'Magic Initiate'].includes(r.from)).length
    expect(own(3, false)).toBe(3); expect(own(20, false)).toBe(13); expect(own(3, true)).toBe(cans); expect(own(10, true)).toBe(cans + 1)
    expect(casting(at(5))!.dc.value).toBeGreaterThan(8)
  }
  const plain = make('fighter', 'champion', 5)
  expect(slots(plain)).toEqual([]); expect(casting(plain)).toBeUndefined()
})
it('subclass numbers reach the sheet', () => {
  const dance = make('bard', 'college-of-dance', 5, { gear: { ...blank().gear, equipped: [] } })
  expect(armorClass(dance).why[0].label).toBe('Dazzling Footwork')
  expect(attacks(dance).find(a => a.id === 'unarmed')!.dmg).toMatch(/^1d8/)
  const gloom = make('ranger', 'gloom-stalker', 7)
  expect(save(gloom, 'wis').trained).toBe(true); expect(save(make('ranger', 'gloom-stalker', 6), 'wis').trained).toBe(false)
  const fey = make('ranger', 'fey-wanderer', 3)
  expect(skill(fey, 'intimidation').why.some(w => w.label === 'Otherworldly Glamour')).toBe(true)
  expect(attacks(make('rogue', 'soulknife', 3)).find(a => a.id === 'psychic-blade')!.mastery).toBe('Vex'); expect(WEAPON.get('psychic-blade')!.props).toContain('finesse')
  expect(resources(make('monk', 'warrior-of-mercy', 11)).some(r => r.name === 'Flurry of Healing and Harm')).toBe(true)
  expect(skill(make('monk', 'warrior-of-mercy', 3), 'medicine').trained).toBe(true)
  const ill = make('wizard', 'illusionist', 6)
  expect(spellFor(ill, 'minor-illusion').range).toBe('90 feet'); expect(alwaysReady(ill).find(r => r.id === 'summon-beast')!.free).toBe(1)
})
it('each school of wizard adds its own spells to the book', () => {
  for (const [sub, school] of Object.entries(SAVANT)) { const c = make('wizard', sub, 9); for (const k of ['savant:3', 'savant:5', 'savant:7', 'savant:9']) expect(c.picks[k].every(i => SPELL.get(i)!.school === school), `${sub} ${k}`).toBe(true) }
})

describe('the older books', () => {
  const at = (cls: string, sub: string, level: number, over: Partial<Character> = {}) => make(cls, sub, level, { method: 'typed', base: { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 16 }, ...over }), labels = (w: { why: { label: string }[] }) => w.why.map(x => x.label)
  it('come from a named book, and none repeat a newer one', () => {
    expect(OLDER.length).toBe(60); expect(OLDER.every(b => SUB_BOOK[b.id] === b.book)).toBe(true)
    const names = Object.keys(CLASS).flatMap(k => subclasses(k).map(s => s.name)); expect(new Set(names).size).toBe(names.length)
  })
  it('change the numbers they should', () => {
    expect(labels(initiative(at('rogue', 'swashbuckler', 3)))).toContain('Rakish Audacity')
    expect(labels(initiative(at('wizard', 'war-mage', 3)))).toContain('Tactical Wit')
    const watch = (l: number) => labels(initiative(at('paladin', 'oath-of-the-watchers', l))); expect(watch(6)).not.toContain('Aura of the Sentinel'); expect(watch(7)).toContain('Aura of the Sentinel')
    expect(speed(at('rogue', 'scout', 9)).value - speed(at('rogue', 'scout', 8)).value).toBe(10)
    const smith = (l: number) => at('cleric', 'forge-domain', l, { gear: { ...blank().gear, equipped: [{ id: 'chain-mail' }] } }); expect(canUseArmor(smith(3), 'heavy')).toBe(true); expect(armorClass(smith(6)).value - armorClass(smith(5)).value).toBe(1)
    expect(labels(skill(at('fighter', 'samurai', 7), 'persuasion'))).toContain('Elegant Courtier'); expect(save(at('fighter', 'samurai', 7), 'wis').trained).toBe(true)
  })
  it('teach the skills they should', () => {
    const scout = at('rogue', 'scout', 3); expect(['nature', 'survival'].every(s => skill(scout, s).expert)).toBe(true)
    expect(skill(at('cleric', 'arcana-domain', 3), 'arcana').trained).toBe(true); expect(skill(at('monk', 'way-of-the-drunken-master', 3), 'performance').trained).toBe(true)
    for (const [k, s, q] of [['fighter', 'cavalier', 'sub:cavalier:skills'], ['fighter', 'samurai', 'sub:samurai:skills'], ['fighter', 'arcane-archer', 'sub:archer:skills']]) { const c = at(k, s, 3); expect(c.picks[q].every(x => skill(c, x).trained), s).toBe(true) }
  })
  it('let picks build up', () => {
    const shots = (l: number) => features(at('fighter', 'arcane-archer', l)).filter(f => f.from === 'Arcane Shot'); expect(shots(3).length).toBe(2); expect(new Set(shots(18).map(f => f.id)).size).toBe(6)
    const c = at('fighter', 'rune-knight', 3), q = choices(c).find(q => q.key === 'sub:runes:3')!; expect(q.opts.find(o => o.id === 'storm')!.off).toBe('Needs level 7'); expect(features(at('fighter', 'rune-knight', 15)).filter(f => f.from === 'Rune').length).toBe(5)
    expect(resources(at('fighter', 'rune-knight', 15)).filter(r => / Rune$/.test(r.name)).map(r => r.max)).toEqual([2, 2, 2, 2, 2]); expect(resources(c).find(r => r.name === 'Fire Rune')!.max).toBe(1)
  })
  it('open the spells they should', () => {
    const cleric = (c: Character, l: number) => choices(c).find(q => q.key === `spell:${l}`)!.opts.some(o => o.id === 'guiding-bolt')
    expect(cleric(at('sorcerer', 'divine-soul', 3), 3)).toBe(true); expect(cleric(at('sorcerer', 'divine-soul', 3), 2)).toBe(false); expect(cleric(at('sorcerer', 'storm-sorcery', 3), 3)).toBe(false)
    const genie = (l: number) => { const c = at('warlock', 'genie-patron', l, { picks: { 'sub:genie': ['efreeti'] } }); return readySpells(c).map(r => r.id) }; expect(genie(3)).toContain('scorching-ray'); expect(genie(4)).not.toContain('fireball'); expect(genie(5)).toContain('fireball')
    expect(hasFeat(at('bard', 'college-of-swords', 3), 'dueling')).toBe(true); expect(choices(at('bard', 'college-of-swords', 3)).find(q => q.key === 'style:3')!.opts.length).toBe(2)
  })
  it('bring their own weapons', () => { for (const [k, s, id, dmg] of [['barbarian', 'path-of-the-beast', 'beast-claws', '1d6'], ['monk', 'way-of-the-sun-soul', 'sun-bolt', '1d8'], ['monk', 'way-of-the-astral-self', 'astral-arms', '1d8']]) expect(attacks(at(k, s, 5)).find(a => a.id === id)!.dmg.startsWith(dmg), id).toBe(true) })
})
