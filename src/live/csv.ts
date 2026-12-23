import { ARMOR, WEAPON } from '../rules/data'
import { KINDS, RARITIES, readCoins } from './items'
import type { DmNotes, Item } from './types'

/** Reads a spreadsheet saved as CSV or TSV, quotes and line breaks inside cells included. */
export function cells(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, ''), head = t.slice(0, t.indexOf('\n') + 1 || undefined), by = head.includes('\t') ? '\t' : ',', rows: string[][] = [[]]; let cell = '', quoted = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += c; i++ } else quoted = false }
    else if (c === '"' && !cell) quoted = true
    else if (c === by || c === '\n') { rows.at(-1)!.push(cell.trim()); cell = ''; if (c === '\n') rows.push([]) }
    else if (c !== '\r') cell += c
  }
  rows.at(-1)!.push(cell.trim())
  return rows.filter(r => r.some(Boolean))
}
const BASE = new Map([...WEAPON.values(), ...ARMOR.values()].map(x => [x.name.toLowerCase(), x.id]))
const KIND: [RegExp, string][] = [[/^wondrous/, 'wondrous'], [/\bring\b/, 'ring'], [/potion|vial|elixir|draught|reagent/, 'potion'], [/scroll/, 'scroll'], [/\bstaff\b/, 'staff'], [/\bwand\b/, 'wand'], [/\brod\b/, 'rod'], [/armor|breastplate|shield$|helmet/, 'armor'], [/sword|hammer|darts?|knife|dagger|\baxe|\bbow|mace|sickle|war pick|weapon$/, 'weapon'], [/tool|\bpick\b/, 'tool'], [/amulet|necklace|brooch|pendant|medallion|cloak|gloves|mask|hairpin/, 'wondrous'], [/nuggets|ingot|gem/, 'treasure']]
/** What kind of item a loose type or a name points to. A type that names a rulebook weapon or armor, such as longsword, also gives the item its dice or Armor Class. */
export function sortOf(type: string, name: string): Pick<Item, 'kind' | 'base'> {
  const base = BASE.get(type)
  return base ? { kind: WEAPON.has(base) ? 'weapon' : 'armor', base } : { kind: type in KINDS ? type : KIND.find(([re]) => re.test(type || name.toLowerCase()))?.[1] ?? 'gear' }
}
/** One spreadsheet row per item. Only the name, type, rarity, attunement and player description go to players. Everything else, and any column this does not know, stays with the DM. */
export function readItems(text: string): { data: Item; dm: DmNotes }[] {
  const [head, ...rows] = cells(text), low = head?.map(h => h.toLowerCase()) ?? [], col = (re: RegExp, not?: RegExp) => low.findIndex(h => re.test(h) && !not?.test(h))
  const at = { name: col(/^(item )?name|^item$/, /players see/), type: col(/^type|^kind/), hidden: col(/hidden|secret/), as: col(/players see|^cover name/, /desc/), text: col(/player desc|^description/, /hidden|dm only/), rarity: col(/^rarity/), att: col(/^attune/), value: col(/^value|^price|^cost/), rules: col(/^rules|^notes/), where: col(/where/), holder: col(/^holder/), quest: col(/^quest/), section: col(/^section/), source: col(/^source/) }
  if (at.name < 0) throw new Error('That file needs a column called Name in its first row.')
  const known = new Set(Object.values(at))
  return rows.filter(r => r[at.name]).map(r => {
    const get = (k: keyof typeof at) => at[k] < 0 ? undefined : r[at[k]] || undefined, type = (get('type') ?? '').toLowerCase(), rarity = get('rarity')?.toLowerCase(), value = get('value')
    const extra = r.flatMap((v, i) => v && !known.has(i) ? [`${head[i]}: ${v}`] : []), cp = value && /^[\d,]+ ?[gsc]p\b/i.test(value) ? readCoins(value.match(/^[\d,]+ ?[gsc]p/i)![0].replace(/,/g, '')) : undefined
    const data: Item = { name: get('as') ?? get('name')!, ...sortOf(type, get('name')!) }
    if (rarity && (RARITIES as readonly string[]).includes(rarity)) data.rarity = rarity
    if (/^(yes|y|true|required)/i.test(get('att') ?? '')) data.att = true
    if (get('text')) data.text = get('text'); if (cp) data.cp = cp
    return { data, dm: JSON.parse(JSON.stringify({ real: get('as') && get('as') !== get('name') ? get('name') : undefined, hidden: get('hidden'), rules: [get('rules'), ...extra].filter(Boolean).join('\n') || undefined, value, where: get('where'), holder: get('holder'), quest: get('quest'), section: get('section'), source: get('source') })) as DmNotes }
  })
}
