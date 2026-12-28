import { expect, test } from 'vitest'
import { isStale } from '../src/ui/Catch'
import { sharesFiles } from '../src/ui/print/share'
const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' }), yes = { share: async () => {}, canShare: () => true }
test('only iPhones and iPads print through the share sheet', () => {
  const on = (userAgent: string, maxTouchPoints: number, o: object = yes) => sharesFiles(pdf, { userAgent, maxTouchPoints, ...o })
  expect(on('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true); expect(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
  expect(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false); expect(on('Mozilla/5.0 (Windows NT 10.0)', 10)).toBe(false)
  expect(on('iPhone', 5, {})).toBe(false); expect(on('iPhone', 5, { ...yes, canShare: () => false })).toBe(false)
})
test('knows a part that went missing after an update', () => {
  for (const m of ['Failed to fetch dynamically imported module: x', 'Importing a module script failed.', 'error loading dynamically imported module: x']) expect(isStale(new TypeError(m))).toBe(true)
  expect(isStale(new Error('undefined is not an object'))).toBe(false)
})
