import type { Character } from '../rules/character'
import { features, hasFeat, subclassId } from '../rules/engine'
import { FEAT } from '../rules/data'
import { working } from './magic'
import type { Held, Monster, Player } from './types'

/** Damage by kind: what resists it, what it ignores, and what is left. No screens in here. */
export const TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder']
/** n of one kind of damage. m says it is magical, and p that it ignores Resistance. */
export type Part = { n: number; t: string; m?: boolean; p?: boolean }
/** What a creature shrugs off or fears, by kind: r resists, i immune, v vulnerable. A capital only counts against damage that isn't magical. */
export type Guard = Record<string, string>
const BPS = ['bludgeoning', 'piercing', 'slashing'], types = (t: string) => TYPES.filter(x => new RegExp(`\\b${x}\\b`, 'i').test(t))
const every = (t: string) => { const [all, but = ''] = t.split(/\b(?:except|but|other than)\b/i); return /\ball\b/i.test(all) && !types(all).length ? TYPES.filter(x => !types(but).includes(x)) : types(all) }
const put = (g: Guard, t: string, k: string) => { if (!(g[t] ?? '').includes(k)) g[t] = [...(g[t] ?? '') + k].sort().join('') }

/** Reads the resistance lines of a stat block. */
export function guardOf(m: Pick<Monster, 'res' | 'imm' | 'vuln'>): Guard {
  const g: Guard = {}
  for (const [text, k] of [[m.res, 'r'], [m.imm, 'i'], [m.vuln, 'v']] as const) for (const s of (text ?? '').split(';')) {
    if (/\bfrom magic(al)? weapons?\b|\bwielded by\b/i.test(s)) continue       // a rakshasa's narrow weakness is the DM's call
    const plain = /non-?magical|mundane|\bnot? magic|aren.t magic/i.test(s)
    for (const t of every(s)) put(g, t, plain && BPS.includes(t) ? k.toUpperCase() : k)
  }
  return g
}
export const sameGuard = (a: Guard | null | undefined, b: Guard) => !!a && Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => a[k] === b[k])
/** Whether a stat block says a condition can't take hold. */
export const shrugs = (m: Pick<Monster, 'imm'> | undefined, condition: string) => new RegExp(`\\b${condition === 'exhausted' ? 'exhaustion' : condition}\\b`, 'i').test(m?.imm ?? '')

export const total = (l: Part[]) => l.reduce((s, x) => s + x.n, 0)
/** The same mix of damage, adding up to another number. */
export function scaled(l: Part[], to: number): Part[] {
  const sum = total(l); if (sum === to || !l.length) return l
  if (!sum) return l.map((x, i) => ({ ...x, n: i ? 0 : to }))
  const out = l.map(x => ({ ...x, n: Math.floor(x.n * to / sum) })), big = out.reduce((a, x, i) => x.n > out[a].n ? i : a, 0)
  out[big].n += to - total(out); return out
}
/** What is left after a made save, then Resistance, then Vulnerability, in the rules' own order. The database's dnd.guarded does the same sums for players' hits. */
export function soften(l: Part[], g: Guard, o: { half?: boolean; conditions?: string[] } = {}): { n: number; why: string[] } {
  const sum: Record<string, number> = { '': 0, r: 0, v: 0, rv: 0 }, why: string[] = []
  for (const x of l) {
    let k = g[x.t] ?? ''; k = x.m ? k.replace(/[RIV]/g, '') : k.toLowerCase()
    if (o.conditions?.includes('petrified')) k += 'r'; if (x.p) k = k.replace(/r/g, '')
    if (k.includes('i')) { why.push(`immune to ${x.t}`); continue }
    const r = k.includes('r'), v = k.includes('v'); sum[(r ? 'r' : '') + (v ? 'v' : '')] += x.n
    if (r && !v) why.push(`resists ${x.t || 'it'}`); if (v && !r) why.push(`vulnerable to ${x.t}`)
  }
  const h = (n: number) => o.half ? Math.floor(n / 2) : n
  return { n: h(sum['']) + Math.floor(h(sum.r) / 2) + h(sum.v) * 2 + Math.floor(h(sum.rv) / 2) * 2, why }
}
export const sayParts = (l: Part[]) => l.filter(x => x.n && x.t).map(x => l.length > 1 ? `${x.n} ${x.t}` : x.t).join(' + ')

