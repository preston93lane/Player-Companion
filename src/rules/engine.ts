// Works out every number on the sheet from the player's choices, and keeps the reasons.
import { FEAT_KIT, MARKS, type FeatKit } from './books/feats'
import { BG_EXTRA } from './books/older-pasts'
import { ABILITIES, BG_PACKS, CLASS, GIST, SKILLS, FEAT_LINE, abName, type Ab, type Pack } from './meta'
import { ARMOR, BACKGROUND, D, FEAT, INVOCATION, METAMAGIC, SPECIES, SPELL, TRAIT, WEAPON, SUB_GIST, subclasses, type Armor, type Spell, type Trait, type Weapon } from './data'
import type { Character, Worn } from './character'
import { MANEUVER, superiority } from './battle-master'
import { GLAMOUR_SPELLS } from './glamour'
import { LATER, NATURAL_AC, NATURAL, SAVE_HELP, TRAIT_USES } from './books/older-species'
import { speciesKit } from './books/more-origins'
import { BG_MAGIC } from './origins'
import { BOOK, POWER, borrowed, borrows } from './books'
import { PLAN } from './books/artificer'
import type { At, Train, Uses } from './books/kit'

export type Why = { label: string; n: number }
export type Scored = { value: number; why: Why[]; note?: string }
export const mod = (v: number) => Math.floor((v - 10) / 2)
export const sign = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n)
export const prof = (level: number) => 2 + Math.floor((level - 1) / 4)
const sum = (why: Why[], note?: string): Scored => ({ value: why.reduce((a, w) => a + w.n, 0), why, note })
const got = (c: Character, k: string) => c.picks[k] ?? []
const keyLevel = (k: string) => +(k.match(/^asi:(\d+)/)?.[1] ?? 1)
export const slug = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')
export const subclassId = (c: Character) => (c.level >= 3 ? got(c, 'subclass')[0] : undefined)
const subclass = (c: Character) => subclasses(c.classId).find(s => s.id === subclassId(c))
const gist = (id: string) => GIST[id] ?? SUB_GIST[id]
const row = (c: Character) => D.classes[c.classId].table[c.level - 1]
const book = (c: Character) => BOOK.get(subclassId(c) ?? '')
/** The ability behind this character's own spells, whether from the class or from a subclass such as the Eldritch Knight. */
export const castOf = (c: Character): Ab | undefined => CLASS[c.classId]?.cast ?? borrows(subclassId(c))
const at = (c: Character): At => { const ab = abilities(c); return { L: c.level, p: prof(c.level), M: a => Math.max(1, mod(ab[a].value)) } }
/** Extra damage a subclass offers on a hit, with a weapon or with a fist. */
export const subclassHits = (c: Character, fist = false) => (book(c)?.hits?.(at(c)) ?? []).filter(h => !!h.fist === fist).map(({ label, dice }) => ({ label, dice }))

/** Ability scores. `except` leaves out one question's answer, so that question can show what it would change. */
export function abilities(c: Character, except = '', upTo = c.level): Record<Ab, Scored> {
  const out = {} as Record<Ab, Scored>
  for (const { id } of ABILITIES) out[id] = sum([{ label: 'Starting score', n: c.base[id] }])
  const put = (a: Ab, n: number, label: string, max: number) => {
    const add = Math.min(n, Math.max(0, max - out[a].value))
    if (add) { out[a].why.push({ label, n: add }); out[a].value += add }
  }
  const keys = Object.keys(c.picks).filter(k => k !== except && (k === 'boost' || k.endsWith(':ab')) && !k.startsWith('lineage') && keyLevel(k) <= Math.min(upTo, c.level))
  for (const k of keys.sort((a, b) => keyLevel(a) - keyLevel(b))) {
    const feat = k === 'boost' ? '' : got(c, k.slice(0, -3))[0]
    if (feat === 'magic-initiate' || k === 'bg:feat:ab' && BACKGROUND.get(c.background)?.feat) continue      // that answer names a casting ability, not an increase
    for (const a of new Set(got(c, k) as Ab[])) put(a, got(c, k).filter(x => x === a).length, k === 'boost' ? 'Background' : `${FEAT.get(feat)?.name ?? 'Feat'}${k.startsWith('asi') ? `, level ${keyLevel(k)}` : ''}`, feat?.startsWith('boon-') ? 30 : 20)
  }
  if (c.level >= 20 && upTo >= 20) {
    if (c.classId === 'barbarian') { put('str', 4, 'Primal Champion', 25); put('con', 4, 'Primal Champion', 25) }
    if (c.classId === 'monk') { put('dex', 4, 'Body and Mind', 25); put('wis', 4, 'Body and Mind', 25) }
  }
  return out
}

export function traitList(c: Character): Trait[] {
  const sp = SPECIES.get(c.species)
  if (!sp) return c.species === 'custom' ? c.own.traits.map(t => TRAIT.get(t)!).filter(Boolean) : []
  const line = sp.lineages.find(l => l.id === got(c, 'lineage')[0])
  const own = [...sp.traits, ...(line?.traits ?? []), ...(LATER[c.species]?.opts.filter(t => c.level >= LATER[c.species].lv && got(c, 'sp:later').includes(t.id)) ?? [])].filter(t => t.level <= c.level || got(c, 'dm:allow').includes(t.id))
  // A better darkvision replaces the basic one.
  return own.some(t => t.id === 'darkvision-120') ? own.filter(t => t.id !== 'darkvision-60') : own
}
/** The level of the extra spell slot a Potent Dragonmark gives. */
export const markSlot = (level: number) => Math.min(5, Math.ceil(level / 2))
/** Spells a dragonmark adds to what the character's class can learn. */
export const markSpells = (c: Character) => new Set(featList(c).flatMap(f => FEAT_KIT[f.id]?.mark?.split(' ') ?? []))
/** The ability that powers the dragonmark, which Potent Dragonmark raises. */
export const markAbility = (c: Character) => { const f = featList(c).find(f => MARKS.includes(f.id)); return f && (FEAT_KIT[f.id].power ?? got(c, f.key + ':cast')[0] as Ab) }
export const languages = (c: Character) => [...new Set(['Common', ...got(c, 'languages'), ...got(c, 'languages:2'), ...got(c, 'bg:languages'), ...BG_EXTRA[c.background]?.speaks ?? [], ...Object.keys(c.picks).filter(k => k.endsWith(':tongue')).flatMap(k => c.picks[k]), ...(c.classId === 'rogue' ? ['Thieves’ Cant'] : []), ...(c.classId === 'druid' || subclassId(c) === 'college-of-the-moon' ? ['Druidic'] : []), ...featList(c).flatMap(f => FEAT_KIT[f.id]?.lang ?? [])])]
export type FeatHeld = { id: string; key: string; level: number; list?: string }
export function featList(c: Character, except = ''): FeatHeld[] {
  const out: FeatHeld[] = [], bg = BACKGROUND.get(c.background)
  if (bg?.feat) out.push({ id: bg.feat, key: 'bg:feat', level: 1, list: BG_MAGIC[bg.id] })
  for (const k of Object.keys(c.picks)) if (/^(bg:feat|sp:feat|asi:\d+|style:\d+|inv:lessons|(bg:feat|sp:feat|asi:\d+|inv:lessons):style)$/.test(k) && k !== except && got(c, k)[0]) out.push({ id: got(c, k)[0], key: k, level: +(k.match(/\d+/)?.[0] ?? 1), list: got(c, k + ':list')[0] })
  return out
}
/** What a feat brings, with the extras of the kind the player picked. A background can pick the kind for them. */
export function kitOf(c: Character, f: { id: string; key: string }): FeatKit | undefined {
  const kit = FEAT_KIT[f.id], more = kit?.option?.opts.find(o => o.id === featOption(c, f))?.kit
  return more ? { ...kit, ...more, cantrips: [...kit.cantrips ?? [], ...more.cantrips ?? []], picks: [...kit.picks ?? [], ...more.picks ?? []] } : kit
}
export const featOption = (c: Character, f: { key: string }) => (f.key === 'bg:feat' ? BG_EXTRA[c.background]?.option : undefined) ?? got(c, f.key + ':option')[0]
export const hasFeat = (c: Character, id: string, except = '') => featList(c, except).some(f => f.id === id)
export function skillSet(c: Character, except = ''): Set<string> {
  const s = new Set(BACKGROUND.get(c.background)?.skills ?? [])
  for (const k of Object.keys(c.picks)) if (k !== except && (['skills', 'sp:skill', 'sp:skill2', 'primal', 'lore', 'war'].includes(k) || k.endsWith(':skills') || k.endsWith(':both'))) got(c, k).forEach(x => s.add(x))
  for (const k of Object.keys(c.picks)) if (k !== except && k.endsWith(':lore')) got(c, k).forEach(x => s.add(x))
  if (subclassId(c) === 'warrior-of-mercy' && (!except || /^asi/.test(except))) ['insight', 'medicine'].forEach(x => s.add(x))      // left out of the level 1 questions, whose answers came first
  if (!except || /^asi/.test(except)) [...book(c)?.knows ?? [], ...book(c)?.masters ?? []].forEach(x => s.add(x))
  speciesKit(c.species)?.knows?.forEach(x => s.add(x))
  if (hasFeat(c, 'boon-of-terror')) s.add('intimidation')
  if (hasFeat(c, 'boon-of-skill')) Object.keys(SKILLS).forEach(x => s.add(x))
  return s
}
export function expertSet(c: Character, except = '') {
  const s = new Set(Object.keys(c.picks).filter(k => k !== except && (k.startsWith('expert:') || k.endsWith(':expert') || k.endsWith(':both'))).flatMap(k => c.picks[k]))
  book(c)?.masters?.forEach(x => s.add(x))
  if (hasFeat(c, 'boon-of-terror')) s.add('intimidation')
  for (const k of Object.keys(c.picks)) if (k !== except && k.endsWith(':lore')) for (const x of c.picks[k]) if (skillSet(c, k).has(x)) s.add(x)      // Keen Mind and Observant double a skill you already had
  return s
}

