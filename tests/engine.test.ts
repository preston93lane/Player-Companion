import { MANEUVERS, isManeuver } from '../src/rules/battle-master'
import { maneuvers, maneuverSave, spellDice, spellFor } from '../src/rules/engine'
import { describe, expect, it } from 'vitest'
import { blank, type Character, type Worn } from '../src/rules/character'
import { autofill, choices, prune, status } from '../src/rules/choices'
import { arrayFor } from './helpers'
import { D, FEAT, SPELL, SUB_GIST } from '../src/rules/data'
import { abilities, adept, armorClass, attacks, canUseArmor, casting, equipped, features, freeHands, gains, hitPoints, initiative, readySpells, resources, save, skill, slots, speed, swapGear } from '../src/rules/engine'
import { breakUp } from '../src/ui/bits'
import { ABILITIES, CLASS, FEAT_LINE, GIST } from '../src/rules/meta'

const made = new Map<string, Character>()
const make = (classId: string, level: number, over: Partial<Character> = {}): Character => {
  const key = JSON.stringify([classId, level, over])
  if (!made.has(key)) made.set(key, build(classId, level, over))
  return made.get(key)!
}
const build = (classId: string, level: number, over: Partial<Character>): Character =>
  autofill({ ...blank(), id: 't', name: 'Test', classId, level, species: 'orc', background: 'soldier', base: arrayFor(classId), ...over })
const open = (c: Character) => choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)

describe('every class, every level', () => {
  for (const id of Object.keys(CLASS)) it(id, () => {
    let up = make(id, 1)
    for (let l = 1; l <= 20; l++) {
      const c = make(id, l)
      expect(open(c), `${id} ${l} created directly`).toEqual([])
      if (l > 1) up = autofill({ ...up, level: l })
      expect(open(up), `${id} ${l} levelled up`).toEqual([])
      for (const x of [c, up]) {
        expect(prune(x).picks, 'nothing we suggest gets thrown away').toEqual(x.picks)
        const ids = readySpells(x).map(s => s.id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids.every(i => SPELL.has(i))).toBe(true)
        expect(hitPoints(x).value).toBeGreaterThan(0)
        for (const f of features(x)) expect(f.line.length, f.id).toBeGreaterThan(5)
        for (const r of resources(x)) expect(r.max, r.name).toBeGreaterThan(0)
        attacks(x)
      }
    }
  })
})

describe('how many of each thing', () => {
  const count = (c: Character, re: RegExp) => Object.keys(c.picks).filter(k => re.test(k)).flatMap(k => c.picks[k]).length
  it('cantrips and spells match the class tables', () => {
    for (const id of Object.keys(CLASS)) if (CLASS[id].cast) for (const l of [1, 3, 5, 9, 14, 20]) {
      const c = make(id, l), row = D.classes[id].table[l - 1], more = ['thaumaturge', 'magician'].includes(c.picks.order?.[0]) ? 1 : 0
      expect(count(c, /^cantrip:/), `${id} ${l} cantrips`).toBe(row.cantrips + more)
      expect(count(c, /^spell:/), `${id} ${l} spells`).toBe(id === 'wizard' ? 0 : row.prepared)
    }
  })
  it('wizard book and warlock invocations', () => {
    expect(count(make('wizard', 5), /^book:/)).toBe(14)
    expect(count(make('wizard', 5), /^savant:/)).toBe(3)
    const w = make('wizard', 5), book = new Set([...w.picks['book:1'], ...w.picks['book:5'], ...w.picks['savant:3']]), ready = new Set(readySpells(w).map(s => s.id))
    expect([...book].every(i => ready.has(i))).toBe(true)
    expect(prune({ ...w, picks: { ...w.picks, 'spell:1': ['shield'] } }).picks['spell:1']).toBeUndefined()
    expect(count(make('warlock', 5), /^inv:\d+$/)).toBe(5)
  })
  it('no spell is above what the character can cast', () => {
    for (const id of Object.keys(CLASS)) if (CLASS[id].cast) for (let l = 1; l <= 20; l++) {
      const c = make(id, l), top = Math.max(0, ...slots(c).map(s => s.lv))
      for (const k of Object.keys(c.picks).filter(k => k.startsWith('spell:'))) for (const s of c.picks[k]) expect(SPELL.get(s)!.lv).toBeLessThanOrEqual(top)
    }
  })
})

