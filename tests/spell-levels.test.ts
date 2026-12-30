import { expect, test } from 'vitest'
import { SPELL } from '../src/rules/data'
import { byLevel, levelBox } from '../src/ui/SpellCard'
test('spells group by level with cantrips first, and levels next to each other never look alike', () => {
  const l = ['fireball', 'fire-bolt', 'shield', 'light', 'magic-missile'].map(id => ({ id })), g = byLevel(l)
  expect(g.map(([lv, x]) => [lv, x.map(r => r.id)])).toEqual([[0, ['fire-bolt', 'light']], [1, ['shield', 'magic-missile']], [3, ['fireball']]])
  expect(byLevel([...SPELL.values()]).map(x => x[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  for (let lv = 1; lv < 10; lv++) expect(levelBox(lv).className).not.toBe(levelBox(lv - 1).className)
  expect([levelBox(0).title, levelBox(3).title]).toEqual(['Cantrips', 'Level 3 spells'])
})
