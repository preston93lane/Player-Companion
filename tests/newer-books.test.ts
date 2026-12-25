// Feats, backgrounds, species and spells from the newer books.
import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill, choices, got, prune, status } from '../src/rules/choices'
import { BACKGROUND, D, FEAT, SPELL, TRAIT } from '../src/rules/data'
import { NATURAL_AC, LATER, NATURAL, OLDER_SPECIES, SAVE_HELP, TRAIT_USES } from '../src/rules/books/older-species'
import { abilities, armorClass, attacks, features, initiative, languages, mod, readySpells, resources, save, skill, speed } from '../src/rules/engine'
import { BG_LINE, BG_PACKS, CLASS, FEAT_LINE, SKILLS, SPECIES_LINE } from '../src/rules/meta'
import { ARMOR, WEAPON } from '../src/rules/data'
import { BOOK_FEATS, BOOK_FEAT_ASK, FEAT_KIT, MARKS } from '../src/rules/books/feats'
import { BG_EXTRA } from '../src/rules/books/older-pasts'
import { FAERUN_SPELLS } from '../src/rules/books/faerun-spells'
import { OLDER_SPELLS } from '../src/rules/books/older-spells'

const make = (classId: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'human', background: 'sage', ...over } as Character)
const settled = (c: Character) => { expect(choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)).toEqual([]); expect(prune(c).picks).toEqual(c.picks); expect(readySpells(c).every(s => s.ab && SPELL.has(s.id))).toBe(true); const r = resources(c).map(x => x.name); expect(new Set(r).size).toBe(r.length) }

