import type { Character } from '../rules/character'
import { ARMOR, WEAPON } from '../rules/data'
import { packs } from '../rules/engine'
import type { Held, Item, LibItem, Monster, Shop } from './types'

export const KINDS: Record<string, string> = { weapon: 'Weapons', armor: 'Armor', potion: 'Potions', scroll: 'Scrolls', ring: 'Rings', wand: 'Wands', staff: 'Staffs', rod: 'Rods', wondrous: 'Wondrous items', gear: 'Gear', tool: 'Tools', ammo: 'Ammunition', treasure: 'Treasure', quest: 'Quest items', mount: 'Mounts and vehicles' }
export const KIND_ONE: Record<string, string> = { weapon: 'Weapon', armor: 'Armor', potion: 'Potion', scroll: 'Scroll', ring: 'Ring', wand: 'Wand', staff: 'Staff', rod: 'Rod', wondrous: 'Wondrous item', gear: 'Gear', tool: 'Tool', ammo: 'Ammunition', treasure: 'Treasure', quest: 'Quest item', mount: 'Mount or vehicle', service: 'Service' }
export const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact']

let items: Promise<Item[]> | undefined, monsters: Promise<Monster[]> | undefined
export const srdItems = () => items ??= import('./data/items.json').then(m => m.default as Item[])
export const srdMonsters = () => monsters ??= import('./data/monsters.json').then(m => m.default as unknown as Monster[])

// ------------------------------------------------------------- money, always counted in copper
export const coins = (cp: number) => { const g = Math.floor(cp / 100), s = Math.floor(cp % 100 / 10), c = cp % 10; return [g && `${g.toLocaleString('en-US')} gp`, s && `${s} sp`, c && `${c} cp`].filter(Boolean).join(' ') || '0 gp' }
/** Reads "12", "12.5", "3 sp" or "1 gp 5 sp". A bare number is gold. Undefined when it makes no sense. */
export function readCoins(t: string): number | undefined {
  const s = t.toLowerCase().replace(/,/g, '').trim(); if (/^\d*\.?\d+$/.test(s)) return Math.round(+s * 100)
  const worth: Record<string, number> = { p: 1000, g: 100, e: 50, s: 10, c: 1 }; let n = 0
  const left = s.replace(/(\d*\.?\d+)\s*([pgesc])p?\b/g, (_, v, u) => { n += +v * worth[u]; return '' }).replace(/and|\s/g, '')
  return left || !s ? undefined : Math.round(n)
}

