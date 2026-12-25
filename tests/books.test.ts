// The subclasses that come from the books rather than the SRD.
import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill, choices, prune, status } from '../src/rules/choices'
import { SPELL, SUB_GIST, WEAPON } from '../src/rules/data'
import { abilities, alwaysReady, armorClass, canUseArmor, canUseWeapon, attacks, casting, features, readySpells, resources, save, skill, slots, spellFor, subclassHits, castOf } from '../src/rules/engine'
import { BOOKS, POWER, SAVANT } from '../src/rules/books'
import { ARTIFICER_SPELLS, PLANS } from '../src/rules/books/artificer'
import { CLASS } from '../src/rules/meta'

const make = (classId: string, sub: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'elf', background: 'soldier', ...over, picks: { subclass: [sub], ...over.picks } } as Character)
const open = (c: Character) => choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)

describe('every book subclass', () => {
  for (const b of BOOKS) it(b.name, () => {
    expect(b.powers.length).toBeGreaterThan(2)
    for (const ids of Object.values(b.spells ?? {})) for (const id of ids.split(' ')) expect(SPELL.has(id), id).toBe(true)
    for (const id of Object.keys(b.free ?? {})) expect(Object.values(b.spells!).join(' ').split(' '), id).toContain(id)
    for (const f of b.powers) { expect(f.line.length, f.name).toBeLessThan(95); expect(/[—→]/.test(f.line + f.text), f.name).toBe(false) }
    for (const l of [3, 4, 6, 7, 10, 11, 14, 17, 20]) {
      const c = make(b.cls, b.id, l), r = resources(c), names = new Set(r.map(x => x.name.replace(/ \(.*/, '')))
      expect(open(c), `level ${l}`).toEqual([])
      expect(prune(c).picks, `level ${l}`).toEqual(c.picks)
      expect(new Set(r.map(x => x.name)).size).toBe(r.length)
      expect(r.every(x => x.max > 0 && x.what)).toBe(true)
      const mine = features(c).filter(f => f.from === b.name)
      expect(mine.length).toBe(b.powers.filter(f => f.lv <= l && f.name !== 'Spellcasting').length)
      for (const f of mine) { expect(SUB_GIST[f.id]).toBeTruthy(); if (f.spends) expect(names.has(f.spends.replace(/ \(.*/, '')), `${f.name} spends ${f.spends}`).toBe(true) }
      expect(readySpells(c).every(s => s.ab)).toBe(true)
      for (const h of [...subclassHits(c), ...subclassHits(c, true)]) expect(h.dice).toMatch(/^(\d+d\d+( \+ \d+)?|\d+)$/)
    }
  })
})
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
