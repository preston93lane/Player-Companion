import { D, type Spell } from '../rules/data'
import { CONDITIONS } from './parts'
import type { Line, Monster } from './types'

/** Reads a stat block's own words into something the DM can tap: attacks, saving throws, damage, limits and spells. No screens in here. */
export type Dmg = { dice: string; type: string; when?: string; or?: string }   // when: it only counts if this is true. or: it replaces the first one
export type Hurt = { list: Dmg[]; conds: string[]; maybe: boolean }            // maybe: the conditions depend on something, such as the target's size
export type Attack = Hurt & { hit: number }
export type Save = Hurt & { ab: string; dc: number; half: boolean }
/** at is the lowest d6 that brings it back at the start of the creature's turn. */
export type Limit = { n: number; at?: number }
/** spell marks a real spell, which Magic Resistance helps against. */
export type Move = { name: string; title: string; text: string; atk?: Attack; save?: Save; dmg?: Hurt; limit?: Limit; cost: number; spell?: boolean }

const AB = 'str|dex|con|int|wis|cha', ABILITY = '(str(?:ength)?|dex(?:terity)?|con(?:stitution)?|int(?:elligence)?|wis(?:dom)?|cha(?:risma)?)'
const TYPES = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder'
export const plain = (t: string) => t.replace(/<br\s*\/?>/gi, '\n').replace(/\*\*|__|(?<![a-z0-9])_|_(?![a-z0-9])/gi, '').replace(/[−–](?=\s*\d)/g, '-').replace(/ \[Area of Effect\]\|XPHB\|\w+/g, '').replace(/\|XPHB\|/g, ' ')
const ab3 = (s: string) => s.slice(0, 3).toLowerCase()

/** Every "13 (1d10 + 8) Slashing damage" in a stretch of text, with what joins them. Damage that comes later, turn after turn, is left to the DM. */
function damage(t: string): Dmg[] {
  const out: Dmg[] = [], re = new RegExp(`(?:(\\d+)\\s*)?\\(?(\\d+d\\d+(?:\\s*[+-]\\s*\\d+)?)\\)?\\s+((?:(?:${TYPES}|or|and|,)\\s*)*)(damage)?|\\b(\\d+)\\s+(${TYPES})\\s+damage`, 'gi')
  let end = 0
  for (const m of t.matchAll(re)) {
    const type = (m[3] || m[6] || '').trim().replace(/\s*(,|or|and)$/i, '').toLowerCase(); if (!m[4] && !m[6] && !type) continue
    const before = t.slice(end, m.index), after = t.slice(m.index + m[0].length); end = m.index + m[0].length
    if (/^[^.;]{0,40}?\b(at the (start|end) of|each time|every|per round|whenever)\b/i.test(after)) continue
    const when = after.match(/^\s*,?\s*((?:if|when|while|on a) [^.,;]+)/i)?.[1]?.trim()
    out.push({ dice: (m[2] ?? m[5]).replace(/\s+/g, ''), type, ...(out.length && /\bor\b[^.]*$/i.test(before) && !/\bplus\b/i.test(before) ? { or: when ?? 'instead' } : when && out.length ? { when } : {}) })
  }
  return out
}
const sentences = (t: string) => t.split(/(?<=[.!])\s+(?=[A-Z])|\n+/)
/** The first sentence that does damage. What follows it is usually about later turns. */
const firstHurt = (t: string) => { for (const s of sentences(t)) { const l = damage(s); if (l.length) return l } return [] }
const NAMES = Object.keys(CONDITIONS).filter(c => !c.includes('-') && c !== 'concentrating' && c !== 'exhausted')
/** Conditions this puts on a creature, not ones it already had to have. */
function conditions(t: string): string[] {
  const found = new Set<string>(), any = NAMES.join('|')
  for (const m of t.matchAll(new RegExp(`(\\b(?:that|who) (?:is willing or that )?|\\bif [^.,]*?)?\\b(?:has|have|is|are|be|becom(?:es?|ing)|knocked|fall|falls|and)\\s+(?:also |both |magically )?(?:the )?((?:${any})(?:(?:,? and |, | or )(?:the )?(?:${any}))*)(?!-)`, 'gi'))) if (!m[1]) for (const n of m[2].toLowerCase().matchAll(new RegExp(any, 'g'))) found.add(n[0])
  return [...found]
}
const maybe = (t: string) => sentences(t).some(s => /\b(if|unless|while|when|swallowed)\b/i.test(s) && conditions(s).length > 0)

