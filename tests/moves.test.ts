import { expect, test } from 'vitest'
import list from '../src/live/data/monsters.json'
import { lean } from '../src/live/DmTurn'
import { attacksOf, borrowed, condsIn, LAIR, readCasting, readLines, readMove, readMoves, sayDice, spellMove, spellsIn, sumOf, throwDamage, withConds } from '../src/live/moves'
import { fromOld } from '../src/live/monsters'
import { attackLeans, beats, costOf, counts, saveLean, tucked } from '../src/live/remind'
import { endFight, NONE, startTurn } from '../src/live/spent'
import type { Monster } from '../src/live/types'

const SRD = (list as unknown as Monster[]).map(m => ({ ...m, src: '5.5e' })), of = (n: string) => SRD.find(m => m.name === n)!, all = (m: Monster) => readMoves(m, [...m.actions ?? [], ...m.bonus ?? [], ...m.reactions ?? [], ...m.legendary ?? []])
test('every attack and saving throw in the 2024 monsters is read', () => {
  let attacks = 0, saves = 0
  for (const m of SRD) for (const v of all(m)) {
    if (/Attack Roll:/.test(v.text)) { attacks++; expect(v.atk, `${m.name}: ${v.name}`).toBeDefined(); if (!/^Tentacle$/.test(v.name)) expect(v.atk!.list.length, `${m.name}: ${v.name}`).toBeGreaterThan(0) }
    if (/Saving Throw: DC/.test(v.text)) { saves++; expect(v.save, `${m.name}: ${v.name}`).toBeDefined() }
  }
  expect(attacks).toBeGreaterThan(400); expect(saves).toBeGreaterThan(150)
})
test('2024 wording', () => {
  const [, rend, breath] = all(of('Adult Red Dragon')); expect(rend.atk).toMatchObject({ hit: 14, list: [{ dice: '1d10+8', type: 'slashing' }, { dice: '2d4', type: 'fire' }] })
  expect(breath).toMatchObject({ save: { ab: 'dex', dc: 21, half: true, list: [{ dice: '17d6', type: 'fire' }] }, limit: { n: 1, at: 5 } })
  expect(all(of('Goblin Warrior'))[0].atk!.list[1]).toMatchObject({ dice: '1d4', when: 'if the attack roll had Advantage' })
  const claw = all(of('Ghoul')).find(v => v.name === 'Claw')!; expect(claw.atk!.conds).toEqual([]); expect(claw.save).toMatchObject({ ab: 'con', dc: 10, conds: ['paralyzed'] })
  expect(all(of('Vampire')).find(v => v.name === 'Bite')!.save!.conds).toEqual([])   // the target only had to be Grappled already
  expect(attacksOf(of('Adult Red Dragon'))).toBe(3); expect(attacksOf(of('Goblin Warrior'))).toBe(1); expect(attacksOf(of('Hydra'))).toBeUndefined()
})
test('older wording', () => {
  const spear = readMove(['Spear', 'Melee or Ranged Weapon Attack: +5 to hit, reach 5 ft. or range 20/60 ft., one target. Hit: 6 (1d6 + 3) piercing damage, or 7 (1d8 + 3) piercing damage if used with two hands to make a melee attack.'])
  expect(spear.atk!.list).toMatchObject([{ dice: '1d6+3' }, { dice: '1d8+3', or: expect.stringContaining('two hands') }]); expect(sayDice(spear.atk!.list)).toBe('1d6 + 3 piercing')
  const bite = readMove(['Bite', 'Melee Weapon Attack: +5 to hit, reach 5 ft., one creature. Hit: 7 (1d8 + 3) piercing damage, and the target must make a DC 11 Constitution saving throw, taking 9 (2d8) poison damage on a failed save, or half as much damage on a successful one. If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, and is paralyzed while poisoned in this way.'])
  expect(bite.atk!.list).toHaveLength(1); expect(bite.save).toMatchObject({ dc: 11, ab: 'con', half: true, maybe: true, list: [{ dice: '2d8', type: 'poison' }] })
  expect(readMove(['Wing Attack (Costs 2 Actions)', 'Each creature within 15 feet of the dragon must succeed on a DC 22 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.'])).toMatchObject({ title: 'Wing Attack', cost: 2, save: { dc: 22, half: false, conds: ['prone'] } })
  expect(readMove(['Fire Breath (Recharge 5–6)', 'x'])).toMatchObject({ title: 'Fire Breath', limit: { n: 1, at: 5 } }); expect(readMove(['Enslave (3/Day)', 'x']).limit).toEqual({ n: 3 })
  // Damage on later turns is the DM's to call, not part of the hit.
  expect(readMove(['Drain', 'Melee Weapon Attack: +5 to hit, reach 5 ft., one creature. Hit: 5 (1d4 + 3) piercing damage. At the start of each of its turns, the target loses 5 (1d4 + 3) hit points.']).atk!.list).toHaveLength(1)
})
test('legendary actions borrow the attack or spell they name', () => {
  const m = of('Adult Red Dragon'), a = readMoves(m, m.actions), l = readMoves(m, m.legendary); expect(borrowed(l.find(v => v.name === 'Pounce')!, a).map(v => v.name)).toEqual(['Rend'])
  expect(spellsIn(l.find(v => v.name === 'Fiery Rays')!).map(s => s.name)).toEqual(['Scorching Ray']); expect(spellsIn(l[0]).map(s => s.name)).toEqual(['Command'])
})
test('casters', () => {
  const m = of('Mage'), c = readCasting(m.actions!)!; expect(c.dc).toBe(14); expect(c.rows.map(r => [r.label, r.n, r.each])).toEqual([['At Will', undefined, true], ['2/Day Each', 2, true], ['1/Day Each', 1, true]])
  expect(spellMove(c.rows[1].spells[0].spell!, c)).toMatchObject({ title: 'Fireball', save: { ab: 'dex', dc: 14, half: true, list: [{ dice: '8d6', type: 'fire' }] } })
  const old = readCasting([['Spellcasting', 'It is a 6th-level spellcaster (spell save DC 18, +10 to hit with spell attacks).\n\ncantrips (at will): ray of frost, light\n\n3rd level (3 slots): haste, lightning bolt']])!
  expect(old.rows[1]).toMatchObject({ n: 3, each: false }); expect(spellMove(old.rows[0].spells[0].spell!, old, 6).atk).toMatchObject({ hit: 10, list: [{ dice: '2d8', type: 'cold' }] })
})
test('a monster’s critical hit rolls every damage die twice, and adds flat damage once', () => {
  const t = throwDamage([{ dice: '1d6+2', type: 'slashing' }, { dice: '2d6', type: 'fire' }], () => 3); expect(sumOf(t)).toBe(11); expect(sumOf(t, true)).toBe(20); expect(sumOf(throwDamage([{ dice: '1', type: 'piercing' }]))).toBe(1)
})
test('Advantage from what the board knows', () => {
  const t = (conditions: string[], on?: string[]) => ({ id: 'a', name: 'Ash', conditions, x: { used: { turn: { on } } } as never }), f = (conditions: string[] = []) => ({ conditions })
  expect(lean(f(), t(['restrained']), true).at).toBe(1); expect(lean(f(), t(['prone']), true).at).toBe(1); expect(lean(f(), t(['prone']), false).at).toBe(-1); expect(lean(f(), t([], ['dodge:action']), true).at).toBe(-1)
  expect(lean(f(['poisoned']), t(['restrained']), true).at).toBe(0); expect(lean(f(), t(['paralyzed']), true).close).toBe(true); expect(lean(f(), t(['paralyzed']), false).close).toBe(false)
})
test('what a turn brings back', () => {
  const breath = readMove(['Fire Breath (Recharge 5-6)', '']), daily = readMove(['Roar (1/Day)', '']), was = { ...NONE, used: { [breath.name]: 1, [daily.name]: 1 }, atk: 3, react: true, leg: 2, round: 1 }
  expect(startTurn(was, 1, [breath, daily])).toBe(was)   // going back a turn and on again
  const full = { ...was, action: true, bonus: true, did: 'Dodge', on: ['Sunlight Sensitivity', 'Pack Tactics>a'] }, low = startTurn(full, 2, [breath, daily], () => 4)
  expect(low).toMatchObject({ used: was.used, back: { [breath.name]: 4 }, atk: 0, action: false, bonus: false, react: false, leg: 0, did: undefined, on: ['Sunlight Sensitivity'], round: 2 })
  expect(startTurn(was, 2, [breath, daily], () => 5)).toMatchObject({ used: { [daily.name]: 1 }, back: { [breath.name]: 5 } }); expect(startTurn(was, 2, [breath, daily], () => 5).used[breath.name]).toBeUndefined()
  expect(endFight(was)).toMatchObject({ used: was.used, round: undefined })
})
test('lair actions', () => {
  for (const l of LAIR) { const s = readMove(l).save; expect(s, l[0]).toBeDefined(); expect(s!.list.length + s!.conds.length, l[0]).toBeGreaterThan(0) }
  expect(readLines('Mud. DC 12 Dexterity saving throw, taking 4d6+2 fire damage and becoming prone on a failed save.\n\nThe lights go out').map(readMove)).toMatchObject([{ name: 'Mud', save: { dc: 12, list: [{ dice: '4d6+2', type: 'fire' }], conds: ['prone'] } }, { name: '', text: 'The lights go out' }])
  expect(fromOld({ name: 'X', desc: 'Story.\n### Lair Actions\nOn 20:\n* The ceiling falls. DC 15 Dexterity saving throw.\n* Fog.\n### Regional Effects\n* Not this.' }).lair).toHaveLength(2); expect(fromOld({ name: 'X' }).lair).toBeUndefined()
})
test('a save carries its condition to the player’s phone', () => {
  expect(withConds('Web', ['restrained'])).toBe('Web (fail: Restrained)'); expect(condsIn('Web (fail: Restrained, Prone)')).toEqual(['restrained', 'prone']); expect(condsIn('Fire Breath')).toEqual([])
  const long = withConds('A very long name for something a monster does to everyone near it', ['blinded', 'poisoned']); expect(long.length).toBeLessThanOrEqual(60); expect(condsIn(long)).toEqual(['blinded', 'poisoned'])
})
test('attacks in a Multiattack', () => {
  const n = (t: string) => attacksOf({ actions: [['Multiattack', t]] } as never)
  expect(['Pit Fiend', 'Brown Bear', 'Medusa', 'Behir', 'Tarrasque'].map(x => attacksOf(of(x)))).toEqual([4, 2, 3, 1, 4])
  expect(n('The dragon can use its Frightful Presence. It then makes three attacks: one with its bite and two with its claws.')).toBe(3); expect(n('It makes two Claw attacks or two Bow attacks.')).toBe(2)
})
test('what a move uses up', () => {
  const m = of('Adult Red Dragon'), a = readMoves(m, m.actions), scorch = readCasting(m.actions!)!.rows.flatMap(r => r.spells).find(x => /scorching/i.test(x.name))?.spell
  expect(costOf(m, a.find(v => v.name === 'Rend')!)).toBe('attack'); expect(costOf(m, a.find(v => /Fire Breath/.test(v.name))!)).toBe('action'); if (scorch) expect(costOf(m, spellMove(scorch, { rows: [], hit: 5 }))).toBe('attack')
  expect(costOf(of('Behir'), readMove(['Constrict', '']))).toBe('extra')
})
test('traits that tilt its attacks', () => {
  const l = (n: string) => attackLeans(of(n))[0], f = { hp: 10, max_hp: 20 }
  expect(l('Wolf')).toMatchObject({ name: 'Pack Tactics', way: 1, lasts: 'target' }); expect(counts(l('Wolf'), f)).toBe(false); expect(l('Drider')).toMatchObject({ way: -1, lasts: 'fight' }); expect(counts(l('Boar'), f)).toBe(true); expect(counts(l('Boar'), { hp: 11, max_hp: 20 })).toBe(false)
  expect(counts(l('Sahuagin Warrior'), f, { hp: 5, max: 9, conditions: [] })).toBe(true); expect(counts(l('Sahuagin Warrior'), f, { hp: 9, max: 9, conditions: [] })).toBe(false); expect(attackLeans(of('Steam Mephit'))).toEqual([])
})
test('start and end of its turn', () => {
  expect(beats(of('Oni'))[0]).toMatchObject({ at: 'start', heal: 10 }); expect(beats(of('Azer Sentinel'))[0]).toMatchObject({ at: 'end', m: { dmg: { list: [{ dice: '1d10', type: 'fire' }] } } }); expect(beats(of('Goblin Warrior'))).toEqual([])
  expect(tucked({ traits: [['Nimble Escape', 'The goblin can take the Disengage or Hide action as a bonus action on each of its turns.'], ['Lure', 'A creature can use a bonus action to look away.']] } as never, 'bonus action').map(x => x[0])).toEqual(['Nimble Escape'])
})
test('a monster’s saving throws', () => {
  const f = (conditions: string[] = [], hp = 20) => ({ conditions, hp, max_hp: 20 }), mage = of('Archmage')
  expect(saveLean(mage, f(), 'dex', { magic: true })).toMatchObject({ at: 1, adv: ['Magic Resistance'], fails: false }); expect(saveLean(mage, f(), 'dex')).toMatchObject({ at: 0, resists: true }); expect(saveLean(mage, f(['restrained']), 'dex', { magic: true }).at).toBe(0)
  expect(saveLean(undefined, f(['restrained']), 'dex').at).toBe(-1); expect(saveLean(undefined, f(['restrained']), 'wis').at).toBe(0); expect(saveLean(undefined, f(['stunned']), 'str').fails).toBe(true); expect(saveLean(undefined, f(['stunned']), 'wis').fails).toBe(false)
  expect(saveLean(of('Berserker'), f([], 9), 'con').at).toBe(1); expect(saveLean(of('Berserker'), f([], 19), 'con').at).toBe(0)
  const elf = { traits: [['Fey Ancestry', 'It has advantage on saving throws against being charmed.']] } as never; expect(saveLean(elf, f(), 'wis', { fx: ['charmed'] }).at).toBe(1); expect(saveLean(elf, f(), 'wis', { fx: ['frightened'] }).at).toBe(0)
})
