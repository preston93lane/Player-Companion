import { describe, expect, it } from 'vitest'
import { blank, type Character } from '../src/rules/character'
import { autofill } from '../src/rules/choices'
import { features, readySpells } from '../src/rules/engine'
import { SPELL } from '../src/rules/data'
import { CLASS } from '../src/rules/meta'
import { PAGE, SMALL, type Pdf } from '../src/ui/print/pdf'
import { printSheet } from '../src/ui/print/sheet'
import { arrayFor } from './helpers'

const make = (classId: string, level: number, over: Partial<Character> = {}) => autofill({ ...blank(), id: 't', name: 'Test', classId, level, species: 'orc', background: 'acolyte', base: arrayFor(classId), ...over })
const readable = (p: Pdf, what: string) => {
  expect(Math.min(...p.sizes), `${what} smallest type`).toBeGreaterThanOrEqual(SMALL)
  expect(p.edge.left, `${what} left edge`).toBeGreaterThanOrEqual(PAGE.side - 1)
  expect(p.edge.right, `${what} right edge`).toBeLessThanOrEqual(PAGE.w - PAGE.side + 1)
  p.placed.forEach((h, i) => { const next = p.placed[i + 1]; if (h.heading && next) expect([next.heading, next.page, next.x], `${what} heading ${i} stays with its box`).toEqual([false, h.page, h.x]) })
  expect(p.edge.bottom, `${what} bottom edge`).toBeLessThanOrEqual(PAGE.h - 20)
}

describe('printed sheet', () => {
  for (const id of Object.keys(CLASS)) it(`${id} stays readable and on the paper`, () => {
    for (const l of [1, 5, 11, 20]) for (const d of ['full', 'short'] as const) { const p = printSheet(make(id, l), d); readable(p, `${id} ${l} ${d}`); expect(p.spilled, `${id} ${l} page one holds everything`).toBe(false) }
  }, 60000)
  it('prints every power and spell by name', () => {
    for (const id of ['fighter', 'wizard', 'warlock']) for (const l of [1, 20]) {
      const c = make(id, l), p = printSheet(c, 'full')
      for (const n of [...features(c).map(f => f.name), ...readySpells(c).map(s => SPELL.get(s.id)!.name)]) expect(p.titles, `${id} ${l}`).toContain(n)
    }
  })
  it('keeps a heading with the box after it', () => readable(printSheet(make('wizard', 1, { species: 'elf', background: 'sage' }), 'full'), 'elf sage wizard'))
  it('copes with long names, long homebrew and letters the font lacks', () => {
    const text = 'A very long rule from another book. '.repeat(400), c = make('fighter', 3, { name: 'Ünwieldy Łongname von Extraordinarily Lengthy the Third 🐉 of Somewhere', notes: { species: [{ name: 'Supercalifragilisticexpialidocious'.repeat(3), text, uses: 150 }] } })
    readable(printSheet(c, 'full'), 'odd'); readable(printSheet(c, 'short'), 'odd short')
  })
})