describe('numbers worked out by hand', () => {
  it('level 1 soldier fighter in chain mail', () => {
    const c = make('fighter', 1, { picks: { boost: ['str', 'str', 'con'], 'style:1': ['defense'] } })
    expect(abilities(c).str.value).toBe(17)
    expect(hitPoints(c).value).toBe(12)                     // d10 + Con 14
    expect(armorClass(c).value).toBe(17)                    // 16 + Defense
    const g = attacks(c).find(a => a.id === 'greatsword')!
    expect([g.hit!.value, g.dmg, g.mastery]).toEqual([5, '2d6 + 3 slashing', 'Graze'])
    expect(save(c, 'str').value).toBe(5)
    expect(skill(c, 'athletics').value).toBe(5)
  })
  it('level 5 wizard', () => {
    const c = make('wizard', 5, { background: 'sage', picks: { boost: ['int', 'int', 'con'], 'asi:4': ['ability-score-improvement'], 'asi:4:ab': ['int', 'con'] } })
    expect(abilities(c).int.value).toBe(18)
    expect(casting(c)!.dc.value).toBe(15)
    expect([casting(c)!.mod, casting(c)!.hit.value]).toEqual([4, 7])
    expect(['healing-word', 'fireball', 'arcane-hand'].map(i => spellDice(SPELL.get(i)!, casting(c)))).toEqual(['2d4 + 4', '8d6', '5d8'])
    expect(slots(c)).toEqual([{ lv: 1, n: 4 }, { lv: 2, n: 3 }, { lv: 3, n: 2 }])
    expect(hitPoints(c).value).toBe(6 + 4 * 6 + 5 * 2)       // Con 13 + 1 + 1 = 15
  })
  it('barbarian without armor, and moving faster at level 5', () => {
    const c = make('barbarian', 5, { picks: { boost: ['str', 'str', 'con'], 'asi:4': ['ability-score-improvement'], 'asi:4:ab': ['str', 'str'] } })
    expect(armorClass(c).value).toBe(10 + 1 + 2)            // Dex 13, Con 14 + 1
    expect(speed(c).value).toBe(40)
  })
  it('monk walks past heavier options and grows a bigger die', () => {
    const c = make('monk', 5)
    expect(attacks(swapGear(c, 'dagger')).find(a => a.id === 'dagger')!.dmg).toMatch(/^1d8/)
    expect(armorClass(c).shield).toBe(false)
    expect(speed(c).value).toBe(40)
  })
  it('dwarf and draconic hit points', () => {
    const plain = make('sorcerer', 5), both = make('sorcerer', 5, { species: 'dwarf' })
    expect(hitPoints(both).value - hitPoints(plain).value).toBe(5)
    expect(hitPoints(plain).why.find(w => w.label === 'Draconic Resilience')!.n).toBe(5)
  })
  it('capstones go past 20', () => {
    const c = make('barbarian', 20)
    expect(abilities(c).str.value).toBeGreaterThan(20)
    expect(abilities(c).str.value).toBeLessThanOrEqual(25)
  })
  it('paladin aura, alert initiative, jack of all trades', () => {
    const p = make('paladin', 6), cha = Math.floor((abilities(p).cha.value - 10) / 2)
    expect(save(p, 'int').why.find(w => w.label === 'Aura of Protection')!.n).toBe(cha)
    expect(initiative(make('rogue', 1, { background: 'criminal' })).why.some(w => w.label === 'Alert')).toBe(true)
    const b = make('bard', 5); expect(skill(b, 'nature').why.at(-1)).toEqual({ label: 'Jack of All Trades', n: 1 })
  })
  it('warlock slots, and Agonizing Blast on Eldritch Blast', () => {
    const c = make('warlock', 5)
    expect(slots(c)).toEqual([{ lv: 3, n: 2 }])
    const e = attacks(c).find(a => a.id === 'eldritch-blast')!
    expect(e.dmg).toMatch(/^1d10 \+ \d force/); expect(e.note).toContain('2 beams')
  })
  it('cantrips grow at 5, 11 and 17', () => {
    for (const [l, n] of [[1, 1], [5, 2], [11, 3], [17, 4]]) expect(attacks(make('wizard', l)).find(a => a.id === 'fire-bolt')!.dmg).toBe(`${n}d10 fire`)
  })
  it('subclass spells arrive on time', () => {
    const at = (id: string, l: number) => new Set(readySpells(make(id, l)).map(s => s.id))
    expect(at('cleric', 3).has('lesser-restoration')).toBe(true)
    expect(at('warlock', 5).has('fireball')).toBe(true)
    expect(at('druid', 5).has('fireball')).toBe(true)
    expect(at('paladin', 5).has('find-steed')).toBe(true)
    expect(at('sorcerer', 9).has('summon-dragon')).toBe(true)
  })
})