// ---------------------------------------------------------------- spells
/** Spells a class or subclass always has ready, by the level they arrive. */
const ALWAYS: Record<string, [number, string][]> = {
  druid: [[1, 'Speak with Animals']], paladin: [[2, 'Divine Smite'], [5, 'Find Steed']], ranger: [[1, "Hunter's Mark"]], bard: [[20, 'Power Word Heal'], [20, 'Power Word Kill']], warlock: [[9, 'Contact Other Plane']],
}
const LANDS: Record<string, string> = { arid: 'Arid', polar: 'Polar', temperate: 'Temperate', tropical: 'Tropical' }
const byName = new Map(D.spells.map(s => [slug(s.name), s.id]))
function tableSpells(text: string, level: number): string[] {
  return [...text.matchAll(/^\|(\d+)\|(.+)\|$/gm)].filter(m => +m[1] <= level).flatMap(m => m[2].split(', ').map(n => byName.get(slug(n))!)).filter(Boolean)
}
export type Ready = { id: string; from: string; ab?: Ab; free?: number | 'will'; back?: 'short' }
/** Spells that don't count against the limit, and where each one comes from. */
export function alwaysReady(c: Character): Ready[] {
  const out: Ready[] = [], cl = D.classes[c.classId], cast = castOf(c), sub = subclassId(c), mine = book(c)
  if (!cl) return out
  for (const [l, n] of ALWAYS[c.classId] ?? []) if (c.level >= l) out.push({ id: byName.get(slug(n))!, from: cl.name, ab: cast })
  if (sub === cl.subclass.id && !mine) for (const f of cl.subclass.features) {
    let text = f.text
    if (!/^Table:/m.test(text)) continue
    if (sub === 'circle-of-the-land') { const land = LANDS[got(c, 'land')[0]]; text = land ? text.split(`Table: ${land} Land`)[1]?.split('Table:')[0] ?? '' : '' }
    for (const id of tableSpells(text, c.level)) out.push({ id, from: cl.subclass.name, ab: cast })
  }
  if (sub === 'college-of-glamour') for (const [l, id] of GLAMOUR_SPELLS) if (c.level >= l) out.push({ id, from: 'College of Glamour', ab: cast })
  if (mine) { const x = at(c), ab = cast ?? mine.spellAb ?? (['monk', 'barbarian'].includes(c.classId) ? 'wis' : 'int'); for (const [l, ids] of Object.entries(mine.spells ?? {})) if (c.level >= +l) for (const id of ids.split(' ')) out.push({ id, from: mine.name, ab, free: mine.free?.[id]?.(x) || undefined })
    for (const id of mine.grants?.(k => got(c, k), c.level) ?? []) out.push({ id, from: mine.name, ab })
    for (const q of mine.learns ?? []) if (c.level >= q.lv) for (const id of got(c, q.key)) out.push({ id, from: mine.name, ab }) }
  if (c.classId === 'artificer') out.push({ id: 'mending', from: 'Tinker’s Magic', ab: cast })
  for (const id of got(c, 'dm:allow')) if (SPELL.has(id)) out.push({ id, from: 'your DM', ab: cast })
  for (const id of got(c, 'discoveries')) out.push({ id, from: 'Magical Discoveries', ab: cast })
  const spAb = got(c, 'lineage:ab')[0] as Ab
  for (const t of traitList(c)) {
    const id = t.id.startsWith('lineage-spell-') ? t.id.slice(14) : ({ 'high-elf-cantrip-versatility': 'prestidigitation', 'gnomish-lineage-forest-gnome': 'speak-with-animals', 'gnomish-lineage-rock-gnome': 'prestidigitation', 'otherworldly-presence': 'thaumaturgy', 'light-bearer': 'light' } as Record<string, string>)[t.id]
    if (id && SPELL.has(id)) out.push({ id, from: SPECIES.get(c.species)?.name ?? (c.own.species || 'Species'), ab: t.id === 'light-bearer' ? 'cha' : spAb ?? cast ?? 'cha', free: SPELL.get(id)!.lv ? (t.id === 'gnomish-lineage-forest-gnome' ? prof(c.level) : 1) : undefined })
  }
  for (const f of featList(c).filter(f => f.id === 'magic-initiate')) {
    const ab = got(c, f.key + ':ab')[0] as Ab
    for (const id of [...got(c, f.key + ':cantrips'), ...got(c, f.key + ':spell')]) out.push({ id, from: 'Magic Initiate', ab, free: SPELL.get(id)!.lv ? 1 : undefined })
  }
  for (const f of featList(c)) {
    const ab = got(c, f.key + ':ab')[0] as Ab ?? cast ?? 'int', from = FEAT.get(f.id)?.name ?? '', free = (id: string) => out.push({ id, from, ab, free: 1 })
    if (f.id === 'fey-touched' || f.id === 'shadow-touched') { free(f.id === 'fey-touched' ? 'misty-step' : 'invisibility'); got(c, f.key + ':spell').forEach(free) }
    if (f.id === 'telepathic') free('detect-thoughts')
    if (f.id === 'ritual-caster') for (const k of Object.keys(c.picks)) if (k.startsWith(f.key + ':rites')) for (const id of got(c, k)) out.push({ id, from, ab })
  }
  for (const f of featList(c)) {
    const kit = kitOf(c, f), from = FEAT.get(f.id)?.name ?? ''
    if (!kit) continue
    const ab = kit.power ?? got(c, f.key + ':cast')[0] as Ab ?? got(c, f.key + ':ab')[0] as Ab ?? cast ?? 'int'
    for (const id of kit.cantrips ?? []) out.push({ id, from, ab })
    for (const [id, l, free] of kit.ready ?? []) if (c.level >= l) out.push({ id, from, ab, free: !free ? undefined : id === 'cure-wounds' && hasFeat(c, 'greater-mark-of-healing') ? prof(c.level) : 1, back: kit.back === 'short' ? 'short' : undefined })
    for (const id of kit.will ?? []) out.push({ id, from, ab, free: 'will' })
    for (const q of kit.picks ?? []) for (const id of got(c, `${f.key}:${q.key}`)) out.push({ id, from, ab, free: q.free ? 1 : undefined, back: q.back === 'short' ? 'short' : undefined })
    if (kit.mark && hasFeat(c, 'potent-dragonmark')) for (const id of kit.mark.split(' ')) if (SPELL.get(id)!.lv <= markSlot(c.level)) out.push({ id, from, ab })
  }
  for (const id of got(c, 'sp:cantrips')) out.push({ id, from: SPECIES.get(c.species)?.name ?? 'Species', ab: spAb ?? cast ?? 'cha' })
  for (const f of featList(c)) if (f.id === 'telekinetic') out.push({ id: 'mage-hand', from: 'Telekinetic', ab: got(c, f.key + ':ab')[0] as Ab ?? cast ?? 'int' })
  for (const k of Object.keys(c.picks).filter(k => /^style:\d+:cantrips$/.test(k))) for (const id of got(c, k)) out.push({ id, from: 'Fighting style', ab: cast })
  for (const id of [...got(c, 'inv:tome0'), ...got(c, 'inv:tome1')]) out.push({ id, from: 'Pact of the Tome', ab: cast })
  if (invocations(c).includes('pact-of-the-chain')) out.push({ id: 'find-familiar', from: 'Pact of the Chain', ab: cast, free: 'will' })
  for (const [i, s] of Object.entries({ 'armor-of-shadows': 'mage-armor', 'ascendant-step': 'levitate', 'fiendish-vigor': 'false-life', 'mask-of-many-faces': 'disguise-self', 'master-of-myriad-forms': 'alter-self', 'misty-visions': 'silent-image', 'otherworldly-leap': 'jump', 'visions-of-distant-realms': 'arcane-eye', 'whispers-of-the-grave': 'speak-with-dead' })) if (invocations(c).includes(i)) out.push({ id: s, from: INVOCATION.get(i)!.name, ab: cast, free: 'will' })
  for (const l of [11, 13, 15, 17]) for (const id of got(c, `arcanum:${l}`)) out.push({ id, from: 'Mystic Arcanum', ab: cast, free: 1 })
  for (const id of [...got(c, 'mastered:1'), ...got(c, 'mastered:2')]) out.push({ id, from: 'Spell Mastery', ab: cast, free: 'will' })
  for (const id of got(c, 'signature')) out.push({ id, from: 'Signature Spells', ab: cast, free: 1 })
  return out
}
const invocations = (c: Character) => Object.keys(c.picks).filter(k => /^inv:\d+$|:inv$/.test(k)).flatMap(k => c.picks[k])
export const spellbook = (c: Character) => new Set(Object.keys(c.picks).filter(k => /^(book|savant):/.test(k)).flatMap(k => c.picks[k]))
/** What the character already has, as far as one spell question is concerned. */
export function knownSpells(c: Character, except = ''): Set<string> {
  if (/^(book|savant):/.test(except)) return spellbook({ ...c, picks: { ...c.picks, [except]: [] } })
  const rest = { ...c, picks: { ...c.picks, ...(except ? { [except]: [] } : {}) } }
  const s = new Set(Object.keys(rest.picks).filter(k => /^(cantrip|spell):/.test(k)).flatMap(k => rest.picks[k]))
  for (const r of alwaysReady(rest)) if (!(CLASS[c.classId]?.cast && /Spell Mastery|Signature/.test(r.from)) && !(r.from === 'Mystic Arcanum' && except.startsWith('inv'))) s.add(r.id)
  return s
}
/** Everything castable, with the class's own choices first. House rule: nobody prepares spells, so a wizard's whole book is ready. */
export function readySpells(c: Character): Ready[] {
  const own: Ready[] = Object.keys(c.picks).filter(k => (c.classId === 'wizard' ? /^(cantrip|book|savant):/ : /^(cantrip|spell):/).test(k)).flatMap(k => c.picks[k]).map(id => ({ id, from: D.classes[c.classId].name, ab: castOf(c) }))
  const all = [...own, ...alwaysReady(c)], out = new Map<string, Ready>()
  for (const r of all) { const o = out.get(r.id); if (!o) out.set(r.id, { ...r }); else if (r.free && !o.free) o.free = r.free; else if (typeof r.free === 'number' && typeof o.free === 'number') o.free += r.free }
  return [...out.values()].sort((a, b) => SPELL.get(a.id)!.lv - SPELL.get(b.id)!.lv || SPELL.get(a.id)!.name.localeCompare(SPELL.get(b.id)!.name))
}