// ------------------------------------------------------------- what is worn or in hand
export const isArmor = (i: Item) => !!i.base && ARMOR.has(i.base) && ARMOR.get(i.base)!.kind !== 'shield'
export const isShield = (i: Item) => !!i.base && ARMOR.get(i.base)?.kind === 'shield'
export const isWeapon = (i: Item) => !!i.base && WEAPON.has(i.base)
export const canWear = (i: Item) => isArmor(i) || isShield(i) || isWeapon(i) || ['ring', 'wand', 'staff', 'rod', 'wondrous', 'armor', 'weapon'].includes(i.kind)
export const twoHanded = (i: Item) => !!i.base && !!WEAPON.get(i.base)?.props.includes('two-handed')
export type Slot = 'head' | 'neck' | 'back' | 'chest' | 'arms' | 'hands' | 'waist' | 'feet' | 'ring' | 'main' | 'off'
export const SLOT_NAME: Record<Slot, string> = { head: 'Head', neck: 'Neck', back: 'Cloak', chest: 'Armor', arms: 'Arms', hands: 'Gloves', waist: 'Belt', feet: 'Feet', ring: 'Ring', main: 'Main hand', off: 'Off hand' }
const WORDS: [Slot, RegExp][] = [['head', /\b(helm|helmet|hat|cap|circlet|crown|headband|goggles|lenses|mask|hood|eyes of)\b/i], ['neck', /\b(amulet|necklace|periapt|pendant|brooch|medallion|talisman|scarab|collar)\b/i], ['back', /\b(cloak|cape|mantle|wings)\b/i], ['chest', /\b(robe|robes|vest|tunic|armor|breastplate)\b/i], ['arms', /\b(bracers?|bracelet|armbands?)\b/i], ['hands', /\b(gloves?|gauntlets?|mittens)\b/i], ['waist', /\b(belt|girdle|sash)\b/i], ['feet', /\b(boots?|slippers|shoes|sandals|greaves)\b/i]]
/** Where on the body something goes. 'main' also covers anything held. Undefined for odds and ends such as a floating stone. */
export function slotOf(i: Item): Slot | undefined {
  if (isArmor(i)) return 'chest'
  if (isShield(i)) return 'off'
  if (isWeapon(i)) return 'main'
  if (i.kind === 'ring' || /\bring\b/i.test(i.name)) return 'ring'
  if (['wand', 'staff', 'rod', 'weapon'].includes(i.kind)) return 'main'
  return WORDS.find(([, re]) => re.test(i.name))?.[0] ?? (i.kind === 'armor' ? 'chest' : undefined)
}
/** Only one of these can be worn at a time. */
const ONE: Slot[] = ['head', 'back', 'arms', 'hands', 'feet']
/** Magic that needs attunement does nothing until its holder is attuned. The weapon or armor underneath still works. */
const awake = (h: Held) => !h.data.att || h.attuned
/** What the rules engine needs to know about everything equipped. */
export function equipped(bag: Held[]) {
  const on = bag.filter(h => h.worn), covered = on.some(h => isArmor(h.data) || isShield(h.data))
  const adds = (i: Item) => i.ac ?? (i.kind === 'armor' && !i.base ? i.bonus : undefined)          // a helmet has no armor underneath, so its bonus is all it gives
  return on.filter(h => h.data.base || awake(h)).filter(h => h.data.base || adds(h.data) || h.data.saves).map(h => ({
    ...(h.data.base ? { id: h.data.base } : {}), name: h.data.name, ...(h.grip ? { grip: h.grip } : {}), ...(h.data.dice && awake(h) ? { dice: h.data.dice } : {}), ...(awake(h) ? { ...(h.data.bonus ? { bonus: h.data.bonus } : {}), ...(adds(h.data) && !(h.data.bare && covered) ? { ac: adds(h.data) } : {}), ...(h.data.saves ? { saves: h.data.saves } : {}) } : {}),
  }))
}
/** What has to come off when this goes on: other armor for armor, and whatever fills the hands it needs. */
export function swapsOut(bag: Held[], next: Held): Held[] {
  const on = bag.filter(h => h.worn && h.id !== next.id), hands = on.filter(h => isWeapon(h.data) || isShield(h.data))
  if (isArmor(next.data)) return on.filter(h => isArmor(h.data))
  if (isShield(next.data)) { const w = hands.filter(h => isWeapon(h.data)); return [...hands.filter(h => isShield(h.data)), ...w.filter(h => twoHanded(h.data)), ...(w.filter(h => !twoHanded(h.data)).length > 1 ? [w.filter(h => !twoHanded(h.data)).at(-1)!] : [])] }
  if (isWeapon(next.data)) return twoHanded(next.data) ? hands : [...hands.filter(h => twoHanded(h.data)), ...(hands.filter(h => !twoHanded(h.data)).length > 1 ? [hands.filter(h => !twoHanded(h.data) && isWeapon(h.data)).at(-1)!] : [])]
  const at = slotOf(next.data)
  return at && ONE.includes(at) ? on.filter(h => slotOf(h.data) === at) : []
}
/** The kit a new character starts with, as real items: the picks with rules behind them, then the odds and ends. */
export function startingGear(c: Character, all: Item[]): { items: { data: Item; qty: number }[]; cp: number } {
  const by = new Map(all.map(i => [i.id, i])), named = new Map(all.map(i => [i.name.toLowerCase(), i])), out = new Map<string, { data: Item; qty: number }>()
  const add = (data: Item, qty: number) => { const o = out.get(data.name); if (o) o.qty = Math.max(o.qty, qty); else out.set(data.name, { data, qty }) }
  let cp = 0
  for (const p of packs(c)) if (p) {
    cp += p.gp * 100
    for (const id of p.ids) if (by.has(id)) add(by.get(id)!, 1)
    for (const t of p.also.split(', ').filter(Boolean)) {
      const m = t.match(/^(\d+) (.*)$/), qty = m ? +m[1] : 1, name = (m?.[2] ?? t).replace(/^(an?|your) /, '')
      const hit = named.get(`${name} (${qty})`) ? [named.get(`${name} (${qty})`)!, 1] as const : [named.get(name) ?? (m ? named.get(name.replace(/s$/, '')) : undefined), qty] as const
      add(hit[0] ?? { name: name[0].toUpperCase() + name.slice(1), kind: 'gear' }, hit[1])
    }
  }
  for (const id of c.gear.extra) if (by.has(id)) add(by.get(id)!, 1)
  return { items: [...out.values()], cp }
}
/** Bags and shops keep their own copy, without the library's id. */
/** The DM's items under their real names. as is the name players see, when that is a different one. It never leaves this screen. */
export type Row = Item & { id: string; as?: string; lib?: LibItem }
export const rowsOf = (l: LibItem[] = []): Row[] => l.filter(i => !i.dm.mon).map(i => ({ ...i.data, ...(i.dm.real ? { name: i.dm.real, as: i.data.name } : {}), id: 'own:' + i.id, lib: i }))
export const realName = (l: LibItem[] | undefined, item: string | null | undefined) => item ? l?.find(i => i.id === item)?.dm.real : undefined
/** What just happened is written for players. On the DM's side, a cover name gets the real one beside it. */
export function unmask(text: string, l: LibItem[] = []) { for (const i of l) if (i.dm.real && text.includes(i.data.name)) return text.replace(i.data.name, () => `${i.data.name} (${i.dm.real})`); return text }
/** Work a shop does, such as repairs. It sits on the shelves with the goods but never goes in a bag. */
export const isService = (k: { data: Item }) => k.data.kind === 'service'
/** What a shop gives a player for n of something, worked out the same way the database does. 0 means it has no set price. */
export const sellsFor = (shop: Shop, i: Item, n = 1) => Math.floor(Math.min(i.cp ?? 0, ...shop.stock.filter(k => k.data.name === i.name).map(k => k.price)) * n * shop.pays[i.rarity === 'uncommon' ? 1 : ['rare', 'very rare', 'legendary', 'artifact'].includes(i.rarity ?? '') ? 2 : 0] / 100)
export const copyOf = ({ id: _, ...i }: Item): Item => i