export function readMove([name, raw]: Line): Move {
  const text = plain(raw), title = name.replace(/\s*\((?:recharges?|\d+\s*\/\s*(?:day|turn|rest|short|long)|costs?)[^)]*\)/gi, '').trim() || name, out: Move = { name, title, text, cost: +(name.match(/costs? (\d)/i)?.[1] ?? 1) }
  const r = name.match(/recharges?\s*(\d)?/i), d = name.match(/(\d+)\s*\/\s*(?:day|rest|short|long)/i)
  if (d) out.limit = { n: +d[1] }; else if (r) out.limit = { n: 1, ...(r[1] ? { at: +r[1] } : {}) }
  const hit = text.match(/attack(?: roll)?s?\s*:\s*\+?(-?\d+)/i) ?? text.match(/\+(\d+)\s+to hit(?! with)/i)
  // "Dexterity Saving Throw: DC 21", "DC 15 Constitution saving throw" and "(DC 16 Dex half)". One the creature itself has to make is not for the players.
  const saves = [...text.matchAll(new RegExp(`\\b${ABILITY} saving throws?\\s*(?::|\\()?\\s*DC\\s*(\\d+)|\\bDC\\s*(\\d+)\\s+${ABILITY}\\b(?=\\s+(?:sav|half|or|neg)|\\)| \\w+ sav)`, 'gi'))].filter(m => !/escape\s*$/i.test(text.slice(0, m.index)))
  const s = saves[0], at = s?.index ?? text.length
  if (hit) {
    const from = hit.index! + hit[0].length, rest = text.slice(from, at > from ? at : text.length).replace(/^[^]*?\bhit:/i, ''), list = firstHurt(rest), bare = rest.match(/^\s*\d+ \((\d+d\d+(?: ?[+-] ?\d+)?)\)/)
    out.atk = { hit: +hit[1], list: list.length || !bare ? list : [{ dice: bare[1].replace(/ /g, ''), type: '' }], conds: conditions(rest), maybe: maybe(rest) }
  }
  if (s && !(hit && at < hit.index!)) {
    const after = text.slice(at + s[0].length), fail = after.split(/\b(?:Success|On a success|Failure or Success)\b/i)[0], early = out.atk ? [] : firstHurt(text.slice(0, at)), own = firstHurt(fail), does = own.length || !early.length ? fail : text.slice(0, at) + fail
    out.save = { ab: ab3(s[1] ?? s[4]), dc: +(s[2] ?? s[3]), list: own.length ? own : early, half: /\bhalf\b/i.test(after.replace(/half (?:its|their|your|the target.s) speed/gi, '')) || !out.atk && /\bhalved\b/i.test(text), conds: conditions(does), maybe: maybe(does) }
  }
  if (!hit && !s) { const m = text.match(/\b(?:takes?|dealing|deals|taking|suffers?)\b/i), list = m ? firstHurt(text.slice(m.index)) : []; if (list.length) out.dmg = { list, conds: conditions(text), maybe: maybe(text) } }
  return out
}
// The rules file left out how often most 2024 moves can be used. These come from the same creatures in the 2014 SRD: the number is the lowest d6 that brings the move back.
const BACK: Record<string, number> = { 'acid breath': 5, 'lightning breath': 5, 'poison breath': 5, 'fire breath': 5, 'cold breath': 5, 'steam breath': 5, 'petrifying breath': 5, 'dragon\'s breath': 5, 'frost breath': 6, 'blinding breath': 6, whirlwind: 4, whelm: 4, 'acid spray': 6, possession: 6, web: 5, 'blinding spittle': 5, 'horror nimbus': 5, slow: 5, spores: 6 }
const DAILY: Record<string, number> = { 'darkness aura': 1, 'fetid cloud': 1, 'nightmare haunting': 1, scare: 1, 'animate trees': 1, 'stunning screech': 1 }
export const readMoves = (m: Monster, l: Line[] = []): Move[] => l.map(readMove).map(v => { const k = v.title.toLowerCase(); if (v.limit || m.src !== '5.5e') return v
  return BACK[k] ? { ...v, limit: { n: 1, at: /mephit/i.test(m.name) ? 6 : BACK[k] } } : DAILY[k] ? { ...v, limit: { n: DAILY[k] } } : v })