describe('every newer background', () => { for (const b of D.backgrounds.filter(b => b.book)) it(b.name, () => {
  expect([3, 6]).toContain(b.abilities.length); expect(b.skills.length + (BG_EXTRA[b.id]?.skills?.[0] ?? 0)).toBe(2); expect(b.skills.every(s => SKILLS[s])).toBe(true); if (b.feat) expect(FEAT.has(b.feat)).toBe(true); else expect(BG_EXTRA[b.id]).toBeTruthy(); expect(BG_LINE[b.id]).toBeTruthy()
  expect(BG_PACKS[b.id].ids.every(i => WEAPON.has(i) || ARMOR.has(i))).toBe(true)
  for (const cls of ['fighter', 'wizard']) settled(make(cls, 4, { background: b.id }))
}) })
describe('every newer species', () => { for (const s of D.species.filter(s => s.book)) it(s.name, () => {
  expect(SPECIES_LINE[s.id]).toBeTruthy()
  for (const line of s.lineages.length ? s.lineages.map(l => l.id) : ['']) for (const l of [1, 5]) settled(make('ranger', l, { species: s.id, picks: line ? { lineage: [line] } : {} }))
}) })
describe('every newer feat', () => { for (const f of BOOK_FEATS) it(f.name, () => {
  const ask = BOOK_FEAT_ASK[f.id], kit = FEAT_KIT[f.id], need = ask?.needs?.[0], first = MARKS.includes(need ?? '') || FEAT.get(need ?? '')?.type === 'origin'
  expect(FEAT_LINE[f.id].length).toBeLessThan(160); expect(/[\u2014\u2192]/.test(f.text + FEAT_LINE[f.id])).toBe(false)
  for (const id of [...(kit.cantrips ?? []), ...(kit.ready ?? []).map(r => r[0]), ...(kit.mark?.split(' ') ?? []), ...(kit.picks ?? []).flatMap(q => q.rec)]) expect(SPELL.has(id), id).toBe(true)
  for (const cls of ['wizard', 'fighter']) {
    if (cls === 'fighter' && ask?.cast && !ask.needs || cls === 'wizard' && ask?.martial && !ask.needs) continue
    const from: Record<string, string[]> = { ...(ask?.lineage ? { lineage: [ask.lineage] } : {}), ...(ask?.option ? { 'sp:feat:option': [ask.option] } : {}) }
    const over: Record<string, string[]> = f.type === 'epic-boon' ? { 'asi:19': [f.id] } : f.type === 'origin' ? { 'sp:feat': [f.id] } : { ...(first && need && FEAT.get(need)?.type === 'origin' && ask?.option ? { 'sp:feat': [need] } : first ? { 'asi:4': [need!] } : {}), 'asi:8': [f.id] }, c = make(cls, f.type === 'epic-boon' ? 20 : 8, { ...(ask?.species ? { species: ask.species[0] } : {}), picks: { ...from, ...over } })
    settled(c)
    expect(features(c).some(x => x.name === f.name)).toBe(true)
    for (const [name] of kit.uses ?? []) expect(resources(c).some(r => r.name === name), name).toBe(true)
  }
}) })
it('the numbers they change', () => {
  const plain = make('fighter', 4), orien = make('fighter', 4, { background: 'house-orien-heir' })
  expect(speed(orien).value).toBe(speed(plain).value + 5)
  expect(armorClass(make('fighter', 1, { species: 'warforged' })).why.some(w => w.label === 'Integrated Protection' && w.n === 1)).toBe(true)
  const boon = make('rogue', 19, { picks: { 'asi:19': ['boon-of-terror'] } })
  expect(skill(boon, 'intimidation').expert).toBe(true); expect(abilities(boon).cha.value).toBeGreaterThan(10)
  expect(languages(make('fighter', 1, { background: 'dragon-cultist' }))).toContain('Draconic')
})
it('dragonmarks', () => {
  const c = make('cleric', 8, { background: 'house-cannith-heir', picks: { 'asi:4': ['greater-mark-of-making'], 'asi:8': ['potent-dragonmark'] } }), q = choices(c).find(q => q.kind === 'spells' && q.key.startsWith('spell:') && q.opts.some(o => o.id === 'bless'))!
  expect(q.opts.some(o => o.id === 'identify')).toBe(true)                                       // joins the cleric's list
  expect(readySpells(c).some(s => s.id === 'stone-shape')).toBe(true); expect(readySpells(c).some(s => s.id === 'creation')).toBe(false)
  expect(resources(c).some(r => r.name === 'Dragonmark slot (level 4)')).toBe(true)
  expect(choices(c).find(q => q.key === 'asi:8')!.opts.find(o => o.id === 'mark-of-storm')!.off).toBe('You already have a dragonmark')
  expect(choices(make('fighter', 4)).find(q => q.key === 'asi:4')!.opts.find(o => o.id === 'greater-mark-of-storm')!.off).toBe('Needs Mark of Storm')
})
it('spells from the older books look like the others', () => {
  const rest = D.spells.filter(s => !OLDER_SPELLS.includes(s)), of = (k: 'time' | 'school') => new Set(rest.map(s => s[k])), dtypes = new Set(rest.flatMap(s => s.dtype)), saves = new Set(rest.map(s => s.save))
  expect(OLDER_SPELLS.length).toBe(128)
  for (const s of OLDER_SPELLS) {
    expect(of('time').has(s.time), s.id).toBe(true); expect(of('school').has(s.school), s.id).toBe(true); expect(saves.has(s.save), s.id).toBe(true); expect(s.dtype.every(t => dtypes.has(t)), s.id).toBe(true); expect(s.cls.every(x => CLASS[x]), s.id).toBe(true)
    expect(/^(instantaneous|special|until dispelled|\d+ (round|minute|hour|day)s?)$/.test(s.dur), `${s.id} ${s.dur}`).toBe(true); expect(/^(Self|Touch|Sight|[\d,]+ (feet|miles?))$/.test(s.range), `${s.id} ${s.range}`).toBe(true)
    expect(/^V?S?M?$/.test(s.comp) && s.comp.includes('M') === !!s.mat, s.id).toBe(true); expect(s.time === 'reaction', s.id).toBe(!!s.react); expect(/[\u2014\u2192]/.test(s.text + s.up), s.id).toBe(false)
    expect(s.book, s.id).toBeTruthy(); if (s.conc) expect(s.dur, s.id).not.toBe('instantaneous')
  }
})
it('magic stones never grow, but other cantrips do', () => {
  const c = make('druid', 5), key = choices(c).find(q => q.kind === 'spells' && q.opts.some(o => o.id === 'magic-stone'))!.key
  c.picks[key] = ['magic-stone', 'primal-savagery', ...c.picks[key].slice(2)]
  const by = (id: string) => attacks(c).find(a => a.id === id)!, wis = mod(abilities(c).wis.value)
  expect(by('magic-stone')).toMatchObject({ dmg: `1d6 + ${wis} bludgeoning`, range: '60 feet' }); expect(by('primal-savagery').dmg).toBe('2d10 acid')
})
it('Heroes of Faerûn spells look like the others', () => {
  const times = new Set(D.spells.filter(s => !FAERUN_SPELLS.includes(s)).map(s => s.time)), schools = new Set(D.spells.map(s => s.school)), durs = new Set(D.spells.filter(s => !FAERUN_SPELLS.includes(s)).map(s => s.dur))
  expect(FAERUN_SPELLS.length).toBe(19); expect(new Set(D.spells.map(s => s.id)).size).toBe(D.spells.length)
  for (const s of FAERUN_SPELLS) { expect(times.has(s.time), s.id).toBe(true); expect(durs.has(s.dur), s.dur).toBe(true); expect(schools.size).toBe(8); expect(s.cls.every(x => CLASS[x])).toBe(true); expect(/[\u2014\u2192]/.test(s.text + s.up)).toBe(false) }
  expect(new Set(D.backgrounds.map(b => b.id)).size).toBe(BACKGROUND.size); expect(new Set(D.feats.map(b => b.id)).size).toBe(FEAT.size)
})
it('the older species change the numbers', () => {
  const plain = make('fighter', 5), of = (species: string, picks: Record<string, string[]> = {}, cls = 'fighter') => make(cls, 5, { species, picks })
  for (const s of OLDER_SPECIES) { const all = [...s.traits, ...s.lineages.flatMap(l => l.traits), ...(LATER[s.id]?.opts ?? [])]; for (const x of all) { expect(x.text.length, x.id).toBeLessThan(800); expect(/[\u2014\u2192]/.test(x.text), x.id).toBe(false) } }
  for (const id of [...Object.keys(NATURAL_AC), ...Object.keys(NATURAL), ...Object.keys(TRAIT_USES), ...Object.keys(SAVE_HELP)]) expect(TRAIT.has(id) || LATER['simic-hybrid'].opts.some(t => t.id === id), id).toBe(true)
  expect(armorClass(of('tortle', {}, 'wizard')).value).toBe(17)
  expect(armorClass(of('lizardfolk', {}, 'wizard')).why[0]).toEqual({ label: 'Scales', n: 13 })
  expect(attacks(of('tabaxi')).find(a => a.id === 'unarmed')).toMatchObject({ name: 'Claws', dmg: expect.stringContaining('1d6') })
  expect(speed(of('genasi', { lineage: ['genasi-air'] }, 'wizard')).value).toBe(35); expect(speed(of('centaur', {}, 'wizard')).value).toBe(40)
  expect(initiative(of('harengon')).why.some(w => w.label === 'Hare-Trigger' && w.n === 3)).toBe(true)
  expect(skill(of('tabaxi'), 'stealth').trained).toBe(true); expect(save(of('satyr'), 'wis').note).toMatch(/spells/)
  expect(choices(make('fighter', 1, { species: 'bugbear', background: 'criminal' })).some(q => q.key === 'sp:again:skills')).toBe(true)
  expect(resources(of('gem-dragonborn')).map(r => r.name)).toEqual(expect.arrayContaining(['Breath Weapon', 'Gem Flight']))
  const simic = of('simic-hybrid'); expect(armorClass(simic).value).toBe(armorClass(simic).why.reduce((n, w) => n + w.n, 0)); expect(choices(simic).some(q => q.key === 'sp:later')).toBe(true); expect(choices(plain).some(q => q.key === 'sp:later')).toBe(false)
  expect(choices(make('ranger', 1, { species: 'kobold', picks: { lineage: ['kobold-sorcery'] } })).some(q => q.key === 'sp:cantrips')).toBe(true)
})
it('the older feats and backgrounds', () => {
  const c = make('fighter', 4, { background: 'lorehold-student' }), cantrips = choices(c).find(q => q.key === 'bg:feat:cantrips')!
  expect(choices(c).some(q => q.key === 'bg:feat:option')).toBe(false); expect(cantrips.count).toBe(2); expect(cantrips.opts.length).toBe(3)
  const open = make('fighter', 1, { background: 'ruined' }); expect(choices(open).find(q => q.key === 'bg:feat')!.opts.map(o => o.id).sort()).toEqual(['alert', 'skilled', 'tough'])
  expect(languages(make('fighter', 1, { background: 'giant-foundling' }))).toContain('Giant')
  const off = (cls: string, id: string, over = {}) => choices(make(cls, 4, over)).find(q => q.key === 'asi:4')!.opts.find(o => o.id === id)!.off
  expect(off('fighter', 'dwarven-fortitude')).toMatch(/Dwarf/); expect(off('fighter', 'dwarven-fortitude', { species: 'dwarf' })).toBeUndefined()
  expect(off('fighter', 'agent-of-order')).toMatch(/Scion/); expect(off('wizard', 'fighting-initiate')).toMatch(/martial/); expect(off('fighter', 'metamagic-adept')).toMatch(/spellcasting/)
  const style = make('fighter', 4, { picks: { 'asi:4': ['fighting-initiate'], 'asi:4:style': ['dueling'] } }); expect(features(style).some(f => f.name === 'Dueling')).toBe(true)
  const tome = make('wizard', 4, { picks: { 'asi:4': ['eldritch-adept'], 'asi:4:inv': ['pact-of-the-tome'] } }); settled(tome); expect(got(tome, 'inv:tome0').length).toBe(3)
  const meta = make('sorcerer', 4, { picks: { 'asi:4': ['metamagic-adept'] } }); settled(meta); expect(features(meta).filter(f => f.from === 'Metamagic').length).toBe(4)
  expect(readySpells(make('fighter', 9, { background: 'rune-carver' })).filter(r => r.from === 'Rune Shaper').length).toBe(3)
})