describe('equipped gear', () => {
  const worn = (c: Character) => equipped(c).map(w => w.id)
  const ids = (c: Character) => attacks(c).filter(a => a.range && a.id !== 'unarmed').map(a => a.id)
  it('dresses you sensibly before you touch anything', () => {
    expect(worn(make('paladin', 1))).toEqual(['chain-mail', 'longsword', 'shield'])
    expect(worn(make('monk', 1))).not.toContain('shield')
  })
  it('AC follows armor and shield', () => {
    const c = make('paladin', 1)
    expect(armorClass(c).value).toBe(18)
    expect(armorClass(swapGear(c, 'shield')).value).toBe(16)
    expect(armorClass(swapGear(swapGear(c, 'shield'), 'chain-mail')).value).toBe(10)
  })
  it('only what you hold can attack, and two hands are the limit', () => {
    const c = make('paladin', 1, { gear: { classPack: 0, bgPack: 0, extra: ['greatsword'] } })
    expect(ids(c)).toEqual(['longsword'])
    const big = swapGear(c, 'greatsword')
    expect(ids(big)).toEqual(['greatsword'])
    expect(worn(big)).toEqual(['chain-mail', 'greatsword'])
    expect(armorClass(big).value).toBe(16)
    expect(freeHands(big)).toBe(0)
  })
  it('a versatile weapon hits harder with a free hand', () => {
    const c = make('paladin', 1), dmg = (x: Character) => attacks(x).find(a => a.id === 'longsword')!.dmg
    expect(dmg(c)).toMatch(/^1d8/); expect(dmg(swapGear(c, 'shield'))).toMatch(/^1d10/)
  })
  it('every versatile weapon can be held either way, unless the other hand is full', () => {
    const p = make('paladin', 1), of = (...equipped: Worn[]) => attacks({ ...p, gear: { ...p.gear, equipped } })[0]
    const dice = (id: string) => { const g = of({ id }).grip!; return [g.one, g.two].map(x => x.split(' ')[0]).join() }
    expect(D.weapons.filter(w => w.props.includes('versatile')).map(w => `${w.id} ${dice(w.id)}`).sort()).toEqual(['battleaxe 1d8,1d10', 'longsword 1d8,1d10', 'quarterstaff 1d6,1d8', 'spear 1d6,1d8', 'trident 1d6,1d8', 'war-pick 1d8,1d10', 'warhammer 1d8,1d10'])
    expect([of({ id: 'quarterstaff' }).dmg, of({ id: 'quarterstaff', grip: 1 }).dmg, of({ id: 'quarterstaff', grip: 2 }).dmg]).toEqual(['1d8 + 3 bludgeoning', '1d6 + 3 bludgeoning', '1d8 + 3 bludgeoning'])
    const full = of({ id: 'quarterstaff', grip: 2 }, { id: 'shield' }); expect([full.dmg, full.grip]).toEqual(['1d6 + 3 bludgeoning', undefined]); expect(full.note).toContain('1d8 + 3 in two hands')
    expect(of({ id: 'greatsword' }).grip).toBeUndefined(); expect(of({ id: 'mace' }).grip).toBeUndefined()
    // A custom weapon with its own dice goes up one size, and a magic one keeps its bonus.
    expect(of({ id: 'longsword', name: 'Oathkeeper', dice: '2d6', bonus: 1 }).grip).toMatchObject({ now: 2, one: '2d6 + 4 slashing', two: '2d8 + 4 slashing' })
  })
  it('Dueling counts in one hand only', () => {
    const f = make('fighter', 1, { picks: { 'style:1': ['dueling'], boost: ['str', 'str', 'con'] } }), of = (grip?: 1 | 2) => attacks({ ...f, gear: { ...f.gear, equipped: [{ id: 'longsword', grip }] } })[0]
    expect([of().dmg, of(2).dmg]).toEqual(['1d8 + 5 slashing', '1d10 + 3 slashing']); expect(of(2).note ?? '').not.toContain('Dueling')
  })
  it('a shield or armor turns off the monk bonuses, and untrained armor warns', () => {
    const m = make('monk', 5, { gear: { classPack: 0, bgPack: 0, extra: ['shield', 'chain-mail'] } })
    const s = swapGear(m, 'shield')
    expect(speed(m).value - speed(s).value).toBe(10)
    expect(armorClass(s).why.some(w => w.label === 'Wisdom' || w.label === 'Shield')).toBe(false)
    expect(armorClass(swapGear(m, 'chain-mail')).note).toContain('not trained')
  })
  it('magic items from a live bag, and two of the same weapon', () => {
    const p = make('paladin', 1), c = { ...p, gear: { ...p.gear, equipped: [{ id: 'plate-armor', bonus: 1 }, { id: 'longsword', name: 'Longsword (+1)', bonus: 1 }, { id: 'longsword' }, { name: 'Ring of Protection', ac: 1, saves: 1 }] } }
    expect(armorClass(c).value).toBe(20)
    expect(armorClass(c).why.at(-1)).toEqual({ label: 'Ring of Protection', n: 1 })
    expect(save(c, 'int').value - save(p, 'int').value).toBe(1)
    const [a, b] = attacks(c)
    expect([a.name, b.name, a.hit!.value - b.hit!.value]).toEqual(['Longsword (+1)', 'Longsword', 1])
    expect(a.key).not.toBe(b.key)
    expect([a.dmg, b.dmg]).toEqual(['1d8 + 4 slashing', '1d8 + 3 slashing'])
  })
  it('an empty list means nothing equipped', () => {
    const p = make('paladin', 1), c = { ...p, gear: { ...p.gear, equipped: [] } }
    expect(armorClass(c).value).toBe(10); expect(attacks(c)[0].id).toBe('unarmed')
  })
  it('gear you no longer own comes off', () => {
    const c = swapGear(make('paladin', 1, { gear: { classPack: 0, bgPack: 0, extra: ['greatsword'] } }), 'greatsword')
    expect(worn(prune({ ...c, gear: { ...c.gear, extra: [] } }))).toEqual(['chain-mail'])
  })
})