/** Moves such as "makes one Rend attack" borrow the roll of the action they name. */
export const borrowed = (m: Move, from: Move[]) => m.atk || m.save || m.dmg ? [] : from.filter(a => a !== m && (a.atk || a.save || a.dmg) && a.title.length > 2 && new RegExp(`\\b(?:makes?|uses?|using)\\b[^.]*\\b${a.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i').test(m.text))
const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 }
/** How many attacks its Multiattack gives it, when it says a plain number. "One Bite attack and two Claw attacks" is three, and "two Claw attacks or two Bow attacks" is two. */
export function attacksOf(m: Monster) {
  const t = m.actions?.find(a => /^multiattack/i.test(a[0]))?.[1]; if (!t) return 1
  for (const s of plain(t).split(/(?<=\.)\s+/)) {
    if (/\breplace\b|\binstead\b|\bas many\b/i.test(s)) continue
    let sum = 0, best = 0, end = 0
    for (const x of s.matchAll(/\b(one|two|three|four|five|six|seven|eight)\b(?:(?!\b(?:one|two|three|four|five|six|seven|eight)\b)[^.:;])*?\battacks?\b|\battacks (twice|three times|four times)/gi)) {
      const n = COUNT[x[1]?.toLowerCase()] ?? ({ twice: 2, 'three times': 3, 'four times': 4 } as Record<string, number>)[x[2].toLowerCase()]
      sum = /\bor\b/i.test(s.slice(end, x.index)) ? n : sum + n; best = Math.max(best, sum); end = x.index + x[0].length; if (s[end] === ':') break
    }
    if (best) return best
  }
}

/** One row of a caster's list: "1/Day Each: Fireball, Fly" or "3rd level (3 slots): haste". each means every spell has its own uses. */
export type SpellRow = { label: string; n?: number; each: boolean; spells: { name: string; spell?: Spell }[] }
export type Casting = { dc?: number; hit?: number; rows: SpellRow[] }
const flat = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s*\([^)]*\)|\*/g, '').trim(), BY = new Map(D.spells.map(s => [flat(s.name), s]))
export function readCasting(l: Line[]): Casting | undefined {
  const own = l.map(([n, t]) => [n, plain(t)]).filter(([n, t]) => /spellcasting/i.test(n) || /spell save DC/i.test(t)); if (!own.length) return
  const all = own.map(x => x[1]).join('\n'), dc = all.match(/save DC\s*(\d+)/i), hit = all.match(/\+(\d+) to hit with/i)
  const rows = [...all.matchAll(/(?:^|\n)[\s*•-]*((?:at will|constant|cantrips?|\d+\s*\/\s*day|\d+(?:st|nd|rd|th)[- ]level)[^:\n]*):\s*([^\n]+)/gi)].map((m): SpellRow => ({ label: m[1].trim().replace(/^./, c => c.toUpperCase()), ...(/^\d+\s*\//.test(m[1]) ? { n: parseInt(m[1], 10) } : /(\d+) slots?/i.test(m[1]) ? { n: +m[1].match(/(\d+) slots?/i)![1] } : {}), each: /each/i.test(m[1]) || !/slot/i.test(m[1]),
    spells: m[2].replace(/\.$/, '').split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean).map(name => ({ name: name.replace(/\*/g, '').replace(/^./, c => c.toUpperCase()), spell: BY.get(flat(name)) })) }))
  return { dc: dc ? +dc[1] : undefined, hit: hit ? +hit[1] : undefined, rows }
}
/** A spell as something to roll with this creature's numbers. A cantrip grows with the creature's challenge rating. */
export function spellMove(x: Spell, c: Casting, cr = 0): Move {
  const up = x.lv ? 1 : cr >= 17 ? 4 : cr >= 11 ? 3 : cr >= 5 ? 2 : 1, list: Dmg[] = x.dice && !/regain|restor/i.test(x.text.slice(0, 400)) ? [{ dice: x.dice.replace(/\s+/g, '').replace(/^\d+/, n => String(+n * up)), type: x.dtype[0] ?? '' }] : [], conds = conditions(x.text.split(/at the end of each/i)[0])
  const base: Move = { name: x.name, title: x.name, text: x.text, cost: 1, spell: true }
  return x.atk && c.hit !== undefined ? { ...base, atk: { hit: c.hit, list, conds, maybe: false } } : x.save && c.dc ? { ...base, save: { ab: x.save, dc: c.dc, list, half: /half (?:as much|the|damage)/i.test(x.text), conds, maybe: false } } : list.length ? { ...base, dmg: { list, conds: [], maybe: false } } : base
}

/** Spells a move casts by name, such as "uses Spellcasting to cast Scorching Ray". */
export const spellsIn = (m: Move) => /^spellcasting/i.test(m.name) ? [] : [...m.text.matchAll(/\bcasts? ((?:[A-Z][\w'’]*|of|the|and|from|or)(?: (?:[A-Z][\w'’]*|of|the|and|from|or))*)/g)].flatMap(x => { const whole = BY.get(flat(x[1])); return whole ? [whole] : x[1].split(/ or /).flatMap(n => BY.get(flat(n)) ?? []) })

/** The dice of one part, thrown. */
export type Thrown = { part: Dmg; rolls: number[]; flat: number; more: number[] }   // more is the second set of dice, which only a critical hit counts
const d = (n: number) => 1 + Math.floor(Math.random() * n)
export const throwDamage = (list: Dmg[], die: (n: number) => number = d): Thrown[] => list.map(part => { const m = part.dice.match(/^(\d+)d(\d+)([+-]\d+)?$/)
  const set = () => m ? Array.from({ length: +m[1] }, () => die(+m[2])) : []
  return { part, rolls: set(), flat: m ? +(m[3] ?? 0) : +part.dice || 0, more: set() } })
/** Monsters crit by the book: every damage die is rolled twice. The house rule that maxes the dice first is for players only. */
export const sumOf = (l: Thrown[], crit = false) => Math.max(0, l.reduce((s, x) => s + x.flat + [...x.rolls, ...(crit ? x.more : [])].reduce((a, b) => a + b, 0), 0))
export const sayDice = (l: Dmg[]) => l.filter(x => !x.or && !x.when).map(x => `${x.dice.replace(/([+-])/, ' $1 ')}${x.type ? ' ' + x.type : ''}`).join(' + ')

/** A save's name as players see it carries what a failure does, such as "Web (fail: Restrained)", so their phone can set it. */
export const withConds = (what: string, conds: string[]) => { const end = conds.length ? ` (fail: ${conds.map(c => CONDITIONS[c][0]).join(', ')})` : ''; return end.length > 50 ? what.slice(0, 60) : what.slice(0, 60 - end.length) + end }
export const condsIn = (what: string) => (what.match(/\(fail: ([^)]+)\)$/)?.[1] ?? '').split(', ').flatMap(n => Object.keys(CONDITIONS).filter(k => CONDITIONS[k][0].toLowerCase() === n.toLowerCase()))

/** Lair actions are kept as one paragraph each: "Name. What it does." */
export const readLines = (t: string): Line[] => t.split(/\n+/).map(x => x.replace(/^[\s*•-]+/, '').trim()).filter(Boolean).map((x): Line => { const i = x.search(/[.:]\s/); return i < 0 || i > 60 ? ['', x] : [x.slice(0, i), x.slice(i + 1).trim()] })
/** Our own ready-made ones, for any place. The DM changes the numbers to suit. */
export const LAIR: Line[] = [
  ['Falling rocks', 'Stone breaks loose from the ceiling. DC 15 Dexterity saving throw, taking 10 (3d6) bludgeoning damage on a failed save, or half as much on a success.'],
  ['Tremor', 'The ground heaves. DC 15 Dexterity saving throw or be knocked prone.'],
  ['Grasping growth', 'Roots, chains or hands reach up from the floor. DC 15 Strength saving throw or be restrained until the next lair action.'],
  ['Choking gas', 'A foul cloud rolls through part of the lair. DC 15 Constitution saving throw or be poisoned until the next lair action.'],
  ['Burst of flame', 'Fire erupts from a crack. DC 15 Dexterity saving throw, taking 14 (4d6) fire damage on a failed save, or half as much on a success.'],
  ['Freezing wind', 'A blast of icy air. DC 15 Constitution saving throw, taking 10 (3d6) cold damage on a failed save, or half as much on a success.'],
  ['Arcing lightning', 'A bolt leaps between points in the room. DC 15 Dexterity saving throw, taking 13 (3d8) lightning damage on a failed save, or half as much on a success.'],
  ['Whispers of dread', 'Voices fill everyone’s head. DC 15 Wisdom saving throw or be frightened until the next lair action.'],
  ['Smothering dark', 'Every light goes out. DC 15 Constitution saving throw or be blinded until the next lair action.'],
]
/** The conditions a failed save can bring, in the order of the list everyone knows. */
export const SETS = Object.keys(CONDITIONS).filter(c => !c.includes('-') && !['bane', 'concentrating', 'exhausted'].includes(c))
