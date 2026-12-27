import { expect, test } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import { fromText, have, readDraft, unpack } from '../src/live/scribe'

const pack = (x: unknown) => deflateRawSync(JSON.stringify(x)).toString('base64url')
test('items from Session Scribe keep the secrets on the DM side', async () => {
  const [d] = await unpack(pack({ v: 1, items: [{ id: 'e-1', name: 'Dull Ring', real: 'Ring of SECRET', type: 'ring', text: 'A grey band.', hidden: 'SECRET curse', rules: 'SECRET rules', holder: 'Ash' }] }))
  expect(d.data).toEqual({ name: 'Dull Ring', kind: 'ring', text: 'A grey band.' }); expect(JSON.stringify(d.data)).not.toContain('SECRET')
  expect(d.dm).toEqual({ real: 'Ring of SECRET', hidden: 'SECRET curse', rules: 'SECRET rules', holder: 'Ash', source: 'Session Scribe' })
})
test('a made-up link cannot bring in anything unexpected', async () => {
  const d = readDraft({ id: 'x', name: 'N'.repeat(900), type: 'Longsword', text: { a: 1 }, revealed: 'boo', cp: 5, base: 'zzz', dm: { mon: {} }, real: 7 })!
  expect(d.data.name).toHaveLength(120); expect(d.data).toEqual({ name: d.data.name, kind: 'weapon', base: 'longsword' }); expect(d.dm).toEqual({ source: 'Session Scribe' })
  for (const bad of [null, 'x', 3, {}, { name: 'No id' }, { id: 'no-name' }]) expect(readDraft(bad)).toBeNull()
  expect(await unpack(pack({ v: 2, items: [{ id: 'a', name: 'a' }] }))).toEqual([]); expect(await unpack(pack({ v: 1, items: Array.from({ length: 90 }, (_, i) => ({ id: 'i' + i, name: 'n' })) }))).toHaveLength(40)
  await expect(unpack('not-a-pack')).rejects.toThrow(); await expect(unpack(pack({ v: 1, items: ['x'.repeat(900_000)] }))).rejects.toThrow(/big/)
})
test('an item already there is found under either name', () => {
  const lib = [{ id: '1', data: { name: 'Dull Ring', kind: 'ring' }, dm: { real: 'Ring of Storms' } }], d = (name: string, real?: string) => ({ id: 'd', data: { name, kind: 'ring' }, dm: { real } })
  expect(have(lib, d('ring of storms'))).toBe(true); expect(have(lib, d('DULL RING'))).toBe(true); expect(have(lib, d('Odd Band', 'Ring of Storms'))).toBe(true); expect(have(lib, d('Other'))).toBe(false); expect(have(undefined, d('Other'))).toBe(false)
})
test('copied items are found inside the text, and anything else brings nothing', async () => {
  const link = `https://example.com/#scribe=${pack({ v: 1, items: [{ id: 'a', name: 'Bent Spoon' }] })}`
  for (const t of [link, `  ${link}\n`, `Here: ${link} ok`]) expect((await fromText(t)).map(d => d.data.name)).toEqual(['Bent Spoon'])
  for (const t of ['', 'hello', 'https://example.com/#scribe=', 'https://example.com/#scribe=nonsense']) expect(await fromText(t)).toEqual([])
})
