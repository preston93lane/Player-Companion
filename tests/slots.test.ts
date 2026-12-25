import { describe, expect, it } from 'vitest'
import { fill, fitsPlace } from '../src/live/Doll'
import { slotOf, swapsOut } from '../src/live/items'
import type { Held, Item } from '../src/live/types'

const held = (id: string, data: Partial<Item>, worn = false): Held => ({ id, data: { name: id, kind: 'wondrous', ...data }, qty: 1, worn, attuned: false, note: '', player: 'p' } as Held)

describe('equipment places', () => {
  it('finds where things go from what they are and what they are called', () => {
    expect([{ name: 'Boots of Speed' }, { name: 'Cloak of Elvenkind' }, { name: 'Amulet of Health' }, { name: 'Gauntlets of Ogre Power' }, { name: 'Headband of Intellect' }, { name: 'Ring of Protection', kind: 'ring' }, { name: 'Wand of Secrets', kind: 'wand' }, { name: 'Bag of Holding' }].map(i => slotOf({ kind: 'wondrous', ...i } as Item)))
      .toEqual(['feet', 'back', 'neck', 'hands', 'head', 'ring', 'main', undefined])
    expect(slotOf({ name: 'Chain Mail', kind: 'armor', base: 'chain-mail' } as Item)).toBe('chest')
    expect(slotOf({ name: 'Shield', kind: 'shield', base: 'shield' } as Item)).toBe('off')
  })
  it('puts rings and weapons in two hands and keeps extras in sight', () => {
    const on = [held('Ring A', { kind: 'ring' }, true), held('Ring B', { kind: 'ring' }, true), held('Ring C', { kind: 'ring' }, true), held('Dagger', { kind: 'weapon', base: 'dagger' }, true), held('Club', { kind: 'weapon', base: 'club' }, true)]
    const f = fill(on, ['Dagger'])
    expect([f.place.ring1.id, f.place.ring2.id, f.place.main.id, f.place.off.id, f.extra.map(h => h.id)]).toEqual(['Ring A', 'Ring B', 'Club', 'Dagger', ['Ring C']])
  })
  it('holds a two-handed weapon in both hands', () => {
    const bow = held('Longbow', { kind: 'weapon', base: 'longbow' }, true)
    expect(fill([bow]).both).toBe(bow)
    expect(fitsPlace(bow, 'off')).toBe(false)
    expect(fitsPlace(bow, 'main')).toBe(true)
  })
  it('swaps one cloak for another', () => {
    const old = held('Old Cloak', {}, true), next = held('New Cloak', {})
    expect(swapsOut([old, next], next)).toEqual([old])
  })
})