describe('changing your mind', () => {
  it('drops answers that no longer fit', () => {
    const c = make('wizard', 5), f = prune({ ...c, classId: 'fighter' })
    expect(Object.keys(f.picks).some(k => /^(spell|book|cantrip):/.test(k))).toBe(false)
  })
  it('a subclass from your own book', () => {
    const c = make('fighter', 7, { species: 'elf', picks: { subclass: ['custom'] }, notes: { 'subclass:own': [{ name: 'Homebrew Knight', text: '' }], 'subfeat:3': [{ name: 'War dice', text: 'Bonus action: do a thing.', uses: 4 }] } })
    expect(open(c)).toEqual([])
    expect(resources(c).find(r => r.name === 'War dice')!.max).toBe(4)
    expect(features(c).find(f => f.name === 'War dice')!.when).toBe('bonus')
    expect(gains('fighter', 7, 'custom').some(g => g.id === 'own')).toBe(true)
  })
  it('a species from your own book borrows traits', () => {
    const c = make('bard', 3, { species: 'custom', own: { species: 'Halfling elf', speed: 30, traits: ['luck', 'keen-senses', 'fey-ancestry'], background: '' } })
    expect(open(c)).toEqual([])
    expect(features(c).some(f => f.name === 'Luck' && f.from === 'Halfling elf')).toBe(true)
  })
})

it('every class feature has a plain summary', () => {
  const all = Object.values(D.classes).flatMap(c => [...c.features, ...c.subclass.features]).filter(f => !/(improvement|epic-boon|_spellcasting)$/.test(f.id) || f.id.includes('brutal') || f.id.includes('elemental'))
  expect(all.filter(f => !GIST[f.id] && !SUB_GIST[f.id]).map(f => f.id)).toEqual([])
  expect([...D.invocations.map(i => 'inv_' + i.id), ...D.metamagic.map(m => 'meta_' + m.id)].filter(k => !GIST[k])).toEqual([])
  expect(SPELL.get('bless')!.atk).toBe(false); expect(SPELL.get('fire-bolt')!.atk).toBe(true)
})

