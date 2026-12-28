import { expect, test } from 'vitest'
import { isShut, withFolds } from '../src/ui/folds'
test('parts stay open until closed, and tucked ones stay closed until opened', () => {
  expect(isShut([], 'rest')).toBe(false); expect(isShut(['rest'], 'rest')).toBe(true)
  expect(isShut([], 'dice', true)).toBe(true); expect(isShut(['+dice'], 'dice', true)).toBe(false); expect(isShut(['dice'], 'dice', true)).toBe(true)
  expect(isShut(['+dice'], 'dice')).toBe(false)
})
test('closing and opening replaces what was remembered, and leaves the rest alone', () => {
  let l = withFolds(['attacks', 'left'], ['attacks', 'dice'], false); expect(l).toEqual(['left', '+attacks', '+dice'])
  l = withFolds(l, ['dice'], true); expect(l).toEqual(['left', '+attacks', 'dice'])
})
