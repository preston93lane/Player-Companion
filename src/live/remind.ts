import { plain, readMove, type Move } from './moves'
import type { Foe, Line, Monster } from './types'

/** What a stat block's own traits should bring to the DM's mind, and when. No screens in here. */
export type Lean = { name: string; way: 1 | -1; text: string; when: string; know?: 'bloodied' | 'hurt' | 'grappled'; lasts: 'fight' | 'turn' | 'target' }   // know: the board can tell by itself. lasts: how long the DM's tap on it holds
const sentences = (t: string) => plain(t).split(/(?<=[.!])\s+(?=[A-Z])|\n+/).map(x => x.replace(/^[\s*-]+|^(?:in addition|furthermore|also),?\s+/gi, '').replace(/^./, c => c.toUpperCase())).filter(Boolean)
const has = (l: string[], ...c: string[]) => c.some(x => l.some(k => k.split(':')[0] === x))
/** The part of a rule that says when it counts, short enough for a button. */
function when(name: string, s: string) {
  if (/pack tactics/i.test(name)) return 'an ally of it is within 5 ft of them'
  const t = s.match(/^((?:while|when|if|during|in|on) [^,]+),/i)?.[1] ?? s.match(/attack rolls?\b[^.]*?\b(?:against|when|while|if|provided)\b[^.]*/i)?.[0].replace(/^attack rolls?\s*(?:it makes\s*)?/i, '') ?? ''
  return t.length > 70 ? t.slice(0, 67).replace(/\s+\S*$/, '') + '…' : t.replace(/^./, c => c.toLowerCase())
}
/** Traits that give this creature Advantage or Disadvantage on its own attacks. Ones about attacks made against it are left out. */
export const attackLeans = (m: Monster): Lean[] => (m.traits ?? []).flatMap(([name, t]) => {
  for (const s of sentences(t)) {
    const x = s.match(/^([^.]*?)(?:\b(?:has|have|gains?|makes?|give itself)\b[^.]*?|^|^in [\w ]+)\b(dis)?advantage on (?:[^.]*?(?:\b(?:and|or)|,) )?(?:its |an? |all |any |the |every )?(?:(?:first|next|melee|ranged|weapon|spell|bite|claw|gore|unarmed) )*(?:weapon )?attacks?(?: rolls?)?\b([^.]*)/i); if (!x || /(?:n.t|not|without) (?:have |suffer )?disadvantage/i.test(s)) continue
    if (/\b(target|creatures?|attackers?|enem(?:y|ies)|anyone|humanoids?|characters?|wearer|rider|others?)\b/i.test(x[1].replace(/^(?:while|when|if)[^,]*,/i, '')) || /^\s*(?:made )?(?:against|targeting) (?:it|him|her|them|the (?!target|creature|same|grappled)[\w' -]+?)(?=[.,;]|$| (?:unless|while|until|have|has|by))/i.test(x[3])) continue
    const know = /\bbloodied\b|half its hit point|half of its hit point/i.test(s) && !/target|creature/i.test(s) ? 'bloodied' as const : /(?:doesn.t|does not) have all (?:of )?its hit points|(?:below|missing|fewer than).{0,20}hit points|\bbloodied (?:creature|target)/i.test(s) ? 'hurt' as const : /\bgrappl(?:ed|ing)\b/i.test(x[3]) ? 'grappled' as const : undefined
    return [{ name: readMove([name, '']).title, way: x[2] ? -1 as const : 1 as const, text: s, when: when(name, s), know, lasts: /\b(sun)?light\b|darkness/i.test(s) ? 'fight' as const : /\b(creature|target|against|vs)\b/i.test(s.slice(x.index! + x[1].length)) ? 'target' as const : 'turn' as const }]
  }
  return []
})
/** Whether the board already shows that one of those counts right now. */
export const counts = (l: Lean, f: Pick<Foe, 'hp' | 'max_hp'>, t?: { hp: number; max: number; conditions: string[] }) => l.know === 'bloodied' ? (f.hp ?? 1) <= (f.max_hp ?? 1) / 2 : l.know === 'hurt' ? !!t && t.hp < t.max : l.know === 'grappled' ? !!t && has(t.conditions, 'grappled') : false

/** Things that happen by themselves at the start or end of its turn, such as Regeneration or an aura. heal is how much it gets back. */
export type Beat = { at: 'start' | 'end'; m: Move; heal?: number }
export const beats = (m: Monster): Beat[] => (m.traits ?? []).flatMap(([name, t]): Beat[] => {
  for (const s of sentences(t)) {
    const x = s.match(/\bat the (start|end) of (?:each of )?(its|his|her|the [\w' -]+?[’']s?) (?:next )?turns?\b/i); if (!x) continue
    const own = x[2].toLowerCase(), before = s.slice(0, x.index); if (/\b(target|creature|victim)\b/i.test(own) || own === 'its' && /\b(target|creatures?|humanoid|anyone|victim|saving throw|save)\b/i.test(before) || /\buntil\b[^.]*$/i.test(before)) continue
    const v = readMove([name, t]), heal = s.match(/\bregains? (\d+)(?: \([^)]*\))? (?:hit points|HP)/i)
    return [{ at: x[1].toLowerCase() as 'start' | 'end', m: { ...v, text: s }, ...(heal ? { heal: +heal[1] } : {}) }]
  }
  return []
})
/** Older stat blocks tuck bonus actions and reactions in among the traits. */
export const tucked = (m: Monster, what: 'bonus action' | 'reaction'): Line[] => (m.traits ?? []).filter(([n, t]) => !/spellcasting/i.test(n) && sentences(t).some(s => { const i = s.search(new RegExp(`\\b(?:as an?|takes? an?|uses? (?:its|a)|with an?) ${what}\\b`, 'i')); return i >= 0 && !/\b(target|creature|ally|allies|anyone|wearer|rider)\b/i.test(s.slice(0, i)) }))

/** What its own conditions mean for its turn, in a line each. */
const MEANS: [string[], string][] = [
  [['stunned', 'paralyzed', 'unconscious', 'petrified', 'incapacitated'], 'It can’t take actions, bonus actions or reactions.'],
  [['grappled', 'restrained'], 'It can’t move until it gets free.'], [['prone'], 'Standing up costs half its Speed. Until then its attacks have Disadvantage.'],
  [['frightened'], 'It can’t move closer to what scares it, and attacks with Disadvantage while it can see it.'], [['charmed'], 'It can’t attack whoever charmed it.'], [['blinded'], 'It can’t see, and attacks with Disadvantage.'],
  [['poisoned'], 'Its attacks have Disadvantage.'], [['invisible'], 'Its attacks have Advantage.'], [['bane'], 'A d4 comes off its attacks and saves.'], [['concentrating'], 'It is holding a spell, so it can’t start another that needs concentration.'],
]
export const stuck = (l: string[]) => has(l, 'stunned', 'paralyzed', 'unconscious', 'petrified', 'incapacitated')
export const meaning = (l: string[]) => MEANS.flatMap(([c, t]) => { const mine = c.filter(x => has(l, x)); return mine.length ? [{ mine, text: t }] : [] })

/** What tilts a creature's saving throw, and whether it fails or halves by rule. fx is what a failure would do to it. */
export function saveLean(m: Monster | undefined, f: Pick<Foe, 'conditions' | 'hp' | 'max_hp'>, ab: string, o: { magic?: boolean; dodging?: boolean; fx?: string[] } = {}) {
  const adv: string[] = [], dis: string[] = [], l = f.conditions, traits = m?.traits ?? [], resists = traits.some(([n, t]) => /^magic resistance/i.test(n) || /advantage on saving throws against (?:any )?(?:spells|magic)/i.test(plain(t)))
  if (resists && o.magic) adv.push('Magic Resistance')
  for (const [n, t] of traits) for (const s of sentences(t)) {
    const x = s.match(/\badvantage on [^.]*?\bsaving throws?\b([^.]*)/i); if (!x || /\bdisadvantage on [^.]*?saving/i.test(s) || /\b(target|creatures? (?:has|have))\b/i.test(s)) continue
    if (/bloodied/i.test(s) ? (f.hp ?? 1) <= (f.max_hp ?? 1) / 2 : (o.fx ?? []).some(c => new RegExp(`\\b${c === 'poisoned' ? 'poison(?:ed)?' : c}\\b`, 'i').test(x[1]))) adv.push(readMove([n, '']).title)
  }
  if (ab === 'dex' && o.dodging && !stuck(l) && !has(l, 'grappled', 'restrained')) adv.push('it is Dodging')
  if (ab === 'dex' && has(l, 'restrained')) dis.push('it is Restrained')
  return { adv, dis, at: +(adv.length > 0) - +(dis.length > 0), resists, fails: (ab === 'str' || ab === 'dex') && has(l, 'stunned', 'paralyzed', 'unconscious', 'petrified'), evades: ab === 'dex' && traits.some(([n]) => /^evasion/i.test(n)) && !stuck(l) }
}
/** Legendary Resistance and its uses, when it has any. */
export const refusal = (m?: Monster) => (m?.traits ?? []).filter(([n]) => /^legendary resistance/i.test(n)).map(readMove)[0]
/** What a move uses up on this creature's turn. extra is part of its Multiattack, so it costs nothing more. */
export type Cost = 'attack' | 'action' | 'extra' | 'bonus' | 'reaction' | 'legendary' | 'lair' | ''
export function costOf(m: Monster, v: Move, time?: string): Cost {
  if (time === 'bonus-action') return 'bonus'; if (time === 'reaction') return 'reaction'; if (v.atk && !v.spell) return 'attack'
  const t = plain(m.actions?.find(a => /^multiattack/i.test(a[0]))?.[1] ?? ''), name = new RegExp(`\\b${v.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b${v.spell ? '|\\bSpellcasting\\b(?! to cast)' : ''}`, 'i')
  for (const s of t.split(/(?<=\.)\s+/)) if (v.title.length > 2 && name.test(s)) return /\breplace\b|\bin place of\b|\binstead of\b/i.test(s) ? 'attack' : 'extra'
  return 'action'
}