// ---------------------------------------------------------------- gear
export const packs = (c: Character): [Pack | undefined, Pack | undefined] => [CLASS[c.classId]?.packs[c.gear.classPack], c.gear.bgPack ? undefined : BG_PACKS[c.background]]
const isShield = (id = '') => ARMOR.get(id)?.kind === 'shield'
const isSuit = (id = '') => ARMOR.has(id) && !isShield(id)
const hands = (id = '') => isShield(id) ? 1 : WEAPON.has(id) ? (WEAPON.get(id)!.props.includes('two-handed') ? 2 : 1) : 0
/** What the character is wearing and holding. Until the player swaps something, we dress them sensibly. */
export function equipped(c: Character): Worn[] {
  if (c.gear.equipped) return c.gear.equipped
  const own = gearIds(c)
  const dex = mod(abilities(c).dex.value), worth = (a: Armor) => a.base + (a.kind === 'heavy' ? 0 : a.kind === 'medium' ? Math.min(dex, 2) : dex)
  const suits = own.filter(isSuit).map(i => ARMOR.get(i)!).filter(a => canUseArmor(c, a.kind)).sort((a, b) => worth(b) - worth(a))
  const bare = Math.max(...bareWays(c).map(w => sum(w.why).value)), out = suits[0] && worth(suits[0]) >= bare ? [suits[0].id] : []
  const arms = own.filter(i => WEAPON.has(i)), first = arms.find(i => canUseWeapon(c, WEAPON.get(i)!)) ?? arms[0], light = (i: string) => WEAPON.get(i)!.props.includes('light') && !WEAPON.get(i)!.ranged
  if (first) out.push(first)
  if (c.classId !== 'monk' && canUseArmor(c, 'shield') && own.includes('shield') && (!first || hands(first) === 1)) out.push('shield')
  else if (first && light(first)) { const other = arms.find(i => i !== first && light(i)); if (other) out.push(other) }
  return out.map(id => ({ id }))
}
/** Put something on or take it off. Anything that no longer fits in two hands is put away, longest-held first. */
export function swapGear(c: Character, id: string): Character {
  let on = equipped(c)
  if (on.some(w => w.id === id)) on = on.filter(w => w.id !== id)
  else {
    if (isSuit(id)) on = on.filter(w => !isSuit(w.id))
    on = [...on, { id }]
    while (on.reduce((n, w) => n + hands(w.id), 0) > 2) { const drop = on.find(w => hands(w.id) && w.id !== id)!; on = on.filter(w => w !== drop) }
  }
  return { ...c, gear: { ...c.gear, equipped: on } }
}
/** Take off anything the character no longer owns, such as after choosing a different starting kit. */
export function tidyGear(c: Character): Character {
  const own = gearIds(c), on = c.gear.equipped
  return !on || on.every(w => own.includes(w.id!)) ? c : { ...c, gear: { ...c.gear, equipped: on.filter(w => own.includes(w.id!)) } }
}
export const freeHands = (c: Character) => Math.max(0, 2 - equipped(c).reduce((n, w) => n + hands(w.id), 0))
/** A kit as people read it: "8 javelins" rather than "Javelin, 8 javelins". */
export const packItems = (p: Pack) => [...p.ids.filter(i => !p.also.includes(`${i}s`)).map(i => ARMOR.get(i)?.name ?? WEAPON.get(i)!.name), ...p.also.split(', ').filter(Boolean)]
export const gearIds = (c: Character) => [...new Set([...packs(c).flatMap(p => p?.ids ?? []), ...c.gear.extra])]
/** What the armor and weapon feats train you in. */
export const TRAINS: Record<string, string[]> = { 'lightly-armored': ['light', 'shield'], 'moderately-armored': ['medium'], 'heavily-armored': ['heavy'], 'martial-weapon-training': ['martial'] }
export function canUseArmor(c: Character, kind: string, except = '') {
  const o = got(c, 'order')[0]
  if (kind !== 'shield' && traitList(c).some(t => NATURAL_AC[t.id]?.noArmor)) return false
  return featList(c, except).some(f => TRAINS[f.id]?.includes(kind)) || CLASS[c.classId].armor.includes(kind) || (o === 'protector' && kind === 'heavy') || (o === 'warden' && kind === 'medium') || !!book(c)?.trains?.includes(kind as Train)
}
const teaches = (c: Character, w: Weapon) => !!book(c)?.trains?.some(t => t === 'martial' || (t === 'martial-ranged' && w.ranged) || (t === 'blade' && !w.ranged && !w.props.includes('two-handed') && !w.props.includes('heavy')))
export function canUseWeapon(c: Character, w: Weapon) {
  if (!w.martial || ['protector', 'warden'].includes(got(c, 'order')[0]) || hasFeat(c, 'martial-weapon-training') || teaches(c, w)) return true
  const m = CLASS[c.classId].martial
  return m === 'all' || (m === 'light' && w.props.includes('light')) || (m === 'finesse' && (w.props.includes('finesse') || w.props.includes('light')))
}
type Way = { why: Why[]; wearing?: Armor; noShield?: boolean }
/** The ways to work out Armor Class with no armor on. */
function bareWays(c: Character): Way[] {
  const ab = abilities(c), dex = { label: 'Dexterity', n: mod(ab.dex.value) }, ways: Way[] = [{ why: [{ label: 'No armor', n: 10 }, dex] }]
  if (c.classId === 'barbarian') ways.push({ why: [{ label: 'Unarmored Defense', n: 10 }, dex, { label: 'Constitution', n: mod(ab.con.value) }] })
  if (c.classId === 'monk') ways.push({ noShield: true, why: [{ label: 'Unarmored Defense', n: 10 }, dex, { label: 'Wisdom', n: mod(ab.wis.value) }] })
  const own = book(c)?.bare
  if (own) ways.push({ noShield: !own.shield, why: [{ label: own.label, n: 10 }, dex, { label: abName(own.ab), n: mod(ab[own.ab].value) }] })
  if (subclassId(c) === 'draconic-sorcery') ways.push({ why: [{ label: 'Draconic Resilience', n: 10 }, dex, { label: 'Charisma', n: mod(ab.cha.value) }] })
  ways.push(...hideWays(c))
  if (hasFeat(c, 'dragon-hide')) ways.push({ why: [{ label: 'Dragon Hide', n: 13 }, dex] })
  return ways
}
const hideWays = (c: Character): Way[] => traitList(c).flatMap(t => { const h = NATURAL_AC[t.id]; return h ? [{ why: [{ label: h.label, n: h.n }, ...(h.ab ? [{ label: abName(h.ab), n: mod(abilities(c)[h.ab].value) }] : [])] }] : [] })
export function armorClass(c: Character): Scored & { wearing?: Armor; shield: boolean } {
  const dex = mod(abilities(c).dex.value), on = equipped(c), guard = on.find(w => isShield(w.id)), held = !!guard, shield = held && canUseArmor(c, 'shield'), suit = on.find(w => isSuit(w.id)), a = ARMOR.get(suit?.id ?? '')
  let ways = bareWays(c).filter(w => !(w.noShield && held))
  if (a) {
    const why = [{ label: a.name, n: a.base }]
    if (suit!.bonus) why.push({ label: suit!.name ?? 'Magic armor', n: suit!.bonus })
    if (a.kind === 'light') why.push({ label: 'Dexterity', n: dex })
    const most = hasFeat(c, 'medium-armor-master') ? 3 : 2
    if (a.kind === 'medium') why.push({ label: dex > most ? `Dexterity (${most} at most in medium armor)` : 'Dexterity', n: Math.min(dex, most) })
    if (hasFeat(c, 'defense')) why.push({ label: 'Defense', n: 1 })
    const plate = book(c)?.plate; if (plate && a.kind === 'heavy' && c.level >= plate.lv) why.push(plate)
    ways = [{ why, wearing: a }, ...hideWays(c).map(w => ({ ...w, wearing: a }))]
  }
  const more: Why[] = shield ? [{ label: 'Shield', n: 2 }] : []
  if (shield && guard!.bonus) more.push({ label: guard!.name ?? 'Magic shield', n: guard!.bonus })
  if (traitList(c).some(t => t.id === 'integrated-protection')) more.push({ label: 'Integrated Protection', n: 1 })
  if (a?.kind !== 'heavy' && traitList(c).some(t => t.id === 'carapace')) more.push({ label: 'Carapace', n: 1 })
  for (const w of on) if (w.ac) more.push({ label: w.name ?? 'Magic item', n: w.ac })
  const best = ways.map(w => ({ ...sum([...w.why, ...more]), wearing: w.wearing, shield: held })).reduce((x, y) => y.value > x.value ? y : x)
  const mage = 13 + dex + more.reduce((n, w) => n + w.n, 0), notes: string[] = []
  if (a && !canUseArmor(c, a.kind)) notes.push(`You are not trained in ${a.name.toLowerCase()}. You can't cast spells in it, and anything using Strength or Dexterity has Disadvantage.`)
  if (held && !shield) notes.push('You are not trained with shields, so yours adds nothing.')
  if (!a && mage > best.value && readySpells(c).some(s => s.id === 'mage-armor')) notes.push(`Cast Mage Armor and this becomes ${mage} for 8 hours.`)
  best.note = notes.join(' ') || undefined
  return best
}

