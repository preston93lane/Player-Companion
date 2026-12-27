import { expect, test } from 'vitest'
import { place, readLayout, showing, type Layout } from '../src/live/views'
const two: Layout = { n: 2, order: ['play', 'bag', 'sheet'] }
test('only as many views as fit', () => {
  const three: Layout = { n: 3, order: ['sheet', 'play', 'bag'] }
  expect(showing(three, 3, 'play')).toEqual(['sheet', 'play', 'bag']); expect(showing(three, 2, 'play')).toEqual(['sheet', 'play']); expect(showing(three, 1, 'bag')).toEqual(['bag']); expect(showing({ ...three, n: 1 }, 3, 'sheet')).toEqual(['sheet'])
})
test('a tab without a place sits beside Play, whichever side Play is on', () => {
  expect(showing(two, 2, 'sheet')).toEqual(['play', 'sheet']); expect(showing({ n: 2, order: ['bag', 'play', 'sheet'] }, 2, 'sheet')).toEqual(['sheet', 'play']); expect(showing({ n: 2, order: ['bag', 'sheet', 'play'] }, 2, 'play')).toEqual(['bag', 'play'])
})
test('choosing a side swaps, so nothing shows twice', () => {
  expect(place(two.order, 0, 'bag')).toEqual(['bag', 'play', 'sheet']); expect(place(two.order, 1, 'sheet')).toEqual(['play', 'sheet', 'bag']); expect(place(two.order, 0, 'play')).toEqual(two.order)
})
test('a broken saved choice falls back to one view', () => {
  for (const t of [null, '', '{', 'null', '{"n":2}', '{"n":4,"order":["play","bag","sheet"]}', '{"n":2,"order":["play","play","bag"]}']) expect(readLayout(t).n).toBe(1)
  expect(readLayout(JSON.stringify(two))).toEqual(two)
})
