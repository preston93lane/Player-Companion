// Feats, backgrounds, species and spells from the newer books.
import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill, choices, prune, status } from '../src/rules/choices'
import { BACKGROUND, D, FEAT, SPELL } from '../src/rules/data'
import { abilities, armorClass, features, languages, readySpells, resources, skill, speed } from '../src/rules/engine'
import { BG_LINE, BG_PACKS, CLASS, FEAT_LINE, SKILLS, SPECIES_LINE } from '../src/rules/meta'
import { ARMOR, WEAPON } from '../src/rules/data'
import { BOOK_FEATS, BOOK_FEAT_ASK, FEAT_KIT, MARKS } from '../src/rules/books/feats'
import { FAERUN_SPELLS } from '../src/rules/books/faerun-spells'

const make = (classId: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'human', background: 'sage', ...over } as Character)
const settled = (c: Character) => { expect(choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)).toEqual([]); expect(prune(c).picks).toEqual(c.picks); expect(readySpells(c).every(s => s.ab && SPELL.has(s.id))).toBe(true); const r = resources(c).map(x => x.name); expect(new Set(r).size).toBe(r.length) }

describe('every newer background', () => { for (const b of D.backgrounds.filter(b => b.book)) it(b.name, () => {
  expect(b.abilities.length).toBe(3); expect(b.skills.every(s => SKILLS[s])).toBe(true); expect(FEAT.has(b.feat)).toBe(true); expect(BG_LINE[b.id]).toBeTruthy()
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
    if (cls === 'fighter' && ask?.cast && !ask.needs) continue
    const over: Record<string, string[]> = f.type === 'epic-boon' ? { 'asi:19': [f.id] } : f.type === 'origin' ? { 'sp:feat': [f.id] } : { ...(first ? { 'asi:4': [need!] } : {}), 'asi:8': [f.id] }, c = make(cls, f.type === 'epic-boon' ? 20 : 8, { picks: over })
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
it('Heroes of Faerûn spells look like the others', () => {
  const times = new Set(D.spells.filter(s => !FAERUN_SPELLS.includes(s)).map(s => s.time)), schools = new Set(D.spells.map(s => s.school)), durs = new Set(D.spells.filter(s => !FAERUN_SPELLS.includes(s)).map(s => s.dur))
  expect(FAERUN_SPELLS.length).toBe(19); expect(new Set(D.spells.map(s => s.id)).size).toBe(D.spells.length)
  for (const s of FAERUN_SPELLS) { expect(times.has(s.time), s.id).toBe(true); expect(durs.has(s.dur), s.dur).toBe(true); expect(schools.size).toBe(8); expect(s.cls.every(x => CLASS[x])).toBe(true); expect(/[\u2014\u2192]/.test(s.text + s.up)).toBe(false) }
  expect(new Set(D.backgrounds.map(b => b.id)).size).toBe(BACKGROUND.size); expect(new Set(D.feats.map(b => b.id)).size).toBe(FEAT.size)
})