// ---------------------------------------------------------------- numbers
export function hitPoints(c: Character): Scored {
  const cl = D.classes[c.classId], con = mod(abilities(c).con.value)
  let rolled = 0, flat = 0
  for (let l = 2; l <= c.level; l++) { const h = c.hp[l] ?? cl.die; rolled += h; flat += Math.max(1, h + con) - h - con }    // never less than 1 a level
  const why = [{ label: `Level 1 (${cl.name})`, n: cl.die }]
  if (c.level > 1) why.push({ label: c.level > 2 ? `Levels 2 to ${c.level}` : 'Level 2', n: rolled })
  why.push({ label: `Constitution, ${sign(con)} each level`, n: con * c.level + flat })
  if (traitList(c).some(t => t.id === 'dwarven-toughness')) why.push({ label: 'Dwarven Toughness', n: c.level })
  if (subclassId(c) === 'draconic-sorcery') why.push({ label: 'Draconic Resilience', n: c.level })
  if (hasFeat(c, 'tough')) why.push({ label: 'Tough', n: 2 * c.level })
  if (hasFeat(c, 'boon-of-fortitude')) why.push({ label: 'Boon of Fortitude', n: 40 })
  if (c.hp[0]) why.push({ label: 'Your own adjustment', n: c.hp[0] })
  return sum(why)
}
export function speed(c: Character): Scored {
  const sp = SPECIES.get(c.species), ac = armorClass(c), why = [{ label: sp?.name ?? (c.own.species || 'Species'), n: sp?.speed ?? c.own.speed }]
  if (got(c, 'lineage')[0] === 'elven-lineage-wood-elf' || c.own.traits.includes('wood-elf-speed-increase') && c.species === 'custom' && c.own.speed < 35) why.push({ label: 'Wood elf', n: 5 })
  if (traitList(c).some(t => t.id === 'air-genasi-speed')) why.push({ label: 'Swift as Wind', n: 5 })
  const heavy = ac.wearing?.kind === 'heavy'
  if (c.classId === 'barbarian' && c.level >= 5 && !heavy) why.push({ label: 'Fast Movement', n: 10 })
  if (c.classId === 'ranger' && c.level >= 6 && !heavy) why.push({ label: 'Roving', n: 10 })
  if (c.classId === 'monk' && c.level >= 2 && !ac.wearing && !ac.shield) why.push({ label: 'Unarmored Movement', n: row(c).res.unarmored_movement_bonus })
  if (subclassId(c) === 'oath-of-glory' && c.level >= 7) why.push({ label: 'Aura of Alacrity', n: 10 })
  const pace = book(c)?.pace; if (pace && c.level >= pace.lv) why.push(pace)
  if (hasFeat(c, 'speedy')) why.push({ label: 'Speedy', n: 10 })
  if (hasFeat(c, 'squat-nimbleness')) why.push({ label: 'Squat Nimbleness', n: 5 })
  if (hasFeat(c, 'mark-of-passage')) why.push({ label: 'Mark of Passage', n: 5 })
  if (hasFeat(c, 'boon-of-speed')) why.push({ label: 'Boon of Speed', n: 30 })
  if (ac.wearing && ac.wearing.str > abilities(c).str.value) why.push({ label: `${ac.wearing.name} needs Strength ${ac.wearing.str}`, n: -10 })
  return sum(why)
}
export function initiative(c: Character): Scored {
  const why = [{ label: 'Dexterity', n: mod(abilities(c).dex.value) }]
  if (hasFeat(c, 'alert')) why.push({ label: 'Alert', n: prof(c.level) })
  if (traitList(c).some(t => t.id === 'hare-trigger')) why.push({ label: 'Hare-Trigger', n: prof(c.level) })
  if (subclassId(c) === 'gloom-stalker') why.push({ label: 'Dread Ambusher', n: mod(abilities(c).wis.value) })
  const own = book(c)?.init; if (own && c.level >= (own.lv ?? 3)) why.push({ label: own.label, n: own.prof ? prof(c.level) : mod(abilities(c)[own.ab!].value) })
  const adv = (c.classId === 'barbarian' && c.level >= 7 && 'Feral Instinct') || (subclassId(c) === 'champion' && 'Remarkable Athlete') || (subclassId(c) === 'assassin' && 'Assassinate') || (subclassId(c) === 'scout' && c.level >= 13 && 'Ambush Master')
  return sum(why, adv ? `Roll with Advantage, from ${adv}.` : undefined)
}
export function save(c: Character, a: Ab, except = ''): Scored & { trained: boolean } {
  const ab = abilities(c), why = [{ label: abName(a), n: mod(ab[a].value) }], own = book(c)?.save
  const trained = D.classes[c.classId].saves.includes(a) || (c.classId === 'rogue' && c.level >= 15 && (a === 'wis' || a === 'cha')) || (c.classId === 'monk' && c.level >= 14) || (!!own && c.level >= own.lv && except !== 'sub:save' && (a === own.ab || got(c, 'sub:save')[0] === a)) || featList(c, except).some(f => f.id === 'resilient' && got(c, f.key + ':ab')[0] === a)
  if (trained) why.push({ label: 'Proficiency', n: prof(c.level) })
  if (c.classId === 'paladin' && c.level >= 6) why.push({ label: 'Aura of Protection', n: Math.max(1, mod(ab.cha.value)) })
  for (const w of equipped(c)) if (w.saves) why.push({ label: w.name ?? 'Magic item', n: w.saves })
  const t = new Set(traitList(c).map(t => t.id)), notes: string[] = []
  if (c.classId === 'barbarian' && c.level >= 2 && a === 'dex') notes.push('Advantage, from Danger Sense.')
  if (t.has('gnomish-cunning') && ['int', 'wis', 'cha'].includes(a)) notes.push('Advantage, from Gnomish Cunning.')
  for (const id of t) { const h = SAVE_HELP[id]; if (h && (!h.ab || h.ab.includes(a))) notes.push(h.note) }
  if (a === 'con' && hasFeat(c, 'war-caster')) notes.push('Advantage to keep Concentration, from War Caster.')
  return { ...sum(why, notes.join(' ') || undefined), trained }
}
export function skill(c: Character, id: string): Scored & { trained: boolean; expert: boolean } {
  const [, a] = SKILLS[id], ab = abilities(c), why = [{ label: abName(a), n: mod(ab[a].value) }], p = prof(c.level)
  const trained = skillSet(c).has(id), expert = trained && expertSet(c).has(id), o = got(c, 'order')[0]
  if (trained) why.push({ label: 'Proficiency', n: p })
  if (expert) why.push({ label: 'Expertise', n: p })
  if (!trained && c.classId === 'bard' && c.level >= 2) why.push({ label: 'Jack of All Trades', n: Math.floor(p / 2) })
  if (o === 'thaumaturge' && ['arcana', 'religion'].includes(id)) why.push({ label: 'Thaumaturge', n: Math.max(1, mod(ab.wis.value)) })
  if (o === 'magician' && ['arcana', 'nature'].includes(id)) why.push({ label: 'Magician', n: Math.max(1, mod(ab.wis.value)) })
  if (a === 'cha' && subclassId(c) === 'fey-wanderer') why.push({ label: 'Otherworldly Glamour', n: Math.max(1, mod(ab.wis.value)) })
  if (id === 'persuasion' && subclassId(c) === 'samurai' && c.level >= 7) why.push({ label: 'Elegant Courtier', n: mod(ab.wis.value) })
  const notes: string[] = [], ac = armorClass(c)
  if (subclassId(c) === 'college-of-eloquence' && ['persuasion', 'deception'].includes(id)) notes.push('Treat a roll of 9 or lower as a 10.')
  if (id === 'athletics' && subclassId(c) === 'champion') notes.push('Advantage, from Remarkable Athlete.')
  if (id === 'stealth' && ac.wearing && ['chain-mail', 'half-plate-armor', 'padded-armor', 'plate-armor', 'ring-mail', 'scale-mail', 'splint-armor'].includes(ac.wearing.id)) notes.push(`Disadvantage while wearing ${ac.wearing.name.toLowerCase()}.`)
  if (trained && c.classId === 'rogue' && c.level >= 7) notes.push('Treat a roll of 9 or lower as a 10.')
  return { ...sum(why, notes.join(' ') || undefined), trained, expert }
}
export function casting(c: Character, ab = castOf(c)): { ab: Ab; mod: number; dc: Scored; hit: Scored } | undefined {
  if (!ab) return undefined
  const m = { label: abName(ab), n: mod(abilities(c)[ab].value) }, p = { label: 'Proficiency', n: prof(c.level) }
  return { ab, mod: m.n, dc: sum([{ label: 'Everyone starts at', n: 8 }, m, p]), hit: sum([m, p]) }
}
/** How Elemental Adept changes a spell. `low` is the least each damage die can count for, when every die deals that element. */
export function adept(c: Character, s: Spell): { line: string; low?: number } | undefined {
  const types = s.dtype.map(t => t.toLowerCase()), mine = featList(c).filter(f => f.id === 'elemental-adept').flatMap(f => got(c, f.key + ':type')).filter(t => types.includes(t))
  if (!mine.length) return undefined
  return { line: `Elemental Adept: ${mine.join(' or ')} damage from this spell ignores resistance, and each 1 on those dice counts as a 2.`, low: types.length === 1 ? 2 : undefined }
}
/** A spell as this character casts it. Telekinetic makes Mage Hand reach farther and need nothing. */
export function spellFor(c: Character, id: string): Spell {
  let s = SPELL.get(id)!; const far = +(s.range.match(/^(\d+) feet$/)?.[1] ?? 0)
  if (s.atk && far >= 10 && hasFeat(c, 'spell-sniper')) s = { ...s, range: `${far + 60} feet` }
  if (s.school === 'illusion' && far >= 10 && subclassId(c) === 'illusionist') s = { ...s, range: `${far + 60} feet` }
  if (id !== 'mage-hand' || !hasFeat(c, 'telekinetic')) return s
  return { ...s, range: '60 feet', comp: '', text: s.text.replace('more than 30 feet away', 'more than 60 feet away') + ' With Telekinetic, you can also make the hand Invisible.' }
}
/** A spell's dice, with the caster's modifier when the spell adds it to that same roll. */
export function spellDice(s: Spell, k: { mod: number } | undefined) {
  return s.dice && k?.mod && s.text.includes(`${s.dice} plus your spellcasting ability modifier`) ? `${s.dice} ${k.mod < 0 ? '−' : '+'} ${Math.abs(k.mod)}` : s.dice
}
export const slots = (c: Character) => (borrows(subclassId(c)) ? borrowed(c.level) : row(c)).slots.map((n, i) => ({ lv: i + 1, n })).filter(s => s.n)