it('long rules text is broken up without losing a word', () => {
  for (const s of D.spells) for (const line of s.text.split('\n')) expect(breakUp(line).join(' ')).toBe(line)
  expect(breakUp(SPELL.get('fireball')!.text).length).toBeGreaterThan(1)
})

it('College of Glamour, and spells and languages a DM lets in', () => {
  for (const l of [3, 6, 14, 20]) {
    const c = make('bard', l, { species: 'halfling', picks: { subclass: ['college-of-glamour'] } }), ready = readySpells(c).map(r => r.id)
    expect(open(c)).toEqual([]); expect(['charm-person', 'mirror-image'].every(x => ready.includes(x))).toBe(true); expect(ready.includes('command')).toBe(l >= 6 || Object.values(c.picks).flat().includes('command'))
    expect(resources(c).filter(r => /Beguiling|Majesty/.test(r.name)).length).toBe(l >= 14 ? 3 : l >= 6 ? 2 : 1)
    expect(features(c).filter(f => f.from === 'College of Glamour').map(f => f.when)).toEqual(['always', 'bonus', 'bonus', 'bonus'].slice(0, l >= 14 ? 4 : l >= 6 ? 3 : 2))
  }
  const d = prune({ ...make('bard', 4, { species: 'halfling' }), picks: { 'dm:allow': ['Deep Speech', 'mending'], languages: ['Deep Speech', 'Elvish'] } })
  expect(d.picks.languages).toEqual(['Deep Speech', 'Elvish']); expect(readySpells(d).some(r => r.id === 'mending')).toBe(true)
  expect(SPELL.get('snillocs-snowball-swarm')!.save).toBe('dex')
})
describe('Battle Master', () => {
  const at = (level: number) => make('fighter', level, { species: 'elf', picks: { subclass: ['battle-master'] } })
  it('dice, maneuvers known and die size at every level', () => {
    for (let l = 3; l <= 20; l++) {
      const c = at(l), known = maneuvers(c), dice = resources(c).find(r => r.name.startsWith('Superiority dice'))!
      expect(open(c)).toEqual([])
      expect(known.length).toBe(l >= 15 ? 9 : l >= 10 ? 7 : l >= 7 ? 5 : 3); expect(new Set(known).size).toBe(known.length)
      expect([dice.name, dice.max, dice.back]).toEqual([`Superiority dice (d${l >= 18 ? 12 : l >= 10 ? 10 : 8})`, l >= 15 ? 6 : l >= 7 ? 5 : 4, 'Short or long rest'])
      expect(features(c).filter(f => f.maneuver).length).toBe(known.length)
      expect(features(c).filter(f => f.from === 'Battle Master').every(f => f.line.length < 100)).toBe(true)
    }
    expect(MANEUVERS.length).toBe(20)
    expect(gains('fighter', 7, 'battle-master').some(g => g.name === 'Know Your Enemy')).toBe(true)
  })
  it('a DM can give one extra maneuver, and it stays', () => {
    const c = at(4); expect(status(c, choices(c).find(q => q.key === 'maneuver:0')!)).toBe('done'); expect(c.picks['maneuver:0'] ?? []).toEqual([])
    const d = prune({ ...c, picks: { ...c.picks, 'maneuver:3': ['riposte', 'menacing-attack', 'pushing-attack'], 'maneuver:0': ['precision-attack'] } })
    expect(maneuvers(d).map(m => m.id).sort()).toEqual(['menacing-attack', 'precision-attack', 'pushing-attack', 'riposte'])
    const e = autofill({ ...d, level: 7 }); expect(maneuvers(e).length).toBe(6); expect(new Set(maneuvers(e)).size).toBe(6); expect(open(e)).toEqual([])
  })
  it('save DC uses the better of Strength and Dexterity', () => {
    const c = at(5), ab = abilities(c)
    expect(maneuverSave(c).value).toBe(8 + 3 + Math.max(Math.floor((ab.str.value - 10) / 2), Math.floor((ab.dex.value - 10) / 2)))
  })
  it('goes away with the subclass, and Student of War gives one more skill', () => {
    const c = at(7), d = prune({ ...c, picks: { ...c.picks, subclass: ['champion'] } })
    expect(maneuvers(d)).toEqual([]); expect(Object.keys(d.picks).some(k => /maneuver|war/.test(k))).toBe(false)
    expect(c.picks.war.length).toBe(1); expect(skill(c, c.picks.war[0]).trained).toBe(true)
  })
})