/** Rules text that gives a lasting Resistance or Immunity, not one that has to be switched on. */
function reads(text: string, g: Guard) {
  for (const s of text.replace(/\*\*|\*/g, '').split(/(?<=[.!])\s+|\n+/)) {
    if (/\b(while (?!you wear|wearing|you.re wearing|attuned|holding|you hold)|when|until|for 1 minute|for an? |as an? (?:magic |bonus )?action|reaction|if you|your allies|creatures?)\b/i.test(s)) continue
    const k = /\byou (?:also )?(?:have|gain|are|resist)\b|\bwearer\b|^\s*(?:resist|immun)/i.test(s); if (!k) continue
    const plain = /non-?magical/i.test(s)
    const r = s.match(/\bresist(?:ance|s)?\b(?: to)?(?: all)? ([^.]*?)\bdamage\b/i), i = s.match(/\bimmun(?:e|ity) to ([^.]*?)\bdamage\b/i)
    for (const t of r ? types(r[1]) : []) put(g, t, plain && BPS.includes(t) ? 'R' : 'r')
    for (const t of i ? types(i[1]) : []) put(g, t, plain && BPS.includes(t) ? 'I' : 'i')
  }
}
const GENIE: Record<string, string> = { dao: 'bludgeoning', djinni: 'thunder', efreeti: 'fire', marid: 'cold' }
/** What this character resists by itself: species, class, feats and worn magic. Ones that are switched on, such as Rage, are one tap when the save comes up. */
export function wards(c: Character | null, me: Pick<Player, 'extra'>, bag: Held[]): Guard {
  const g: Guard = {}, got = (k: string) => c?.picks[k] ?? []
  for (const f of c ? features(c) : []) if (f.when === 'always') reads(f.text, g)
  if (c) {
    const sub = subclassId(c)
    if (sub === 'draconic-sorcery' && c.level >= 6) for (const t of got('element')) put(g, t.toLowerCase(), 'r')
    if (sub === 'fiend-patron' && c.level >= 10) for (const t of got('resist')) put(g, t.toLowerCase(), 'r')
    if (sub === 'genie-patron' && c.level >= 6) for (const t of got('sub:genie')) if (GENIE[t]) put(g, GENIE[t], 'r')
  }
  for (const h of bag) if (working(h)) { reads(h.data.text ?? '', g); const t = h.data.name.match(/\b(\w+) resistance\b/i)?.[1].toLowerCase(); if (t && TYPES.includes(t) && !/potion|scroll/i.test(h.data.kind)) put(g, t, 'r') }
  for (const t of me.extra?.traits ?? []) { reads(t.note, g); if (/resist|immun/i.test(t.name)) for (const x of types(t.name)) put(g, x, /immun/i.test(t.name) ? 'i' : 'r') }
  return g
}
/** Kinds of damage this character deals that ignore Resistance. With a spell's name left out it is about weapons. */
export function ignores(c: Character | null, spell: boolean): string[] {
  if (!c) return []
  const adept = Object.keys(c.picks).filter(k => k.endsWith(':type') && c.picks[k.slice(0, -5)]?.[0] === 'elemental-adept').flatMap(k => c.picks[k])
  return [...(spell ? adept : []), ...(FEAT.has('poisoner') && hasFeat(c, 'poisoner') ? ['poison'] : []), ...(hasFeat(c, 'boon-of-irresistible-offense') ? BPS : []), ...(spell && c.classId === 'cleric' && features(c).some(f => /^inescapable destruction$/i.test(f.name)) ? ['necrotic'] : [])]
}
/** The kind of damage an extra adds, where it isn't the weapon's own. An empty one is the player's choice, so nothing resists it. */
const ADDS: Record<string, string> = { 'Divine Smite': 'radiant', 'Radiant Strikes': 'radiant', 'Hunter’s Mark': 'force', Hex: 'necrotic', 'Divine Strike': 'radiant', 'Arcane Jolt': 'force', 'Lunar Form': 'radiant', 'Dreadful Strikes': 'psychic', 'Dreadful Strike': 'psychic', 'Touch of Death': 'necrotic', 'Symbiotic Entity': 'necrotic', 'Planar Warrior': 'force', 'Gathered Swarm': 'piercing', 'Psychic Blades': 'psychic', 'Polar Strikes': 'cold', 'Elemental Cleaver': '', 'Divine Fury': 'radiant', 'Psionic Strike': 'force', 'Hand of Harm': 'necrotic' }
export const addsType = (label: string, c?: Character) => label === 'Genie’s Wrath' ? GENIE[c?.picks['sub:genie']?.[0] ?? ''] ?? '' : ADDS[label.split(',')[0]]
/** Spells that always deal two kinds at once. The rules file only lists the first one's dice. */
const BOTH: Record<string, [string, string]> = { 'Ice Storm': ['', '4d6 cold'], 'Flame Strike': ['', '5d6 radiant'], 'Meteor Swarm': ['', '20d6 bludgeoning'], 'Destructive Wave': ['5d6', '5d6 radiant'], 'Jallarzi’s Storm of Radiance': ['2d10', '2d10 thunder'] }
export const second = (name: string) => { const b = BOTH[name]; return b && { first: b[0], dice: b[1].split(' ')[0], type: b[1].split(' ')[1] } }