export type Attack = { id: string; key: string; name: string; hit?: Scored; dc?: string; dmg: string; range: string; mastery?: string; note?: string; low?: number; turn?: { label: string; n: number }; grip?: Grip }   // `turn` is flat damage that only counts when you take the Attack action
/** A versatile weapon with the other hand free: the damage each way, and how many hands are on it now. `line` says the other way in words, for screens without the choice. */
export type Grip = { now: 1 | 2; one: string; two: string; line: string; thrown: boolean }
/** The two-handed dice of a versatile weapon. One whose own dice were changed goes up a die size, as every versatile weapon does. */
function bigger(w: Weapon, own?: string) {
  if (!w.two || !own || own === w.dice) return w.two
  const m = own.match(/^(\d+)d(\d+)$/)
  return m && +m[2] <= 10 ? `${m[1]}d${+m[2] + 2}` : ''
}
export function attacks(c: Character): Attack[] {
  const ab = abilities(c), p = prof(c.level), out: Attack[] = [], M = (a: Ab) => mod(ab[a].value), inv = invocations(c)
  const mastered = masteredIds(c), die = c.classId === 'monk' ? row(c).res.martial_arts_die : 0
  const plus = (n: number) => n ? ` ${n < 0 ? '−' : '+'} ${Math.abs(n)}` : ''
  const lone = freeHands(c) > 0, armed = equipped(c).filter(x => WEAPON.has(x.id ?? ''))
  armed.forEach((held, i) => {
    const usual = WEAPON.get(held.id!)!, w = held.dice ? { ...usual, dice: held.dice, two: bigger(usual, held.dice) } : usual, magic = held.bonus ?? 0
    const monk = die > 0 && !w.ranged && (!w.martial || w.props.includes('light')), blade = inv.includes('pact-of-the-blade') && !w.ranged
    const can: Ab[] = w.ranged ? ['dex'] : ['str']
    if (w.props.includes('finesse')) can.push(w.ranged ? 'str' : 'dex')
    if (monk) can.push('dex'); if (blade) can.push(c.classId === 'warlock' ? 'cha' : castOf(c) ?? 'cha'); if (magic > 0 && subclassId(c) === 'battle-smith') can.push('int')
    const a = can.reduce((x, y) => M(y) > M(x) ? y : x), why = [{ label: abName(a), n: M(a) }]
    if (canUseWeapon(c, w) || blade) why.push({ label: 'Proficiency', n: p })
    if (w.ranged && hasFeat(c, 'archery')) why.push({ label: 'Archery', n: 2 })
    if (magic) why.push({ label: held.name ?? 'Magic weapon', n: magic })
    const duel = !w.ranged && !w.props.includes('two-handed') && armed.length === 1 && hasFeat(c, 'dueling') ? 2 : 0
    // Dueling only helps in one hand, so its holder starts there. Everyone else with a free hand starts in two.
    const both = !!w.two && lone && (held.grip ? held.grip === 2 : !duel), sized = (d: string) => monk && die > +(d.split('d')[1] ?? 0) ? `1d${die}` : d, dice = sized(both ? w.two : w.dice), bonus = both ? 0 : duel
    const one = `${sized(w.dice)}${plus(M(a) + magic + duel)}`, two = w.two && `${sized(w.two)}${plus(M(a) + magic)}`, kind = w.type.toLowerCase(), notes = []
    const grip: Grip | undefined = two && lone && one !== two ? { now: both ? 2 : 1, one: `${one} ${kind}`, two: `${two} ${kind}`, line: both ? `${one} in one hand` : `${two} in two hands`, thrown: w.props.includes('thrown') } : undefined
    if (two && !lone && one !== two) notes.push(`${two} in two hands, once your other hand is empty`)
    if (bonus) notes.push('2 of the damage is from Dueling')
    if (w.props.includes('thrown') && hasFeat(c, 'thrown-weapon-fighting')) notes.push('2 more damage when you throw it')
    if (hasFeat(c, 'piercer') && w.type === 'Piercing') notes.push('Piercer: once a turn, reroll one damage die')
    if (hasFeat(c, 'slasher') && w.type === 'Slashing') notes.push('Slasher: once a turn, cut its Speed by 10 feet')
    if (hasFeat(c, 'crusher') && w.type === 'Bludgeoning') notes.push('Crusher: once a turn, push it 5 feet')
    if (hasFeat(c, 'charger') && !w.ranged) notes.push('Charger: 1d8 more or a 10-foot push after a 10-foot run')
    if (w.props.includes('light')) notes.push(hasFeat(c, 'dual-wielder') ? 'Light: attack with a different one-handed melee weapon as a bonus action' : 'Light: attack with a second light weapon as a bonus action')
    if (w.props.includes('two-handed')) notes.push('Needs both hands')
    const heavy = w.props.includes('heavy') && hasFeat(c, 'great-weapon-master')
    if (heavy) notes.push(`${p} more damage when you attack on your turn, from Great Weapon Master`)
    if (subclassId(c) === 'bladesinger' && canUseWeapon(c, w) && M('int') > M(a)) notes.push(`During Bladesong: ${sign(M('int') + p + magic)} to hit, ${sized(w.dice)}${plus(M('int') + magic + duel)}`)
    if (!canUseWeapon(c, w) && !blade) notes.push('You are not trained with this')
    out.push({ id: w.id, key: `${w.id}-${i}`, name: held.name ?? w.name, hit: sum(why), dmg: `${dice}${plus(M(a) + magic + bonus)} ${kind}`, range: w.range === '5' ? (w.props.includes('reach') ? '10 ft' : '5 ft') : `${w.range} ft`, mastery: mastered.has(w.id) ? w.mastery : undefined, turn: heavy ? { label: 'Great Weapon Master', n: p } : undefined, note: notes.join('. ') || undefined, grip })
  })
  if (subclassId(c) === 'soulknife') { const a: Ab = M('str') > M('dex') ? 'str' : 'dex'; out.push({ id: 'psychic-blade', key: 'psychic-blade', name: 'Psychic Blade', hit: sum([{ label: abName(a), n: M(a) }, { label: 'Proficiency', n: p }]), dmg: `1d6${plus(M(a))} psychic`, range: '60/120 ft', mastery: 'Vex', note: `Then a second blade as a bonus action, for 1d4${plus(M(a))}. Needs a free hand` }) }
  for (const x of book(c)?.arms?.(at(c), k => got(c, k)) ?? []) {
    const w = WEAPON.get(x.id)!, why = [{ label: abName(x.ab), n: M(x.ab) }, { label: 'Proficiency', n: p }]
    if (x.plus) why.push({ label: book(c)!.name, n: x.plus })
    out.push({ id: x.id, key: x.id, name: w.name, hit: sum(why), dmg: `${x.dice}${plus(M(x.ab) + (x.plus ?? 0))} ${w.type.toLowerCase()}`, range: w.range === '5' ? (w.props.includes('reach') ? '10 ft' : '5 ft') : `${w.range} ft`, mastery: x.mastery, note: x.note })
  }
  const brawl = hasFeat(c, 'unarmed-fighting') ? (freeHands(c) === 2 ? 8 : 6) : hasFeat(c, 'tavern-brawler') ? 4 : 0, ac = armorClass(c), dance = subclassId(c) === 'college-of-dance' && !ac.wearing && !ac.shield ? row(c).res.bardic_inspiration_die : 0, claw = [...traitList(c).map(t => NATURAL[t.id]), hasFeat(c, 'dragon-hide') && { name: 'Claws', die: 4, type: 'slashing' }].filter(x => !!x).sort((x, y) => y.die - x.die)[0], punch = Math.max(die, brawl, dance, claw?.die ?? 0), clawed = claw?.die === punch
  const fist: Ab = (die || dance) && M('dex') > M('str') ? 'dex' : 'str'
  out.push({ id: 'unarmed', key: 'unarmed', name: clawed ? claw.name : 'Unarmed strike', hit: sum([{ label: abName(fist), n: M(fist) }, { label: 'Proficiency', n: p }]), dmg: punch ? `1d${punch}${plus(M(fist))} ${clawed ? claw.type : 'bludgeoning'}` : `${Math.max(0, 1 + M(fist))} bludgeoning`, range: '5 ft', note: clawed ? 'An Unarmed Strike. Or grapple or shove instead of damage' : 'Or grapple or shove instead of damage' })
  const step = c.level >= 17 ? 4 : c.level >= 11 ? 3 : c.level >= 5 ? 2 : 1
  for (const r of readySpells(c)) {
    const s = SPELL.get(r.id)!
    if (s.lv || !s.dice || !(s.atk || s.save)) continue
    const k = casting(c, r.ab)!, beams = s.id === 'eldritch-blast' && step > 1
    let add = 0; const mine = r.from === D.classes[c.classId].name
    if (inv.includes('agonizing-blast') && got(c, 'inv:agonizing-blast')[0] === s.id) add += M('cha')
    if (mine && got(c, 'strikes')[0] === 'cantrip') add += M('wis')
    if (s.id === 'magic-stone') add += k.mod
    out.push({ id: s.id, key: s.id, name: s.name, hit: s.atk ? k.hit : undefined, dc: s.save ? `${abName(s.save)} save, DC ${k.dc.value}` : undefined, dmg: `${beams || !s.up ? s.dice : s.dice.replace(/^1/, String(step))}${plus(add)} ${(s.dtype[0] ?? '').toLowerCase()}`.trim(), range: s.id === 'magic-stone' ? '60 feet' : spellFor(c, s.id).range, note: [beams && `${step} beams, roll to hit for each`, adept(c, s)?.line.replace(/\.$/, '')].filter(Boolean).join('. ') || undefined, low: adept(c, s)?.low })
  }
  return out
}