it('Great Weapon Master, full hit dice, and a skill the DM allowed off the class list', () => {
  const c = make('fighter', 4, { species: 'elf', background: 'soldier', base: { str: 13, dex: 15, con: 14, int: 8, wis: 12, cha: 10 }, gear: { classPack: 1, bgPack: 1, extra: [] },
    picks: { subclass: ['battle-master'], boost: ['dex', 'con', 'con'], lineage: ['elven-lineage-wood-elf'], skills: ['acrobatics', 'investigation'], 'dm:allow': ['investigation', 'lineage-spell-pass-without-trace'], 'style:1': ['defense'], 'asi:4': ['great-weapon-master'], 'asi:4:ab': ['str'] } })
  expect(open(c)).toEqual([]); expect(prune(c).picks.skills).toEqual(['acrobatics', 'investigation'])
  expect(hitPoints(c).value).toBe(4 * 13); expect(abilities(c).str.value).toBe(14); expect(speed(c).value).toBe(35); expect(skill(c, 'investigation').value).toBe(1)
  expect(resources(c).some(r => r.name === 'Free Pass without Trace')).toBe(true)
  const bow = attacks(swapGear(c, 'longbow')).find(a => a.id === 'longbow')!
  expect([bow.hit!.value, bow.dmg, bow.turn]).toEqual([5, '1d8 + 3 piercing', { label: 'Great Weapon Master', n: 2 }])
  expect(attacks(c).find(a => a.id === 'scimitar')!.turn).toBeUndefined()
})

it('Telekinetic is a bonus action with its save, and brings Mage Hand', () => {
  const c = make('bard', 4, { base: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 }, picks: { boost: ['dex', 'con', 'int'], 'asi:4': ['telekinetic'], 'asi:4:ab': ['cha'] }, background: 'criminal' })
  expect(open(c)).toEqual([]); expect(abilities(c).cha.value).toBe(16)
  const f = features(c).find(x => x.name === 'Telekinetic')!
  expect(f.when).toBe('bonus'); expect(f.line).toMatch(/Strength save, DC 13\.$/)
  expect(readySpells(c).filter(r => r.id === 'mage-hand').map(r => [r.from, r.ab])).toEqual([['Telekinetic', 'cha']])
  expect([spellFor(c, 'mage-hand').range, spellFor(c, 'mage-hand').text.includes('more than 60 feet away')]).toEqual(['60 feet', true])
  expect(spellFor(make('bard', 4), 'mage-hand').range).toBe('30 feet')
})

it('matches a DM’s short maneuver notes to the full names, and only those', () => {
  const names = MANEUVERS.map(m => m.name), hits = (n: string) => names.filter(m => isManeuver(n, m))
  expect(['Riposte', 'Menace', 'Push', 'Precision', 'commander’s strike', 'Trip attack'].map(hits)).toEqual([['Riposte'], ['Menacing Attack'], ['Pushing Attack'], ['Precision Attack'], ['Commander’s Strike'], ['Trip Attack']].map(l => l.map(n => names.find(m => m.replace(/[’']/g, '') === n.replace(/[’']/g, ''))!)))
  expect(hits('Second Wind')).toEqual([])
})

it('Elemental Adept lifts low dice for its own element only', () => {
  const c = make('wizard', 4, { background: 'sage', picks: { boost: ['int', 'int', 'con'], 'asi:4': ['elemental-adept'], 'asi:4:ab': ['int'], 'asi:4:type': ['cold'], 'cantrip:1': ['ray-of-frost', 'fire-bolt', 'mage-hand'] } })
  expect(open(c)).toEqual([]); expect(prune(c).picks['asi:4:type']).toEqual(['cold']); expect(abilities(c).int.value).toBe(18)
  expect(['ray-of-frost', 'fire-bolt', 'ice-knife', 'chromatic-orb'].map(i => { const x = adept(c, SPELL.get(i)!); return x && (x.low ?? 'mixed') })).toEqual([2, undefined, 'mixed', 'mixed'])
  expect(attacks(c).filter(a => a.low).map(a => a.id)).toEqual(['ray-of-frost'])
})

