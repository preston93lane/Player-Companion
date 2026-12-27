import { afterEach, expect, test, vi } from 'vitest'
import { importBackup } from '../src/live/backup'
const wisp = { name: 'Ash Wisp', armor_class: 13, hit_points: 22, hit_dice: '4d6+8', challenge_rating: '1/2', dexterity: 16, actions: [{ name: 'Burn', desc: '+5 to hit, 7 (2d6) fire damage.' }], slug: 'hb-ash-wisp', document__slug: 'homebrew' }, hulk = { name: 'Slag Hulk', armor_class: 17, hit_points: 90, slug: 'hb-slag-hulk', document__slug: 'homebrew' }
const bring = async (text: string, library: any[] = []) => { const sent: any[] = [], said = await importBackup(text, async (act, a) => { sent.push([act, a]); return true }, { players: [], library, saved: [], loot: {} } as any); return { sent, said } }
test('homebrew comes in from Copy entries, which has no brackets, and from the downloaded list', async () => {
  for (const text of [[wisp, hulk].map(m => JSON.stringify(m, null, 2)).join(',\n'), JSON.stringify([wisp, hulk]), JSON.stringify({ app: 'dmscreen', hb: [wisp, hulk] })]) {
    const { sent, said } = await bring(text); expect(said).toBe('2 homebrew creatures'); expect(sent.map(([act]) => act)).toEqual(['saveitem', 'saveitem'])
    expect(sent[0][1]).toMatchObject({ data: { name: 'Ash Wisp', kind: 'monster' }, dm: { mon: { ac: 13, hp: 22, cr: .5, src: 'Homebrew', actions: [['Burn', expect.stringContaining('fire')]] } } })
  }
  const { said } = await bring(JSON.stringify(wisp)); expect(said).toBe('1 homebrew creature')
})
test('one already here is left alone, and other text is refused', async () => {
  expect((await bring(JSON.stringify([wisp, hulk]), [{ id: '1', data: { name: 'ash wisp' }, dm: { mon: {} } }])).said).toBe('1 homebrew creature')
  await expect(bring('hello')).rejects.toThrow(SyntaxError)
  await expect(bring(JSON.stringify([{ name: 'Goblin', document__slug: 'wotc-srd' }]))).rejects.toThrow(/Copy entries/)
})
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })
test('the big list has a second place to come from, and can be asked for again', async () => {
  const asked: string[] = []; let up = 1
  vi.stubGlobal('fetch', async (u: string) => { asked.push(new URL(u).host); return asked.length % 2 === 0 && up ? new Response(JSON.stringify([wisp])) : new Response('busy', { status: 503 }) })
  up = 0; const { bigList } = await import('../src/live/monsters'); await expect(bigList()).rejects.toThrow('503')
  up = 1; expect((await bigList()).map(m => m.name)).toEqual(['Ash Wisp']); expect(asked).toEqual(['preston93lane.github.io', 'raw.githubusercontent.com', 'preston93lane.github.io', 'raw.githubusercontent.com'])
})
test('a monster that names no book is marked as added by the DM, with no made-up challenge', async () => {
  const { fromOld, crText } = await import('../src/live/monsters'), own = fromOld({ name: 'Rime Hound', armor_class: 14, hit_points: 40 }), book = fromOld({ name: 'Rat', document__slug: 'wotc-srd', challenge_rating: '0' })
  expect([own.src, crText(own.cr)]).toEqual(['Added by you', '?']); expect([book.src, crText(book.cr)]).toEqual(['5e', '0'])
})