export type Resource = { name: string; max: number; back: string; what: string }
export function resources(c: Character): Resource[] {
  const r = row(c).res, L = c.level, p = prof(L), ab = abilities(c), M = (a: Ab) => Math.max(1, mod(ab[a].value)), out: Resource[] = [], sub = subclassId(c), t = new Set(traitList(c).map(t => t.id))
  const add = (name: string, max: number, back: string, what: string) => { if (max > 0) out.push({ name, max, back, what }) }
  const LONG = 'Long rest', SHORT = 'Short or long rest', ONE = 'One back on a short rest, all on a long rest'
  switch (c.classId) {
    case 'artificer': add('Tinker’s Magic', M('int'), LONG, 'Action: make a simple tool or bit of gear.'); if (L >= 6) { add('Drain Magic Item', 1, LONG, 'Bonus action: turn an item you made into a spell slot.'); add('Transmute Magic Item', 1, LONG, 'Action: turn an item you made into another from your plans.') } if (L >= 7) add('Flash of Genius', M('int'), L >= 14 ? ONE : LONG, GIST['artificer_flash-of-genius']); if (L >= 11) add('Spell-Storing Item', 2 * M('int'), LONG, 'Action, for anyone holding it: cast the stored spell.'); break
    case 'barbarian': add('Rage', r.rage_count, ONE, GIST['barbarian_rage']); break
    case 'bard': add(`Bardic Inspiration (d${r.bardic_inspiration_die})`, M('cha'), L >= 5 ? SHORT : LONG, GIST['bard_bardic-inspiration']); break
    case 'cleric': add('Channel Divinity', r.channel_divinity_charges, ONE, GIST['cleric_channel-divinity']); if (L >= 10) add('Divine Intervention', 1, LONG, GIST['cleric_divine-intervention']); break
    case 'druid': add('Wild Shape', r.wild_shape_uses, ONE, GIST['druid_wild-shape']); break
    case 'fighter': add('Second Wind', r.second_wind_uses, ONE, `Bonus action: heal 1d10 + ${L}.`); if (L >= 2) add('Action Surge', L >= 17 ? 2 : 1, SHORT, GIST['fighter_action-surge']); if (L >= 9) add('Indomitable', L >= 17 ? 3 : L >= 13 ? 2 : 1, LONG, GIST['fighter_indomitable']); break
    case 'monk': add('Focus points', r.focus_points, SHORT, GIST['monk_monks-focus']); if (L >= 2) add('Uncanny Metabolism', 1, LONG, GIST['monk_uncanny-metabolism']); break
    case 'paladin': add('Lay On Hands (HP)', L * 5, LONG, GIST['paladin_lay-on-hands']); if (L >= 2) add('Free Divine Smite', 1, LONG, 'Cast Divine Smite without a spell slot.'); add('Channel Divinity', r.channel_divinity_charges, ONE, GIST['paladin_channel-divinity']); if (L >= 5) add('Free Find Steed', 1, LONG, GIST['paladin_faithful-steed']); break
    case 'ranger': add("Free Hunter's Mark", r.favored_enemies, LONG, GIST['ranger_favored-enemy']); if (L >= 10) add('Tireless', M('wis'), LONG, GIST['ranger_tireless']); if (L >= 14) add("Nature's Veil", M('wis'), LONG, GIST['ranger_natures-veil']); break
    case 'rogue': if (L >= 20) add('Stroke of Luck', 1, SHORT, GIST['rogue_stroke-of-luck']); break
    case 'sorcerer': add('Innate Sorcery', 2, LONG, GIST['sorcerer_innate-sorcery']); add('Sorcery points', r.sorcery_points, LONG, GIST['sorcerer_font-of-magic']); break
    case 'warlock': if (L >= 2) add('Magical Cunning', 1, LONG, GIST['warlock_magical-cunning']); break
    case 'wizard': add('Arcane Recovery', 1, LONG, GIST['wizard_arcane-recovery']); break
  }
  if (sub === 'battle-master') { const d = superiority(L); add(`Superiority dice (d${d.die})`, d.n, SHORT, 'Spend one on each maneuver.'); if (L >= 7) add('Know Your Enemy', 1, LONG, 'Or spend a superiority die to use it again.') }
  if (sub === 'college-of-glamour') { add('Beguiling Magic', 1, LONG, 'Or spend a Bardic Inspiration to use it again.'); if (L >= 6) add('Mantle of Majesty', 1, LONG, 'Or spend a level 3 or higher spell slot to use it again.'); if (L >= 14) add('Unbreakable Majesty', 1, SHORT, 'Attackers make a Charisma save or miss.') }
  const mine = book(c)
  if (mine) {
    const x = at(c), put = (u: Uses, name: string) => { if (L >= (u.from ?? 0)) add(typeof u.name === 'function' ? u.name(x) : u.name ?? name, typeof u.n === 'function' ? u.n(x) : u.n, u.back === 'long' ? LONG : u.back === 'short' ? SHORT : ONE, u.what ?? '') }
    for (const u of mine.pools ?? []) put(u, mine.name)
    for (const q of mine.many ?? []) if (q.each) for (const l of Object.keys(q.lvs)) if (+l <= L) for (const id of got(c, `${q.key}:${l}`)) { const o = q.opts.find(o => o[0] === id); if (o) put({ ...q.each, what: o[2] }, o[1]) }
    for (const f of mine.powers) if (f.uses && f.lv <= L) put({ ...f.uses, what: f.uses.what ?? f.line, back: f.name === 'Warding Flare' && L >= 6 ? 'short' : f.uses.back }, f.name)
  }
  if (sub === 'warrior-of-the-open-hand' && L >= 6) add('Wholeness of Body', M('wis'), LONG, GIST['warrior-of-the-open-hand_wholeness-of-body'])
  if (sub === 'fiend-patron') { if (L >= 6) add("Dark One's Own Luck", M('cha'), LONG, GIST['fiend-patron_dark-ones-own-luck']); if (L >= 14) add('Hurl Through Hell', 1, LONG, GIST['fiend-patron_hurl-through-hell']) }
  if (sub === 'circle-of-the-land' && L >= 6) add('Natural Recovery', 1, LONG, GIST['circle-of-the-land_natural-recovery'])
  if (sub === 'oath-of-devotion' && L >= 20) add('Holy Nimbus', 1, LONG, GIST['oath-of-devotion_holy-nimbus'])
  if ([...t].some(x => x.startsWith('draconic-breath'))) add('Breath Weapon', p, LONG, `Replaces one attack. Everyone in the area saves or takes ${L >= 17 ? 4 : L >= 11 ? 3 : L >= 5 ? 2 : 1}d10.`)
  if (t.has('draconic-flight') && L >= 5) add('Draconic Flight', 1, LONG, 'Bonus action: fly for 10 minutes.')
  for (const id of t) if (id.startsWith('giant-ancestry-')) add(TRAIT.get(id)!.name.replace(/^.*: /, ''), p, LONG, TRAIT.get(id)!.text)
  if (t.has('large-form') && L >= 5) add('Large Form', 1, LONG, 'Bonus action: become Large for 10 minutes.')
  if (t.has('healing-hands')) add('Healing Hands', 1, LONG, `Action: touch someone to heal them ${p}d4.`)
  if (t.has('celestial-revelation')) add('Celestial Revelation', 1, LONG, 'Bonus action: change for 1 minute, with wings, light or dread.')
  if (t.has('stonecunning')) add('Stonecunning', p, LONG, 'Bonus action: feel creatures through stone for 10 minutes.')
  if (t.has('adrenaline-rush')) add('Adrenaline Rush', p, SHORT, `Bonus action: Dash and gain ${p} temporary hit points.`)
  if (t.has('relentless-endurance')) add('Relentless Endurance', 1, LONG, 'Drop to 1 HP instead of 0.')
  const f = new Set(featList(c).map(f => f.id))
  if (f.has('lucky')) add('Luck points', p, LONG, 'Advantage for you, or Disadvantage for someone attacking you.')
  if (f.has('mage-slayer')) add('Guarded Mind', 1, SHORT, 'Turn a failed Intelligence, Wisdom or Charisma save into a success.')
  if (f.has('ritual-caster')) add('Quick Ritual', 1, LONG, 'Cast a ritual at its normal speed without a slot.')
  if (f.has('chef')) add('Chef’s treats', p, LONG, `Bonus action to eat: ${p} temporary hit points.`)
  if (f.has('boon-of-recovery')) { add('Last Stand', 1, LONG, 'Drop to 1 HP instead of 0 and regain half your maximum.'); add('Recovery dice (d10)', 10, LONG, 'Bonus action: spend any number and heal that much.') }
  for (const f of featList(c)) for (const [name, n, back, what] of FEAT_KIT[f.id]?.uses ?? []) add(name, n === 'prof' ? p : n, back === 'short' || (name === 'Aberrant Fortitude' && hasFeat(c, 'greater-aberrant-mark')) ? SHORT : LONG, what)
  if (f.has('potent-dragonmark')) add(`Dragonmark slot (level ${markSlot(L)})`, 1, SHORT, 'A spell slot that only casts the spells of your dragonmark.')
  if (t.has('shifting')) add('Shifting', p, LONG, `Bonus action: shift for 1 minute and gain ${2 * p} temporary hit points.`)
  if (t.has('fury-of-the-small')) add('Fury of the Small', p, LONG, `Deal ${p} more damage to someone bigger than you, once a turn.`)
  for (const id of t) { const u = TRAIT_USES[id]; if (u) add(u[0], u[1] === 'prof' ? p : u[1] === 'con' ? M('con') : u[1], u[2] === 'short' ? SHORT : LONG, u[3]) }
  if (t.has('vampiric-bite')) add('Vampiric Bite', p, LONG, 'After a bite: heal by the damage, or add it to your next check or attack.')
  if (t.has('lethargy-resilience')) add('Lethargy Resilience', 1, LONG, 'Turn a failed save against falling Unconscious into a success. It takes 1d4 long rests to come back.')
  const casts = new Map<string, { n: number; from: string[]; short: boolean }>()
  for (const r of alwaysReady(c)) if (typeof r.free === 'number') { const o = casts.get(r.id); const short = r.from === 'Signature Spells' || r.back === 'short'; if (!o) casts.set(r.id, { n: r.free, from: [r.from], short }); else { o.n += r.free; o.from.push(r.from); o.short &&= short } }
  for (const [id, x] of casts) add(`Free ${SPELL.get(id)!.name}`, x.n, x.short ? SHORT : LONG, `Cast it without a spell slot, from ${x.from.join(' and ')}.`)
  for (const [k, l] of Object.entries(c.notes)) if (noteLevel(k) <= L) for (const n of l) if (n.uses) add(n.name, n.uses, 'Check your book', n.text)
  return out
}