describe('feats from the books', () => {
  const at = (cls: string, level: number, id: string, over: Partial<Character> = {}) => make(cls, level, { ...over, picks: { ...over.picks, [level >= 19 && FEAT.get(id)!.type === 'epic-boon' ? 'asi:19' : 'asi:4']: [id] } })
  it('each one can be picked, answered and shown', () => {
    for (const f of D.feats) {
      expect(FEAT_LINE[f.id]?.length, f.id).toBeGreaterThan(10)
      for (const [cls, level] of [['fighter', 4], ['wizard', 9], ['cleric', 20], ['fighter', 20]] as [string, number][]) {
        const key = f.type === 'epic-boon' ? 'asi:19' : f.type === 'origin' ? 'sp:feat' : f.type === 'fighting-style' ? 'style:1' : 'asi:4'
        if (key === 'asi:19' && level < 19 || key === 'style:1' && cls !== 'fighter') continue
        const b = make(cls, level, { species: 'human' }), c = autofill(prune({ ...b, picks: { ...b.picks, [key]: [f.id] } })), q = choices(c).find(q => q.key === key)!
        if (q.opts.find(o => o.id === f.id)!.off) continue
        expect(open(c), `${f.id} ${cls} ${level}`).toEqual([]); expect(prune(c).picks, f.id).toEqual(c.picks)
        expect(features(c).some(x => x.name === f.name) || f.id === 'ability-score-improvement', f.id).toBe(true)
        attacks(c); resources(c); speed(c); armorClass(c); ABILITIES.forEach(a => save(c, a.id)); readySpells(c).forEach(r => expect(SPELL.has(r.id)).toBe(true))
      }
    }
  })
  it('numbers they change', () => {
    const f = make('fighter', 4), plain = { hp: hitPoints(f).value, sp: speed(f).value }
    expect(hitPoints(make('fighter', 4, { species: 'human', picks: { 'sp:feat': ['tough'] } })).why.find(w => w.label === 'Tough')!.n).toBe(8)
    expect(speed(at('rogue', 4, 'speedy')).why.find(w => w.label === 'Speedy')!.n).toBe(10); expect(plain.hp).toBeGreaterThan(0)
    const r = at('fighter', 4, 'resilient'), a = r.picks['asi:4:ab'][0] as 'wis'; expect(['str', 'con']).not.toContain(a); expect(save(r, a).trained).toBe(true)
    const w = at('wizard', 4, 'lightly-armored'); expect(canUseArmor(w, 'light') && canUseArmor(w, 'shield')).toBe(true); expect(canUseArmor(w, 'medium')).toBe(false)
    const t = at('wizard', 4, 'fey-touched'); expect(readySpells(t).find(s => s.id === 'misty-step')!.free).toBe(1); expect(resources(t).some(x => x.name === 'Free Misty Step')).toBe(true)
    const k = at('wizard', 4, 'keen-mind', { background: 'sage', picks: { 'asi:4:lore': ['arcana'] } }); expect(skill(k, 'arcana').expert).toBe(true)
    const n = at('rogue', 4, 'keen-mind', { background: 'criminal', picks: { 'asi:4:lore': ['religion'] } }); expect([skill(n, 'religion').trained, skill(n, 'religion').expert]).toEqual([true, false])
    const d = (style: string, equipped: { id: string }[]) => attacks({ ...make('fighter', 1, { picks: { 'style:1': [style], boost: ['str', 'str', 'con'] } }), gear: { ...f.gear, equipped } }).find(a => a.id === equipped[0]?.id || !equipped.length)!.dmg
    expect(d('dueling', [{ id: 'longsword' }, { id: 'shield' }])).toBe('1d8 + 5 slashing'); expect(d('dueling', [{ id: 'shortsword' }, { id: 'dagger' }])).toBe('1d6 + 3 piercing'); expect(d('unarmed-fighting', [])).toBe('1d8 + 3 bludgeoning')
  })
})
