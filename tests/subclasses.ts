// Every book subclass at every level that matters, in thirds that run side by side.
import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill, choices, prune, status } from '../src/rules/choices'
import { SPELL, SUB_GIST } from '../src/rules/data'
import { features, readySpells, resources, subclassHits } from '../src/rules/engine'
import { BOOKS } from '../src/rules/books'

const make = (classId: string, sub: string, level: number, over: Partial<Character> = {}): Character => autofill({ ...blank(), id: 't', name: 'T', classId, level, species: 'elf', background: 'soldier', ...over, picks: { subclass: [sub], ...over.picks } } as Character)
const open = (c: Character) => choices(c).filter(q => status(c, q) === 'todo').map(q => q.key)
export const subclassesWork = (third: 0 | 1 | 2) => describe('every book subclass', () => {
  for (const b of BOOKS.filter((_, i) => i % 3 === third)) it(b.name, () => {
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