// ---------------------------------------------------------------- features
export type When = 'action' | 'bonus' | 'reaction' | 'always'
export type Held = { id: string; name: string; level: number; from: string; line: string; text: string; when: When; maneuver?: boolean; spends?: string; cost?: number }
/** Which part of a turn does this use? Read from the summary first, then the rules text. */
export function whenOf(line: string, text: string): When {
  if (/^Bonus action/i.test(line) || /\bbonus action\b/i.test(line)) return 'bonus'
  if (/^Reaction/i.test(line)) return 'reaction'
  if (/(as|take) a Bonus Action|you can (use|take) (a|your) Bonus Action/i.test(text.slice(0, 400))) return 'bonus'
  if (/take a Reaction|use your Reaction/i.test(text.slice(0, 500))) return 'reaction'
  if (/as a Magic action|take the Magic action|take a Magic action|as an action/i.test(text.slice(0, 500))) return 'action'
  return 'always'
}
/** Where the words alone would put a power in the wrong part of a turn. */
const WHEN_IS: Record<string, When> = { 'cleric_channel-divinity': 'action', 'paladin_channel-divinity': 'bonus', 'monk_monks-focus': 'bonus', 'circle-of-the-land_natures-ward': 'always', 'warrior-of-the-open-hand_fleet-step': 'always' }
const first = (t: string) => { const s = t.replace(/\*+|_/g, '').split('\n')[0].match(/^.*?[.!?](?=\s|$)/)?.[0] ?? t; return s.length > 150 ? s.slice(0, 147).replace(/\s\S*$/, '') + '…' : s }
export const noteLevel = (k: string) => +(k.match(/^(?:subfeat|asi|style):(\d+)/)?.[1] ?? (k.startsWith('subclass') ? 3 : 1))
const HIDE = /(ability-score-improvement|epic-boon|_spellcasting|memorize-spell)$/          // Memorize Spell only swaps prepared spells
export const maneuvers = (c: Character) => subclassId(c) === 'battle-master' ? Object.keys(c.picks).filter(k => /^maneuver:/.test(k) && +k.slice(9) <= c.level).sort((a, b) => +a.slice(9) - +b.slice(9)).flatMap(k => c.picks[k]).map(id => MANEUVER.get(id)!).filter(Boolean) : []
/** The number an enemy must reach when a maneuver asks for a save. */
export function maneuverSave(c: Character): Scored {
  const ab = abilities(c), a: Ab = mod(ab.dex.value) > mod(ab.str.value) ? 'dex' : 'str'
  return sum([{ label: 'Everyone starts at', n: 8 }, { label: abName(a), n: mod(ab[a].value) }, { label: 'Proficiency', n: prof(c.level) }])
}
/** What a target has to beat against the Telekinetic shove, once the ability is picked. */
const shoveDc = (c: Character, f: FeatHeld) => { const ab = f.id === 'telekinetic' && got(c, f.key + ':ab')[0] as Ab; return ab ? ` Strength save, DC ${casting(c, ab)!.dc.value}.` : '' }
const spendsOf = (id: string) => { const f = POWER.get(id)!, n = f.uses?.name; return f.spends ?? (typeof n === 'string' && f.name !== 'Arcane Ward' ? n : undefined) }
export function features(c: Character): Held[] {
  const out: Held[] = [], cl = D.classes[c.classId], sub = subclassId(c)
  const add = (id: string, name: string, level: number, from: string, text: string, line = gist(id) ?? first(text)) => out.push({ id, name, level, from, line, text, when: WHEN_IS[id] ?? (id.startsWith('sp_draconic-breath') ? 'action' : whenOf(line, text)), ...(id === 'college-of-glamour_mantle-of-inspiration' ? { spends: 'Bardic Inspiration' } : POWER.has(id) ? { spends: spendsOf(id), cost: POWER.get(id)!.cost } : {}) })
  for (const f of cl.features) if (f.levels[0] <= c.level && !HIDE.test(f.id)) add(f.id, f.name, f.levels[0], cl.name, f.text)
  const mine = subclass(c)
  for (const f of mine?.features ?? []) if (f.levels[0] <= c.level && !HIDE.test(f.id)) add(f.id, f.name, f.levels[0], mine!.name, f.text)
  for (const m of maneuvers(c)) out.push({ id: 'man_' + m.id, name: m.name, level: 3, from: 'Maneuver', line: m.line, text: m.text, when: m.use === 'bonus' || m.use === 'reaction' ? m.use : 'always', maneuver: true })
  for (const id of invocations(c)) { const i = INVOCATION.get(id)!; add('inv_' + id, i.name, 1, 'Invocation', i.text) }
  for (const k of Object.keys(c.picks).filter(k => /^plans:/.test(k))) for (const id of got(c, k)) { const i = PLAN.get(id)!; out.push({ id: 'plan_' + id, name: i.name, level: +k.match(/\d+/)![0], from: 'Plan', line: i.line, text: i.line + (i.att ? '\n\nIt needs attunement.' : ''), when: 'always' }) }
  for (const q of book(c)?.many ?? []) for (const l of Object.keys(q.lvs)) if (+l <= c.level) for (const id of got(c, `${q.key}:${l}`)) { const o = q.opts.find(o => o[0] === id); if (o) add(`${q.key}_${id}`, o[1], +l, q.title.replace(/s$/, ''), o[3], o[2]) }
  for (const [l, key] of [...[2, 10, 17].map(l => [l, `meta:${l}`] as const), ...Object.keys(c.picks).filter(k => k.endsWith(':meta')).map(k => [keyLevel(k), k] as const)]) for (const id of got(c, key)) { const m = METAMAGIC.get(id)!; add('meta_' + id, `${m.name} (${m.cost})`, l, 'Metamagic', m.text) }
  for (const f of featList(c)) { const x = FEAT.get(f.id); if (x && f.id !== 'ability-score-improvement') add('feat_' + f.key, x.name, f.level, f.key.startsWith('style') ? 'Fighting style' : 'Feat', x.text, FEAT_LINE[f.id] + shoveDc(c, f)) }
  const from = SPECIES.get(c.species)?.name ?? (c.own.species || 'Species')
  for (const t of traitList(c)) if (!t.id.startsWith('lineage-spell') && !['elven-lineage', 'gnomish-lineage', 'giant-ancestry', 'fiendish-legacy', 'skillful', 'versatile', 'keen-senses'].includes(t.id) && !(['draconic-flight', 'large-form'].includes(t.id) && c.level < 5)) add('sp_' + t.id, t.name, 1, from, t.text)
  const names: Record<string, string> = { subclass: got(c, 'subclass:own')[0], subfeat: c.notes['subclass:own']?.[0]?.name || 'Subclass', species: from }
  for (const [k, l] of Object.entries(c.notes)) if (k !== 'subclass:own' && noteLevel(k) <= c.level) l.forEach((n, i) => n.name.trim() && add(`own_${k}_${i}`, n.name, noteLevel(k), names[k.split(':')[0]] ?? 'Your own', n.text, n.text ? first(n.text) : 'Add what it does under Choices.'))
  return out
}
/** What a level brings by itself, before any choices. */
export function gains(classId: string, level: number, sub?: string) {
  const cl = D.classes[classId], l = cl.features.filter(f => f.levels.includes(level) && !/_(epic-boon|spellcasting|memorize-spell)$/.test(f.id)).map(f => ({ id: f.id, name: f.name, text: f.text, line: gist(f.id) ?? (f.id.endsWith('improvement') ? 'Raise your abilities, or pick a feat.' : first(f.text)) }))
  if (level === 19) l.push({ id: 'boon', name: 'Epic Boon', text: '', line: 'A powerful feat for the end of the campaign.' })
  if (level === 3 && !sub) l.push({ id: 'sub', name: 'Subclass', text: '', line: 'Choose the path that shapes every level after this.' })
  l.push(...(subclasses(classId).find(s => s.id === sub)?.features ?? []).filter(f => f.levels.includes(level)).map(f => ({ id: f.id, name: f.name, text: f.text, line: gist(f.id) ?? first(f.text) })))
  if (sub === 'custom' && cl.subclass.features.some(f => f.levels.includes(level))) l.push({ id: 'own', name: 'Subclass features', text: '', line: 'Add what your book gives you at this level.' })
  return l
}
export const className = (c: Character) => D.classes[c.classId]?.name ?? ''
/** Tools a subclass trains you with. */
export const subTools = (c: Character) => book(c)?.tools ?? []
const masteredIds = (c: Character) => new Set(Object.keys(c.picks).filter(k => k.startsWith('mastery:') || k.endsWith(':mastery')).flatMap(k => c.picks[k]))
export function toolList(c: Character): string[] {
  const bg = BACKGROUND.get(c.background)
  const all = [bg?.tool !== 'None' && bg?.tool, ...got(c, 'tools'), ...got(c, 'tools:war'), ...Object.keys(c.picks).filter(k => /:tools$/.test(k)).flatMap(k => got(c, k)), c.classId === 'rogue' && bg?.id !== 'criminal' && "Thieves' Tools", c.classId === 'druid' && 'Herbalism Kit', ...(c.classId === 'artificer' ? ["Thieves' Tools", "Tinker's tools"] : []), ...subTools(c)]
  return [...new Set(all.filter((x): x is string => !!x))]
}
const ARMOR_KINDS = [['light', 'Light armor'], ['medium', 'Medium armor'], ['heavy', 'Heavy armor'], ['shield', 'Shields']] as const
/** What a character may wear and wield well. Weapons they know only some of are named one by one, so nobody has to look up what counts. */
export function training(c: Character) {
  const martial = D.weapons.filter(w => w.martial), known = martial.filter(w => canUseWeapon(c, w)), mastered = masteredIds(c)
  return {
    armor: ARMOR_KINDS.filter(([k]) => canUseArmor(c, k)).map(x => x[1] as string), noArmor: ARMOR_KINDS.filter(([k]) => !canUseArmor(c, k)).map(x => x[1] as string),
    weapons: known.length === martial.length ? ['Simple weapons', 'Martial weapons'] : ['Simple weapons', ...known.map(w => w.name)], allWeapons: known.length === martial.length,
    masteries: D.weapons.filter(w => mastered.has(w.id)), tools: toolList(c),
  }
}
export const subName = (c: Character) => { const s = subclassId(c); return s === 'custom' ? c.notes['subclass:own']?.[0]?.name ?? '' : subclass(c)?.name ?? '' }
export const speciesName = (c: Character) => c.species === 'custom' ? c.own.species || 'Your own species' : SPECIES.get(c.species)?.name ?? ''
export const bgName = (c: Character) => c.background === 'custom' ? c.own.background || 'Your own background' : BACKGROUND.get(c.background)?.name ?? ''
