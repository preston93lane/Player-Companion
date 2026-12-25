import { ABILITIES, ARTISAN, CLASS, FEAT_LINE, GIST, INSTRUMENTS, LANGUAGES, RARE_LANGUAGES, MASTERY_LINE, SKILLS, abName, type Ab } from './meta'
import { ARMOR, BACKGROUND, D, FEAT, INVOCATION, SPECIES, SPELL, WEAPON, SUB_GIST, subclasses, type Spell } from './data'
import type { Character } from './character'
import { GOOD_MANEUVERS, MANEUVERS, NEW_MANEUVERS, USE_LINE } from './battle-master'
import { FEAT_ASK } from './more-feats'
import { FEAT_KIT, MARKS } from './books/feats'
import { speciesKit } from './books/more-origins'
import { BG_EXTRA } from './books/older-pasts'
import { LATER } from './books/older-species'
import { BG_MAGIC } from './origins'
import { SUB_BOOK, BOOK, SAVANT, borrowed, borrows } from './books'
import { GOOD_PLANS, PLANS } from './books/artificer'
import { TRAINS, abilities, castOf, markAbility, markSpells, canUseArmor, canUseWeapon, expertSet, featList, featOption, kitOf, languages, knownSpells, prof, save, skillSet, spellbook, tidyGear, type Scored } from './engine'

export type Opt = { id: string; name: string; line?: string; text?: string; off?: string; tag?: string ; book?: string }
export type Choice = {
  key: string; lv: number; title: string; help: string; count: number; kind: 'pick' | 'bump' | 'write' | 'spells'
  opts: Opt[]; rec: string[]; cap?: number; max?: number; optional?: boolean; more?: number
}
export const got = (c: Character, k: string) => c.picks[k] ?? []
const levelsOf = (c: Character, id: string) => {
  const cl = D.classes[c.classId]
  return cl.features.find(f => f.id === id)?.levels ?? cl.subclass.features.find(f => f.id === id)?.levels ?? []
}
const TOOLS = [...ARTISAN, 'Disguise Kit', 'Forgery Kit', 'Herbalism Kit', 'Navigator’s Tools', 'Poisoner’s Kit', 'Thieves’ Tools']
const anyOf = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]
export const spellLine = (s: Spell) => {
  const how = s.atk ? 'Attack roll' : s.save ? `${s.save[0].toUpperCase() + s.save.slice(1)} save` : ''
  const time = s.time === 'action' ? '' : s.time === 'bonus-action' ? 'Bonus action' : s.time === 'reaction' ? 'Reaction' : s.time.replace(/^(\d+)-?(\w+)$/, '$1 $2')
  return [s.dice && `${s.dice} ${s.dtype[0] ?? ''}`.trim(), how, time, s.range, s.conc && 'Concentration', s.rit && 'Ritual'].filter(Boolean).join(', ')
}
/** Each spell's card never changes, so it is worked out once. */
const CARD = new Map<Spell, Opt>()
const spellOpt = (s: Spell): Opt => { if (!CARD.has(s)) CARD.set(s, card(s)); return { ...CARD.get(s)! } }
const card = (s: Spell): Opt => ({ id: s.id, name: s.name, tag: s.lv ? `Level ${s.lv}` : 'Cantrip', line: spellLine(s), book: s.book, text: s.text + (s.up ? `\n\n**With a higher slot.** ${s.up}` : '') })

export function choices(c: Character): Choice[] {
  const out: Choice[] = []
  if (!c.classId) return out
  const meta = CLASS[c.classId], cl = D.classes[c.classId], bg = BACKGROUND.get(c.background), sp = SPECIES.get(c.species)
  const known = (except: string) => knownSpells(c, except)
  const add = (x: Partial<Choice> & Pick0) => out.push({ kind: 'pick', help: '', count: 1, opts: [], rec: [], ...x } as Choice)
  type Pick0 = { key: string; lv: number; title: string }
  const skills = (key: string, lv: number, title: string, help: string, count: number, from: string[], rec: string[] = []) => {
    const have = skillSet(c, key)
    add({ key, lv, title, help, count, rec: [...rec, ...from.filter(s => !rec.includes(s))].filter(s => !have.has(s)),
      opts: from.map(id => ({ id, name: SKILLS[id][0], line: SKILLS[id][2], tag: abName(SKILLS[id][1]), off: have.has(id) ? 'You already have this' : undefined })) })
  }
  const expertise = (key: string, lv: number, count: number, from?: string[]) => {
    const { prof, expert } = skillSetFull(c, key)
    const l = (from ?? Object.keys(SKILLS)).filter(s => prof.has(s))
    const good = [...meta.recSkills, ...l].filter((s, i, a) => l.includes(s) && a.indexOf(s) === i && !expert.has(s))
    add({ key, lv, title: count > 1 ? `Double down on ${count} skills` : 'Double down on a skill', help: 'Your proficiency bonus counts twice for these. Pick what you roll most.', count,
      rec: good, opts: l.map(id => ({ id, name: SKILLS[id][0], line: SKILLS[id][2], off: expert.has(id) ? 'Already doubled' : undefined })) })
  }
  const spells = (key: string, lv: number, title: string, help: string, count: number, pool: Spell[], extraRec: string[] = []) => {
    if (count < 1) return
    const have = known(key), max = Math.max(...pool.map(s => s.lv), 0)
    const inPool = new Set(pool), good = [...extraRec, ...meta.spells].map(i => SPELL.get(i)!).filter(s => s && inPool.has(s))
    const rank = [...good.filter(s => s.lv === max), ...good.filter(s => s.lv !== max).sort((a, b) => b.lv - a.lv), ...[...pool].sort((a, b) => b.lv - a.lv)]
    add({ key, lv, title, help, count, kind: 'spells', opts: pool.map(s => ({ ...spellOpt(s), off: have.has(s.id) ? 'You already have this' : undefined })),
      rec: [...new Set((max === 1 ? [...good, ...pool] : rank).map(s => s.id))].filter(i => !have.has(i)) })
  }
  const marked = markSpells(c)
  const list = (cls: string[], ok: (s: Spell) => boolean) => D.spells.filter(s => ok(s) && (s.cls.some(x => cls.includes(x)) || (cls.includes(c.classId) && marked.has(s.id))))
  const bump = (key: string, lv: number, title: string, help: string, count: number, from: Ab[], cap: number, max: number, optional = false) => {
    const now = abilities(c, key, lv)
    const order = [...meta.main, ...ABILITIES.map(a => a.id).sort((a, b) => now[b].value - now[a].value)].filter((a, i, l) => from.includes(a) && l.indexOf(a) === i)
    const rec: string[] = [], v = Object.fromEntries(order.map(a => [a, now[a].value])) as Record<string, number>
    const put = (a: string) => { rec.push(a); v[a]++ }
    const room = (a: string) => v[a] < max && rec.filter(x => x === a).length < cap
    while (rec.length < count) {                                        // finish odd scores first, then the main abilities
      const left = count - rec.length
      const a = order.find(a => room(a) && v[a] % 2 === 1 && meta.main.includes(a)) ?? (left > 1 ? order.find(a => room(a) && cap > 1) : undefined)
        ?? order.find(a => room(a) && v[a] % 2 === 1) ?? order.find(room)
      if (!a) break
      put(a); if (left > 1 && v[a] % 2 === 1 && room(a)) put(a)
    }
    add({ key, lv, title, help, count, kind: 'bump', cap, max, optional, rec, opts: from.map(a => ({ id: a, name: abName(a), line: ABILITIES.find(x => x.id === a)!.use })) })
  }
  const write = (key: string, lv: number, title: string, help: string, more = 1, optional = false) => add({ key, lv, title, help, count: 1, kind: 'write', more, optional })
  const styles = (key: string, lv: number, from?: string[]) => {
    const have = new Set(featList(c, key).map(f => f.id))
    const opts: Opt[] = D.feats.filter(f => f.type === 'fighting-style' && (from?.includes(f.id) ?? true)).map(f => ({ id: f.id, name: f.name, line: FEAT_LINE[f.id], text: f.text, off: have.has(f.id) ? 'You already have this' : undefined }))
    if (c.classId === 'paladin') opts.push({ id: 'blessed-warrior', name: 'Blessed Warrior', line: 'Two cleric cantrips instead of a fighting bonus.' })
    if (c.classId === 'ranger') opts.push({ id: 'druidic-warrior', name: 'Druidic Warrior', line: 'Two druid cantrips instead of a fighting bonus.' })
    if (!from) opts.push({ id: 'custom', name: 'One from your own book', line: 'Type in its name and what it does.' })
    add({ key, lv, title: 'Fighting style', help: 'A bonus that is always on. Match it to how you fight.', opts, rec: (from ?? (c.classId === 'ranger' ? ['archery', 'defense'] : ['defense', 'great-weapon-fighting'])).filter(x => !have.has(x)) })
    const cls = got(c, key)[0] === 'blessed-warrior' ? 'cleric' : got(c, key)[0] === 'druidic-warrior' ? 'druid' : ''
    if (cls) spells(key + ':cantrips', lv, `Two ${cls} cantrips`, 'Small spells you can cast as often as you like.', 2, list([cls], s => !s.lv), ['guidance', 'sacred-flame', 'starry-wisp'])
    if (got(c, key)[0] === 'custom') write(key + ':own', lv, 'Your fighting style', 'Copy it from your book. It stays on this device.')
  }
  /** Languages someone knows before this question. */
  const spoken = (key: string) => new Set(languages({ ...c, picks: { ...c.picks, [key]: [] } }))
  const tongues = (key: string): Opt[] => { const have = spoken(key); return [...LANGUAGES, ...RARE_LANGUAGES].map(n => ({ id: n, name: n, off: have.has(n) ? 'You already speak it' : undefined })) }
  const tome = (lv: number) => {
    spells('inv:tome0', lv, 'Three cantrips for your book', 'From any class.', 3, D.spells.filter(s => !s.lv), ['guidance', 'light', 'mending', 'sacred-flame', 'vicious-mockery'])
    spells('inv:tome1', lv, 'Two rituals for your book', 'From any class. Cast them without a slot if you take ten minutes.', 2, D.spells.filter(s => s.lv === 1 && s.rit), ['find-familiar', 'detect-magic', 'comprehend-languages', 'identify'])
  }
  const featOpts = (key: string, types: string[], lv: number): Opt[] => {
    const have = featList(c, key), ab = abilities(c, key, lv)
    return D.feats.filter(f => types.includes(f.type)).map((f): Opt => {
      let off: string | undefined
      if (have.some(h => h.id === f.id) && !['ability-score-improvement', 'skilled', 'magic-initiate', 'elemental-adept'].includes(f.id)) off = 'You already have this'
      const ask = FEAT_ASK[f.id]
      if (ask?.min && !ask.min.some(a => ab[a].value >= 13)) off = `Needs ${anyOf(ask.min.map(abName))} 13`
      if (ask?.train && !canUseArmor(c, ask.train, key)) off = `Needs training with ${ask.train === 'shield' ? 'shields' : `${ask.train} armor`}`
      if (TRAINS[f.id]?.every(k => k === 'martial' ? meta.martial === 'all' : canUseArmor(c, k, key))) off = 'You already have this training'
      if (ask?.needs && !ask.needs.some(n => have.some(h => h.id === n)) && !(ask.cast && castOf(c)) && !(ask.martial && meta.martial === 'all')) off = `Needs ${f.id === 'potent-dragonmark' ? 'a dragonmark' : ask.needs.map(n => FEAT.get(n)!.name)[0]}`
      if (ask?.option && !have.some(h => h.id === ask.needs![0] && featOption(c, h) === ask.option)) off = `Needs ${FEAT.get(ask.needs![0])!.name}: ${FEAT_KIT[ask.needs![0]].option!.opts.find(o => o.id === ask.option)!.name}`
      if (ask?.species && c.species !== 'custom' && !(ask.species.includes(c.species) && (!ask.lineage || got(c, 'lineage')[0] === ask.lineage))) off = f.text.split('.')[0].replace('Needs level 4 and to be', 'Only for')
      if (ask?.martial && !ask.needs && !D.weapons.some(x => x.martial && canUseWeapon(c, x))) off = 'Needs training with a martial weapon'
      if (f.type === 'dragonmark' && have.some(h => MARKS.includes(h.id))) off = 'You already have a dragonmark'
      if (((ask?.cast && !ask.needs) || f.id === 'boon-of-spell-recall') && !castOf(c)) off = 'Needs spellcasting'
      return { id: f.id, name: f.name, line: FEAT_LINE[f.id], text: f.text, off, book: f.book }
    }).concat([{ id: 'custom', name: 'A feat from your own book', line: 'Type in its name and what it does.' }])
  }
  const power = (key: string, lv: number, title: string) => {
    const now = abilities(c, '', lv), best = castOf(c) ?? (['int', 'wis', 'cha'] as Ab[]).sort((a, b) => now[b].value - now[a].value)[0]
    add({ key, lv, title, help: 'Pick your highest of the three.', rec: [best], opts: (['int', 'wis', 'cha'] as Ab[]).map(a => ({ id: a, name: abName(a), line: `Yours is ${now[a].value}` })) })
  }
  /** Follow-up questions a feat brings with it. */
  const featExtras = (key: string, lv: number, id: string, fixed?: string) => {
    const all = ABILITIES.map(a => a.id)
    const ask = FEAT_ASK[id], name = FEAT.get(id)?.name
    if (ask?.ab.length) {
      const boon = id.startsWith('boon-'), from = id === 'resilient' ? all.filter(a => !save(c, a, key).trained) : id === 'potent-dragonmark' ? [markAbility(c) ?? 'con'] : ask.ab
      bump(key + ':ab', lv, `${name}: raise ${from.length > 1 ? 'an ability' : abName(from[0])}`, id === 'resilient' ? 'One point, and you become trained in its saving throws.' : id === 'telekinetic' ? 'One point. It also sets how hard your shove is to resist.' : boon ? 'One point, and it can go past 20.' : 'One point.', 1, from, 1, boon ? 30 : 20)
    }
    const oneSpell = (schools: string[], rec: string[]) => spells(key + ':spell', lv, `${name}: one more spell`, `A level 1 ${anyOf(schools)} spell. You cast it free once a day.`, 1, D.spells.filter(s => s.lv === 1 && schools.includes(s.school)), rec)
    const sharpen = (from: string[], rec: string[]) => { const { prof, expert } = skillSetFull(c, key + ':lore')
      add({ key: key + ':lore', lv, title: `${name}: which skill?`, help: 'You become trained in it. If you already are, your bonus counts twice.', rec: [...rec, ...from], opts: from.map(id => ({ id, name: SKILLS[id][0], line: SKILLS[id][2], tag: prof.has(id) ? 'Doubles' : 'New', off: expert.has(id) ? 'Already doubled' : undefined })) }) }
    const kit = kitOf(c, { id, key }), kind = kit?.option
    if (kind && !(key === 'bg:feat' && BG_EXTRA[c.background]?.option)) add({ key: key + ':option', lv, title: kind.title, help: kind.help, rec: kind.rec, opts: kind.opts.map(({ id, name, line, text }) => ({ id, name, line, text })) })
    if (kit?.asks) power(key + ':cast', lv, `${name}: which ability powers it?`)
    if (kit?.skill) skills(key + ':skills', lv, `${name}: which skill?`, 'You become trained in it.', 1, kit.skill, kit.skill)
    if (kit?.instrument) add({ key: key + ':tools', lv, title: `${name}: which instrument?`, help: 'What you can play.', rec: ['Lute', 'Flute', 'Drum'].filter(n => !got(c, 'tools').includes(n)), opts: INSTRUMENTS.map(n => ({ id: n, name: n, off: got(c, 'tools').includes(n) ? 'You already play it' : undefined })) })
    for (const q of kit?.picks ?? []) if (c.level >= (q.from ?? 1)) spells(`${key}:${q.key}`, Math.max(lv, q.from ?? 1), q.title, q.help, q.count ?? 1, D.spells.filter(s => (!q.ids || q.ids.includes(s.id)) && (q.upTo ? s.lv > 0 && s.lv <= q.lv : s.lv === q.lv) && (!q.cls || s.cls.some(x => q.cls!.includes(x))) && (!q.schools || q.schools.includes(s.school))), q.rec)
    if (kit?.craft) add({ key: key + ':tools', lv, title: `${name}: which tool?`, help: 'You are trained with it.', rec: ["Smith's tools"], opts: (id === 'prodigy' ? TOOLS : ARTISAN).map(n => ({ id: n, name: n })) })
    if (kit?.tongue) add({ key: key + ':tongue', lv, title: `${name}: one more language`, help: 'You also speak Common.', rec: ['Elvish', 'Dwarvish', ...LANGUAGES].filter((n, i, a) => a.indexOf(n) === i && !spoken(key + ':tongue').has(n)), opts: tongues(key + ':tongue') })
    if (kit?.expert) expertise(key + ':expert', lv, 1)
    if (kit?.style) styles(key + ':style', lv, D.feats.filter(f => f.type === 'fighting-style').map(f => f.id))
    if (kit?.metamagic) { const have = Object.keys(c.picks).filter(k => /^meta:/.test(k)).flatMap(k => got(c, k)); add({ key: key + ':meta', lv, title: 'Metamagic Adept: two options', help: 'Ways to bend a spell, paid for with sorcery points.', count: 2, rec: ['quickened-spell', 'subtle-spell', 'twinned-spell', 'empowered-spell', 'careful-spell', 'distant-spell', 'extended-spell', 'heightened-spell'].filter(x => !have.includes(x)), opts: D.metamagic.map(m => ({ id: m.id, name: m.name, tag: m.cost?.replace('Sorcery ', ''), line: GIST['meta_' + m.id], text: m.text, off: have.includes(m.id) ? 'You already have this' : undefined })) }) }
    if (kit?.invocation) {
      const have = Object.keys(c.picks).filter(k => /^inv:\d+$/.test(k)).flatMap(k => c.picks[k]), k = key + ':inv'
      add({ key: k, lv, title: 'Eldritch Adept: one invocation', help: 'A permanent trick. You can swap it each level.', rec: ['pact-of-the-chain', 'armor-of-shadows', 'eldritch-mind', 'pact-of-the-tome'].filter(x => !have.includes(x)), opts: D.invocations.filter(i => !i.pre).map(i => ({ id: i.id, name: i.name, text: i.text, line: GIST['inv_' + i.id], off: have.includes(i.id) ? 'You already have this' : undefined })) })
      if (got(c, k)[0] === 'pact-of-the-tome') tome(lv)
    }
    if (id === 'fey-touched') oneSpell(['divination', 'enchantment'], ['bless', 'command', 'hex', 'hunters-mark', 'sleep'])
    if (id === 'shadow-touched') oneSpell(['illusion', 'necromancy'], ['disguise-self', 'silent-image', 'inflict-wounds', 'false-life'])
    if (id === 'keen-mind') sharpen(['arcana', 'history', 'investigation', 'nature', 'religion'], ['investigation', 'arcana'])
    if (id === 'observant') sharpen(['insight', 'investigation', 'perception'], ['perception'])
    if (id === 'skill-expert') { skills(key + ':skills', lv, 'Skill Expert: a new skill', 'You become trained in it.', 1, Object.keys(SKILLS), ['perception', 'stealth', 'athletics']); expertise(key + ':expert', lv, 1) }
    if (id === 'boon-of-skill') expertise(key + ':expert', lv, 1)
    if (id === 'crafter') add({ key: key + ':tools', lv, title: 'Crafter: three crafts', help: 'Three kinds of artisan’s tools.', count: 3, rec: ARTISAN.filter(n => /^(Smith|Carp|Weav)/.test(n)), opts: ARTISAN.map(n => ({ id: n, name: n })) })
    if (id === 'musician') add({ key: key + ':tools', lv, title: 'Musician: three instruments', help: 'What you can play.', count: 3, rec: ['Lute', 'Flute', 'Drum', 'Horn', 'Lyre', 'Viol'].filter(n => !got(c, 'tools').includes(n)), opts: INSTRUMENTS.map(n => ({ id: n, name: n, off: got(c, 'tools').includes(n) ? 'You already play it' : undefined })) })
    if (id === 'ritual-caster') {
      const rites = D.spells.filter(s => s.lv === 1 && s.rit), rec = ['find-familiar', 'detect-magic', 'unseen-servant', 'comprehend-languages', 'speak-with-animals', 'identify', 'alarm']
      spells(key + ':rites', lv, `${prof(lv)} ritual spells`, 'From Ritual Caster. Always ready.', prof(lv), rites, rec)
      for (const l of [5, 9, 13, 17]) if (l > lv && l <= c.level) spells(`${key}:rites${l}`, l, 'One more ritual spell', 'From Ritual Caster. Always ready.', 1, rites, rec)
    }
    if (id === 'weapon-master') {
      const have = new Set(Object.keys(c.picks).filter(k => (k.startsWith('mastery:') || k.endsWith(':mastery')) && k !== key + ':mastery').flatMap(k => c.picks[k])), ok = D.weapons.filter(x => canUseWeapon(c, x))
      add({ key: key + ':mastery', lv, title: 'Weapon Master: which weapon?', help: 'You can change it after a long rest.', rec: [...(meta.packs[c.gear.classPack]?.ids ?? []), ...meta.recMastery, 'quarterstaff', 'dagger', 'mace'].filter(x => !have.has(x) && ok.some(o => o.id === x)),
        opts: ok.map(x => ({ id: x.id, name: x.name, line: `${x.mastery}: ${MASTERY_LINE[x.mastery]}`, tag: `${x.dice} ${x.type.toLowerCase()}`, text: D.masteries[x.mastery], off: have.has(x.id) ? 'Already mastered' : undefined })) })
    }
    if (id === 'ability-score-improvement') bump(key + ':ab', lv, 'Raise your abilities', 'Two points. Put both in one ability, or split them. Even numbers are what count.', 2, all, 2, 20)
    if (id === 'elemental-adept') {
      const taken = featList(c, key).filter(f => f.id === id).flatMap(f => got(c, f.key + ':type'))
      add({ key: key + ':type', lv, title: 'Elemental Adept: which element?', help: 'Pick the damage your spells deal most often.', rec: ['fire', 'cold', 'lightning', 'acid', 'thunder'].filter(t => !taken.includes(t)),
        opts: ['acid', 'cold', 'fire', 'lightning', 'thunder'].map(t => ({ id: t, name: t[0].toUpperCase() + t.slice(1), off: taken.includes(t) ? 'Already taken' : undefined })) })
    }
    if (id.startsWith('boon-') && !ask) bump(key + ':ab', lv, 'Epic Boon: raise an ability', 'One point, and it can go past 20.', 1, all, 1, 30)
    if (id === 'skilled') skills(key + ':skills', lv, 'Skilled: three skills', 'Pick any three.', 3, Object.keys(SKILLS), ['perception', 'stealth', 'insight', 'persuasion'])
    if (id === 'magic-initiate') {
      const others = featList(c, key).filter(f => f.id === 'magic-initiate').map(f => f.list)
      if (!fixed) add({ key: key + ':list', lv, title: 'Magic Initiate: whose magic?', help: 'You learn from one spell list.', rec: ['wizard', 'cleric', 'druid'].filter(x => !others.includes(x)),
        opts: [['cleric', 'Healing and protection'], ['druid', 'Nature and weather'], ['wizard', 'A bit of everything']].map(([i, l]) => ({ id: i, name: D.classes[i].name, line: l, off: others.includes(i) ? 'Already taken from this list' : undefined })) })
      const from = fixed ?? got(c, key + ':list')[0]
      if (from) {
        const cast = castOf(c) ?? (['int', 'wis', 'cha'] as Ab[]).sort((a, b) => abilities(c, '', lv)[b].value - abilities(c, '', lv)[a].value)[0]
        add({ key: key + ':ab', lv, title: 'Magic Initiate: which ability powers it?', help: 'Pick your highest of the three.', rec: [cast], opts: (['int', 'wis', 'cha'] as Ab[]).map(a => ({ id: a, name: abName(a), line: `Yours is ${abilities(c, '', lv)[a].value}` })) })
        const nice = CLASS[from].spells
        spells(key + ':cantrips', lv, `Two ${from} cantrips`, 'From Magic Initiate. Cast them as often as you like.', 2, list([from], s => !s.lv), nice)
        spells(key + ':spell', lv, `One level 1 ${from} spell`, 'From Magic Initiate. One free cast a day.', 1, list([from], s => s.lv === 1), nice)
      }
    }
    if (id === 'custom') {
      write(key + ':own', lv, 'Your feat', 'Copy it from your book. It stays on this device.')
      bump(key + ':ab', lv, 'Does the feat raise an ability?', 'Many feats add 1 to an ability. Leave it alone if yours does not.', 1, all, 1, 20, true)
    }
  }
  const feat = (key: string, lv: number, title: string, help: string, types: string[], rec: string[], only?: string[]) => {
    add({ key, lv, title, help, rec, opts: featOpts(key, types, lv).filter(o => !only || only.includes(o.id)) })
    if (got(c, key)[0]) featExtras(key, lv, got(c, key)[0])
  }

  // ---- where you come from
  if (bg || c.background === 'custom') {
    const extra = BG_EXTRA[c.background], from = bg?.abilities ?? ABILITIES.map(a => a.id)
    if (!bg) {
      skills('bg:skills', 1, 'Skills from your background', 'Two skills your past taught you.', 2, Object.keys(SKILLS), ['perception', 'insight', 'stealth'])
      feat('bg:feat', 1, 'Feat from your background', 'Every background comes with one starting feat.', ['origin', 'dragonmark'], ['alert', 'skilled'])
    } else if (bg.feat) featExtras('bg:feat', 1, bg.feat, BG_MAGIC[bg.id])
    else feat('bg:feat', 1, 'Feat from your background', 'Pick one starting feat.', ['origin'], extra?.feats ?? ['alert', 'skilled'], extra?.feats)
    if (extra?.skills) skills('bg:skills', 1, extra.skills[0] > 1 ? 'Two skills from your background' : 'One more skill from your background', 'What your past taught you.', extra.skills[0], extra.skills[1], ['perception', 'investigation', 'insight', 'stealth'].filter(s => extra.skills![1].includes(s)))
    if (extra?.langs) add({ key: 'bg:languages', lv: 1, title: extra.langs > 1 ? 'Two languages from your background' : 'A language from your background', help: 'You also speak Common.', count: extra.langs, rec: ['Elvish', 'Dwarvish', 'Goblin', 'Giant', 'Draconic', 'Orc', 'Halfling', 'Gnomish'].filter(n => !spoken('bg:languages').has(n)), opts: tongues('bg:languages') })
    if (bg && !bg.tool) { const plays = ['entertainer', 'house-thuranni-heir'].includes(bg.id) || !!extra?.tools, l = !plays ? ARTISAN : extra?.tools === 'game' ? ['Gaming Set', ...INSTRUMENTS] : extra?.tools === 'either' ? [...INSTRUMENTS, ...ARTISAN] : INSTRUMENTS; add({ key: 'bg:tools', lv: 1, title: extra?.tools === 'game' ? 'Your instrument or game' : extra?.tools === 'either' ? 'Your instrument or craft' : plays ? 'Your instrument' : 'Your craft', help: `From being ${/^[AEIOU]/.test(bg.name) ? 'an' : 'a'} ${bg.name.toLowerCase()}.`, rec: [l.find(n => /^(Lute|Smith)/.test(n))!], opts: l.map(n => ({ id: n, name: n })) }) }
    bump('boost', 1, 'Background boost', `Three points from being ${bg ? /^[AEIOU]/.test(bg.name) ? 'an ' + bg.name.toLowerCase() : 'a ' + bg.name.toLowerCase() : 'who you were'}: 2 and 1, or 1 to each of three.`, 3, from, 2, 20)
  }
  const kin = speciesKit(c.species, got(c, 'lineage')[0])
  if (sp?.lineages.length) add({ key: 'lineage', lv: 1, title: { elf: 'Which elven lineage?', gnome: 'Forest or rock gnome?', goliath: "Which giant's gift?", tiefling: 'Which legacy?', dragonborn: 'Which dragon?' }[sp.id] ?? kin?.lineage?.[0] ?? 'Which kind?', help: 'This sets a few of your species traits.',
    rec: [{ elf: 'elven-lineage-wood-elf', gnome: 'gnomish-lineage-forest-gnome', goliath: 'giant-ancestry-stones-endurance', tiefling: 'fiendish-legacy-infernal', dragonborn: 'draconic-ancestor-red' }[sp.id] ?? kin!.lineage![1]],
    opts: sp.lineages.map(l => ({ id: l.id, name: l.name, line: l.line ?? (sp.id === 'dragonborn' ? l.traits.map(t => t.name).find(n => /resist/i.test(n)) : l.traits.map(t => t.name.replace(/^.*: /, '') + (t.level > 1 ? ` (level ${t.level})` : '')).join(', ')), text: l.traits.map(t => `**${t.name}.** ${t.text}`).join('\n\n') })) })
  if (sp && (kin?.magic || ['elf', 'gnome', 'tiefling'].includes(sp.id))) add({ key: 'lineage:ab', lv: 1, title: 'Which ability powers your species magic?', help: 'Pick your highest of the three.', rec: [(['int', 'wis', 'cha'] as Ab[]).sort((a, b) => abilities(c, '', 1)[b].value - abilities(c, '', 1)[a].value)[0]],
    opts: (['int', 'wis', 'cha'] as Ab[]).map(a => ({ id: a, name: abName(a), line: `Yours is ${abilities(c, '', 1)[a].value}` })) })
  const traits = new Set(sp ? sp.traits.map(t => t.id) : c.species === 'custom' ? c.own.traits : [])
  if (traits.has('keen-senses')) skills('sp:skill', 1, 'Keen Senses', 'One skill from your sharp senses.', 1, ['insight', 'perception', 'survival'], ['perception', 'insight', 'survival'])
  if (traits.has('skillful')) skills('sp:skill2', 1, 'One more skill', 'Humans pick up an extra skill.', 1, Object.keys(SKILLS), ['perception', 'stealth', 'insight'])
  if (kin?.skills) skills('sp:skills', 1, kin.skills.title, kin.skills.help, kin.skills.count, kin.skills.from ?? Object.keys(SKILLS), kin.skills.rec)
  const twice = (kin?.knows ?? []).filter(s => bg?.skills.includes(s))      // the background already taught it, so pick something else
  if (twice.length) skills('sp:again:skills', 1, twice.length > 1 ? 'Skills in place of two' : 'A skill in place of one', `Your background and your species both teach ${twice.map(s => SKILLS[s][0]).join(' and ')}, so pick something else.`, twice.length, Object.keys(SKILLS), ['perception', 'stealth', 'athletics', 'insight'])
  if (kin?.tool) { const [title, help, n] = kin.tool === true ? ['A tool you were built for', 'You are trained with it.'] : kin.tool, l = n === 'instrument' ? INSTRUMENTS : TOOLS; add({ key: 'sp:tools', lv: 1, title, help, count: n === 2 ? 2 : 1, rec: n === 'instrument' ? ['Lute'] : ["Smith's tools", 'Thieves’ Tools'], opts: l.map(n => ({ id: n, name: n })) }) }
  const later = LATER[c.species]; if (later && c.level >= later.lv) add({ key: 'sp:later', lv: later.lv, title: later.title, help: later.help, rec: later.rec, opts: later.opts.map(t => ({ id: t.id, name: t.name, line: t.text.split('. ')[0].replace(/\.$/, '') + '.', text: t.text, off: sp!.lineages.find(l => l.id === got(c, 'lineage')[0])?.traits.some(x => x.id === t.id) ? 'You already have it' : undefined })) })
  if (kin?.cantrip && kin.cantrip !== true) { const q = kin.cantrip; spells('sp:cantrips', 1, q.title, q.help, 1, D.spells.filter(s => !s.lv && (q.ids ? q.ids.includes(s.id) : s.cls.some(x => q.cls!.includes(x)))), q.rec) }
  else if (kin?.cantrip) spells('sp:cantrips', 1, 'Fey Gift: one cantrip', 'Friends, or one from the cleric, druid or wizard list. You can swap it after a long rest.', 1, list(['cleric', 'druid', 'wizard'], s => !s.lv), ['friends', 'guidance', 'mage-hand'])
  if (traits.has('versatile')) feat('sp:feat', 1, 'Your extra feat', 'Humans start with one more feat.', ['origin'], ['skilled', 'alert'].filter(f => !featList(c, 'sp:feat').some(x => x.id === f) || f === 'skilled'))

  // ---- class choices, level by level
  const styleLv: Record<string, number[]> = { fighter: [1], paladin: [2], ranger: [2] }
  const sub = got(c, 'subclass')[0], home = sub === 'custom'
  const subLevels = [...new Set(cl.subclass.features.flatMap(f => f.levels))]
  const invCount = (l: number) => cl.table[l - 1]?.res.eldritch_invocations ?? 0
  for (let l = 1; l <= c.level; l++) {
    const row = cl.table[l - 1], prev = cl.table[l - 2], maxSlot = row.slots.reduce((m, n, i) => n ? i + 1 : m, 0), prevMax = (prev?.slots ?? []).reduce((m, n, i) => n ? i + 1 : m, 0)
    if (l === 1) {
      skills('skills', 1, `Pick ${meta.skills[0]} skills`, 'What your class trained you in.', meta.skills[0], [...meta.skills[1], ...got(c, 'dm:allow').filter(x => x in SKILLS && !meta.skills[1].includes(x))], meta.recSkills)
      if (c.classId === 'bard') add({ key: 'tools', lv: 1, title: 'Three instruments', help: 'What you can play.', count: 3, rec: ['Lute', 'Flute', 'Drum'], opts: INSTRUMENTS.map(n => ({ id: n, name: n })) })
      if (c.classId === 'artificer') add({ key: 'tools', lv: 1, title: 'A craft you know', help: 'You also know Thieves’ Tools and Tinker’s Tools.', rec: ["Smith's tools"], opts: ARTISAN.filter(n => !/^Tinker/.test(n)).map(n => ({ id: n, name: n })) })
      if (c.classId === 'monk') add({ key: 'tools', lv: 1, title: 'A craft or an instrument', help: 'Something you practised at the monastery.', rec: ['Flute'], opts: [...INSTRUMENTS, ...ARTISAN].map(n => ({ id: n, name: n })) })
      const n = c.classId === 'rogue' ? 3 : 2
      add({ key: 'languages', lv: 1, title: `${n === 3 ? 'Three' : 'Two'} languages`, help: 'You also speak Common. Ask your DM which ones matter in the campaign.', count: n, rec: ['Elvish', 'Dwarvish', 'Goblin', ...LANGUAGES].filter((x, i, a) => a.indexOf(x) === i && !spoken('languages').has(x)), opts: [...LANGUAGES, ...got(c, 'dm:allow').filter(x => /^[A-Z]/.test(x))].map(n => ({ id: n, name: n, off: spoken('languages').has(n) ? 'You already speak it' : undefined })) })
      if (c.classId === 'cleric') add({ key: 'order', lv: 1, title: 'What kind of cleric?', help: 'Closer to the fighting, or closer to the magic.', rec: ['thaumaturge'], opts: [{ id: 'protector', name: 'Protector', line: 'Heavy armor and martial weapons.' }, { id: 'thaumaturge', name: 'Thaumaturge', line: 'One more cantrip, and better at Arcana and Religion.' }] })
      if (c.classId === 'druid') add({ key: 'order', lv: 1, title: 'What kind of druid?', help: 'Closer to the magic, or closer to the fighting.', rec: ['magician'], opts: [{ id: 'magician', name: 'Magician', line: 'One more cantrip, and better at Arcana and Nature.' }, { id: 'warden', name: 'Warden', line: 'Medium armor and martial weapons.' }] })
    }
    // subclass first, so its own questions can follow
    if (l === 3) {
      add({ key: 'subclass', lv: 3, title: `Choose your ${cl.name.toLowerCase()} subclass`, help: 'The biggest choice you make. It decides what you become from here to level 20.', rec: [cl.subclass.id],
        opts: [...subclasses(c.classId).map(s => ({ book: SUB_BOOK[s.id], id: s.id, name: s.name, line: s.features.filter(f => f.levels[0] === 3).map(f => GIST[f.id] ?? SUB_GIST[f.id]).join(' '), text: s.text + '\n\n' + s.features.map(f => `**Level ${f.levels[0]}: ${f.name}.** ${f.text}`).join('\n\n') })),
          { id: 'custom', name: 'One from your own book', line: 'Type in its name and features. Superiority dice and other limited uses get tracked too.' }] })
      if (home) write('subclass:own', 3, 'Name your subclass', 'For example, the name printed in your book.')
    }
    if (home && subLevels.includes(l)) write(`subfeat:${l}`, l, `Subclass features at level ${l}`, 'Add each feature your book lists for this level. You can fill this in later.', 8, true)

    const mast = (n: number) => { const m = meta.mastery; return c.classId === 'fighter' ? m[n >= 16 ? 3 : n >= 10 ? 2 : n >= 4 ? 1 : 0] : c.classId === 'barbarian' ? m[n >= 10 ? 2 : n >= 4 ? 1 : 0] : m[0] ?? 0 }
    const newMast = mast(l) - (l > 1 ? mast(l - 1) : 0)
    if (newMast) {
      const key = `mastery:${l}`, have = new Set(Object.keys(c.picks).filter(k => (k.startsWith('mastery:') || k.endsWith(':mastery')) && k !== key).flatMap(k => c.picks[k]))
      const ok = D.weapons.filter(x => canUseWeapon(c, x) && (c.classId !== 'barbarian' || !x.ranged))
      const mine = meta.packs[c.gear.classPack]?.ids.filter(i => WEAPON.has(i)) ?? []
      add({ key, lv: l, title: l === 1 ? `Master ${newMast} weapons` : 'Master one more weapon', help: 'These get a bonus effect when you use them. You can swap one after a long rest.', count: newMast,
        rec: [...mine, ...meta.recMastery].filter((x, i, a) => a.indexOf(x) === i && !have.has(x) && ok.some(o => o.id === x)),
        opts: ok.map(x => ({ id: x.id, name: x.name, line: `${x.mastery}: ${MASTERY_LINE[x.mastery]}`, tag: `${x.dice} ${x.type.toLowerCase()}`, text: D.masteries[x.mastery], off: have.has(x.id) ? 'Already mastered' : undefined })) })
    }
    if (styleLv[c.classId]?.includes(l)) styles(`style:${l}`, l)
    if (sub === 'champion' && l === 7) styles('style:7', 7)

    if (c.classId === 'barbarian' && l === 3) skills('primal', 3, 'One more skill', 'From Primal Knowledge.', 1, meta.skills[1], ['perception', 'survival'])
    if (c.classId === 'rogue' && [1, 6].includes(l)) expertise(`expert:${l}`, l, 2)
    if (c.classId === 'bard' && [2, 9].includes(l)) expertise(`expert:${l}`, l, 2)
    if (c.classId === 'ranger' && l === 2) { expertise('expert:2', 2, 1); add({ key: 'languages:2', lv: 2, title: 'Two more languages', help: 'Picked up on your travels.', count: 2, rec: LANGUAGES.filter(x => !spoken('languages:2').has(x)), opts: LANGUAGES.map(n => ({ id: n, name: n, off: spoken('languages:2').has(n) ? 'You already speak it' : undefined })) }) }
    if (c.classId === 'ranger' && l === 9) expertise('expert:9', 9, 2)
    if (c.classId === 'wizard' && l === 2) expertise('expert:2', 2, 1, ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'])
    if (sub === 'college-of-lore' && l === 3) skills('lore', 3, 'Three more skills', 'Lore bards know something about everything.', 3, Object.keys(SKILLS), ['insight', 'stealth', 'arcana', 'investigation'])
    if (sub === 'college-of-lore' && l === 6) spells('discoveries', 6, 'Two spells from other classes', 'Always ready, and they don’t count against your limit.', 2, list(['cleric', 'druid', 'wizard'], s => s.lv <= maxSlot), ['fireball', 'counterspell', 'spirit-guardians'])
    if (sub === 'battle-master' && NEW_MANEUVERS[l]) {
      const others = (me: number) => [0, ...Object.keys(NEW_MANEUVERS).map(Number)].filter(x => x !== me && x <= c.level).flatMap(x => got(c, `maneuver:${x}`))
      const have = others(l), n = NEW_MANEUVERS[l], show = (taken: string[]) => MANEUVERS.map(m => ({ id: m.id, name: m.name, tag: USE_LINE[m.use], line: m.line, text: m.text, off: taken.includes(m.id) ? 'You already have this' : undefined }))
      add({ key: `maneuver:${l}`, lv: l, title: `${n === 3 ? 'Three' : 'Two'} maneuvers`, help: l === 3 ? 'Your tricks in a fight. Each one costs a superiority die, and the dice come back after any rest.' : 'You can also swap one you already know, under Choices.', count: n, rec: GOOD_MANEUVERS.filter(x => !have.includes(x)),
        opts: show(have) })
      if (l === 3) add({ key: 'maneuver:0', lv: 3, title: 'A bonus maneuver from your DM', help: 'Only if your DM gave you one more than the rules do. Otherwise leave this empty.', optional: true, opts: show(others(0)) })
    }
    if (sub === 'battle-master' && l === 3) {
      skills('war', 3, 'One more skill', 'From Student of War.', 1, meta.skills[1], ['perception', 'athletics', 'insight'])
      add({ key: 'tools:war', lv: 3, title: 'A craft you know', help: 'One kind of artisan’s tools, from Student of War.', rec: ARTISAN.filter(n => /^Smith/.test(n)), opts: ARTISAN.map(n => ({ id: n, name: n })) })
    }
    if (sub === 'hunter' && l === 3) add({ key: 'prey', lv: 3, title: "Hunter's Prey", help: 'You can switch after any rest.', rec: ['colossus'], opts: [{ id: 'colossus', name: 'Colossus Slayer', line: 'An extra 1d8 once a turn against anything already hurt.' }, { id: 'horde', name: 'Horde Breaker', line: 'An extra attack on a second enemy next to the first.' }] })
    if (sub === 'hunter' && l === 7) add({ key: 'tactics', lv: 7, title: 'Defensive Tactics', help: 'You can switch after any rest.', rec: ['multiattack'], opts: [{ id: 'escape', name: 'Escape the Horde', line: 'Enemies have Disadvantage when you walk away from them.' }, { id: 'multiattack', name: 'Multiattack Defense', line: 'After one hit, the same enemy has Disadvantage on the rest of its attacks.' }] })
    if (sub === 'circle-of-the-land' && l === 3) add({ key: 'land', lv: 3, title: 'Which land are you tied to?', help: 'Sets your extra spells. You can change it after a long rest.', rec: ['arid'], opts: [['arid', 'Arid', 'Fire: Burning Hands, then Fireball'], ['polar', 'Polar', 'Cold and control: Hold Person, then Sleet Storm'], ['temperate', 'Temperate', 'Mobility: Misty Step, then Lightning Bolt'], ['tropical', 'Tropical', 'Web, then Stinking Cloud and Polymorph']].map(([i, n, x]) => ({ id: i, name: n, line: x })) })
    if (sub === 'draconic-sorcery' && l === 6) add({ key: 'element', lv: 6, title: 'Your dragon element', help: 'You resist it, and add Charisma to its damage.', rec: ['Fire'], opts: ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison'].map(n => ({ id: n, name: n })) })
    if (sub === 'fiend-patron' && l === 10) add({ key: 'resist', lv: 10, title: 'Which damage do you resist?', help: 'You can change it after any rest.', rec: ['Fire'], opts: ['Acid', 'Bludgeoning', 'Cold', 'Fire', 'Lightning', 'Necrotic', 'Piercing', 'Poison', 'Psychic', 'Radiant', 'Slashing', 'Thunder'].map(n => ({ id: n, name: n })) })
    if (c.classId === 'cleric' && l === 7) add({ key: 'strikes', lv: 7, title: 'Blessed Strikes', help: 'Pick the one that matches what you do most turns.', rec: ['cantrip'], opts: [{ id: 'weapon', name: 'Divine Strike', line: 'An extra 1d8 on one weapon hit each turn.' }, { id: 'cantrip', name: 'Potent Spellcasting', line: 'Add Wisdom to cleric cantrip damage.' }] })
    if (c.classId === 'druid' && l === 7) add({ key: 'strikes', lv: 7, title: 'Elemental Fury', help: 'Pick the one that matches what you do most turns.', rec: ['cantrip'], opts: [{ id: 'cantrip', name: 'Potent Spellcasting', line: 'Add Wisdom to druid cantrip damage.' }, { id: 'weapon', name: 'Primal Strike', line: 'An extra 1d8 on one weapon or animal hit each turn.' }] })
    if (c.classId === 'sorcerer' && [2, 10, 17].includes(l)) {
      const have = [...[2, 10, 17].filter(x => x !== l).flatMap(x => got(c, `meta:${x}`)), ...Object.keys(c.picks).filter(k => k.endsWith(':meta')).flatMap(k => c.picks[k])]
      add({ key: `meta:${l}`, lv: l, title: 'Two Metamagic options', help: 'Ways to bend a spell, paid for with sorcery points.', count: 2, rec: ['quickened-spell', 'twinned-spell', 'subtle-spell', 'empowered-spell', 'heightened-spell', 'careful-spell'].filter(x => !have.includes(x)),
        opts: D.metamagic.map(m => ({ id: m.id, name: m.name, tag: m.cost?.replace('Sorcery ', ''), line: GIST['meta_' + m.id], text: m.text, off: have.includes(m.id) ? 'You already have this' : undefined })) })
    }
    const mine = BOOK.get(sub)
    if (l >= 3 && mine) {
      for (const q of mine.asks ?? []) if (q.lv === l) add({ key: q.key, lv: l, title: q.title, help: q.help, rec: q.rec, opts: q.opts.map(([id, name, line]) => ({ id, name, line })) })
      for (const q of mine.skills ?? []) if (q.lv === l) {
        if (!q.expert) skills(q.key, l, q.title, q.help, q.count, q.from, q.rec)
        else { const { prof, expert } = skillSetFull(c, q.key); add({ key: q.key, lv: l, title: q.title, help: q.help, count: q.count, rec: [...q.rec, ...q.from], opts: q.from.map(id => ({ id, name: SKILLS[id][0], line: SKILLS[id][2], tag: prof.has(id) ? 'Doubles' : 'New', off: expert.has(id) ? 'Already doubled' : undefined })) }) }
      }
      if (mine.styles?.lv === l) styles(`style:${l}`, l, mine.styles.from)
      for (const q of mine.many ?? []) if (q.lvs[l]) {
        const key = `${q.key}:${l}`, have = Object.keys(q.lvs).filter(x => +x !== l && +x <= c.level).flatMap(x => got(c, `${q.key}:${x}`)), n = q.lvs[l]
        add({ key, lv: l, title: n > 1 ? `Two ${q.title}` : `One more ${q.title.replace(/s$/, '')}`, help: q.help, count: n, rec: q.rec.filter(x => !have.includes(x)), opts: q.opts.map(([id, name, line, text, lv]) => ({ id, name, line, text, off: have.includes(id) ? 'You already have this' : (lv ?? 0) > l ? `Needs level ${lv}` : undefined })) })
      }
      for (const q of mine.learns ?? []) if (q.lv === l) spells(q.key, l, q.title, q.help, q.count, list([q.list], s => s.lv === q.level), q.rec)
    }
    const plans = (row.res.plans ?? 0) - (prev?.res.plans ?? 0), armory = sub === 'armorer' && l === 9
    const planAsk = (key: string, n: number, title: string, help: string, pool = PLANS) => { const have = Object.keys(c.picks).filter(k => k.startsWith('plans:') && k !== key).flatMap(k => c.picks[k]), open = pool.filter(x => x.level <= l)
      add({ key, lv: l, title, help, count: n, rec: [...GOOD_PLANS, ...open.map(x => x.id)].filter((x, i, a) => a.indexOf(x) === i && !have.includes(x) && open.some(y => y.id === x)), opts: open.map(x => ({ id: x.id, name: x.name, line: x.line, tag: x.att ? 'Attunement' : undefined, off: have.includes(x.id) ? 'You already have this' : undefined })) }) }
    if (plans > 0) planAsk(`plans:${l}`, plans, plans > 1 ? 'Four magic item plans' : 'One more magic item plan', 'You can make these after a long rest. You can also swap a plan each time you level up.')
    if (armory) planAsk('plans:9:armor', 1, 'One more armor plan', 'From Improved Armorer. It must be armor.', PLANS.filter(x => /Armor|Shield|Elven Chain/.test(x.name)))
    if (sub === 'fey-wanderer' && l === 3) skills('glamour:skills', 3, 'One more skill', 'From Otherworldly Glamour.', 1, ['deception', 'performance', 'persuasion'], ['persuasion', 'deception'])
    if (mine?.save?.lv === l && save(c, mine.save.ab, 'sub:save').trained) add({ key: 'sub:save', lv: l, title: 'One more trained save', help: `You are already trained in ${abName(mine.save.ab)} saves, so pick another.`, rec: mine.save.alt, opts: mine.save.alt.map(a => ({ id: a, name: abName(a), off: save(c, a, 'sub:save').trained ? 'Already trained' : undefined })) })
    if (borrows(sub) && l >= 3) {
      const now = borrowed(l), was = borrowed(l - 1), top = now.slots.filter(Boolean).length, nc = now.cantrips - was.cantrips, np = now.prepared - was.prepared, good = CLASS.wizard.spells
      spells(`cantrip:${l}`, l, nc > 1 ? `${nc} wizard cantrips` : 'One more wizard cantrip', 'Small spells you can cast as often as you like.', nc, list(['wizard'], s => !s.lv), good)
      spells(`spell:${l}`, l, np > 1 ? `${np} wizard spells` : 'One new wizard spell', `These use your spell slots.${top > was.slots.filter(Boolean).length && l > 3 ? ` You can now cast level ${top} spells.` : ''}`, np, list(['wizard'], s => s.lv > 0 && s.lv <= top), good)
    }
    // spells
    if (meta.cast) {
      const extra = l === 1 && ((c.classId === 'cleric' && got(c, 'order')[0] === 'thaumaturge') || (c.classId === 'druid' && got(c, 'order')[0] === 'magician')) ? 1 : 0
      const nc = row.cantrips - (prev?.cantrips ?? 0) + extra, also = l >= 3 ? mine?.lists ?? [] : []
      spells(`cantrip:${l}`, l, nc > 1 ? `${nc} cantrips` : 'One more cantrip', 'Small spells you can cast as often as you like. Have at least one that deals damage.', nc, list([c.classId, ...also], s => !s.lv))
      const np = row.prepared - (prev?.prepared ?? 0)
      const magical = c.classId === 'bard' && l >= 10 ? ['bard', 'cleric', 'druid', 'wizard'] : [c.classId, ...also]
      const news = maxSlot > prevMax && l > 1 ? ` You can now cast level ${maxSlot} spells.` : ''
      if (c.classId === 'wizard') {
        spells(`book:${l}`, l, l === 1 ? 'Six spells for your spellbook' : 'Two new spells for your book', `Every spell in your book is always ready to cast.${news}`, l === 1 ? 6 : 2, list(['wizard'], s => s.lv > 0 && s.lv <= maxSlot))
        const school = SAVANT[sub]
        if (school && l === 3) spells('savant:3', 3, `Two free ${school} spells`, 'Added to your book by your subclass, and always ready.', 2, list(['wizard'], s => s.school === school && s.lv > 0 && s.lv <= 2), ['scorching-ray', 'shatter', 'burning-hands'])
        if (school && l > 3 && maxSlot > prevMax) spells(`savant:${l}`, l, `A free ${school} spell`, 'Added to your book by your subclass, and always ready.', 1, list(['wizard'], s => s.school === school && s.lv > 0 && s.lv <= maxSlot))
      } else spells(`spell:${l}`, l, np > 1 ? `${np} spells` : 'One new spell', `These use your spell slots.${news}`, np, list(magical, s => s.lv > 0 && s.lv <= maxSlot))
      const arc = { 11: 6, 13: 7, 15: 8, 17: 9 }[l]
      if (c.classId === 'warlock' && arc) spells(`arcanum:${l}`, l, `A level ${arc} spell`, 'Your Mystic Arcanum: once a day, no slot needed.', 1, list(['warlock'], s => s.lv === arc))
      if (c.classId === 'wizard' && l === 18) for (const n of [1, 2]) add({ key: `mastered:${n}`, lv: 18, title: `Cast a level ${n} spell at will`, help: 'From your book, and it must take an action.', kind: 'spells', rec: [n === 1 ? 'magic-missile' : 'scorching-ray', ...[...spellbook(c)]].filter((x, i, a) => a.indexOf(x) === i && spellbook(c).has(x) && SPELL.get(x)!.lv === n && SPELL.get(x)!.time === 'action'), opts: [...spellbook(c)].map(i => SPELL.get(i)!).filter(s => s.lv === n && s.time === 'action').map(spellOpt) })
      if (c.classId === 'wizard' && l === 20) { const o = [...spellbook(c)].map(i => SPELL.get(i)!).filter(s => s.lv === 3); add({ key: 'signature', lv: 20, title: 'Two signature spells', help: 'Level 3 spells from your book, always ready.', count: 2, kind: 'spells', rec: ['fireball', 'counterspell', ...o.map(s => s.id)].filter((x, i, a) => a.indexOf(x) === i && o.some(s => s.id === x)), opts: o.map(spellOpt) }) }
    }
    const inv = invCount(l) - (l > 1 ? invCount(l - 1) : 0)
    if (inv > 0) {
      const key = `inv:${l}`, have = Object.keys(c.picks).filter(k => (/^inv:\d+$/.test(k) && k !== key && +k.slice(4) <= c.level) || k.endsWith(':inv')).flatMap(k => c.picks[k]), mine = new Set([...have, ...got(c, key)])
      const blast = [...known('')].some(i => { const s = SPELL.get(i)!; return !s.lv && s.dice && s.cls.includes('warlock') })
      add({ key, lv: l, title: inv > 1 ? `${inv} invocations` : 'One invocation', help: 'Permanent tricks from your patron. You can swap one each level.', count: inv,
        rec: ['pact-of-the-tome', 'agonizing-blast', 'repelling-blast', 'devils-sight', 'eldritch-mind', 'gift-of-the-depths', 'one-with-shadows', 'fiendish-vigor', 'whispers-of-the-grave', 'visions-of-distant-realms', 'gift-of-the-protectors', 'mask-of-many-faces', 'misty-visions', 'witch-sight', 'armor-of-shadows', 'otherworldly-leap', 'ascendant-step'].filter(x => !have.includes(x) && (INVOCATION.get(x)!.level ?? 1) <= l),
        opts: D.invocations.map(i => ({ id: i.id, name: i.name, text: i.text, line: GIST['inv_' + i.id], tag: i.level ? `Level ${i.level}+` : undefined,
          off: have.includes(i.id) ? 'You already have this' : (i.level ?? 1) > l ? `Needs level ${i.level}` : i.needs && !mine.has(i.needs) ? `Needs ${INVOCATION.get(i.needs)!.name}` : /Cantrip/.test(i.pre ?? '') && !blast ? 'Needs a damaging cantrip' : undefined })) })
      for (const p of got(c, key)) {
        const cans = [...known('')].map(i => SPELL.get(i)!).filter(s => !s.lv && s.dice && s.cls.includes('warlock'))
        if (['agonizing-blast', 'repelling-blast', 'eldritch-spear'].includes(p)) { const ok = p === 'repelling-blast' ? cans.filter(s => s.atk) : cans; add({ key: `inv:${p}`, lv: l, title: `${INVOCATION.get(p)!.name}: which cantrip?`, help: 'Usually Eldritch Blast.', rec: ['eldritch-blast', ...ok.map(s => s.id)].filter((x, i, a) => ok.some(s => s.id === x) && a.indexOf(x) === i), opts: ok.map(spellOpt) }) }
        if (p === 'lessons-of-the-first-ones') feat('inv:lessons', l, 'Lessons of the First Ones', 'One starting feat.', ['origin'], ['alert', 'skilled'])
        if (p === 'pact-of-the-tome') tome(l)
      }
    }
    if (levelsOf(c, `${c.classId}_ability-score-improvement`).includes(l)) feat(`asi:${l}`, l, 'Better abilities, or a feat', 'Raising your main ability is the safe pick until it reaches 20.', ['general', 'origin', 'dragonmark'], ['ability-score-improvement'])
    if (l === 19) feat('asi:19', 19, 'Your Epic Boon', 'A power for the end of the campaign.', ['epic-boon'], [meta.cast && !['paladin', 'ranger'].includes(c.classId) ? 'boon-of-spell-recall' : 'boon-of-combat-prowess'])
  }
  return out
}
function skillSetFull(c: Character, except: string) {
  return { prof: skillSet(c, except), expert: expertSet(c, except) }
}
export type Status = 'done' | 'todo'
/** Has this question been answered, and is the answer still allowed? */
export function status(c: Character, q: Choice): Status {
  const p = got(c, q.key)
  if (q.kind === 'write') return q.optional || (c.notes[q.key] ?? []).some(n => n.name.trim()) ? 'done' : 'todo'
  if (q.kind === 'bump') {
    const total = p.length === q.count || (q.optional && p.length <= q.count)
    return total && p.every(a => q.opts.some(o => o.id === a) && p.filter(x => x === a).length <= q.cap!) ? 'done' : 'todo'
  }
  if (q.optional && !p.length) return 'done'
  const ok = p.filter(i => q.opts.some(o => o.id === i && !o.off)).length, able = q.opts.filter(o => !o.off).length
  return ok === p.length && ok >= Math.min(q.count, able) && ok <= q.count ? 'done' : 'todo'
}
export const suggest = (q: Choice): string[] => q.kind === 'bump' ? q.rec : q.rec.filter(r => q.opts.some(o => o.id === r && !o.off)).slice(0, q.count)
/** Answer everything still open with our suggestions. Follow-up questions appear as answers go in, so repeat until none are left. */
export function autofill(c: Character, only?: (q: Choice) => boolean): Character {
  let n = c, all = choices(c)
  for (let i = 0; i < 400; i++) {
    const q = all.find(q => status(n, q) === 'todo' && q.kind !== 'write' && (!only || only(q)))
    if (!q) return n
    const s = suggest(q)
    n = { ...n, picks: { ...n.picks, [q.key]: s } }
    all = choices(n)
    if (status(n, all.find(x => x.key === q.key)!) === 'todo') return n
  }
  return n
}
/** Drop answers that no longer belong to any question, such as wizard spells after switching class. */
export function prune(c: Character): Character {
  let n = tidyGear(c)
  for (let i = 0; i < 6; i++) {
    const qs = new Map(choices(n).map(q => [q.key, q])), picks: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(n.picks)) { const q = qs.get(k); if (k.startsWith('dm:')) picks[k] = v; else if (q) picks[k] = q.kind === 'bump' ? v.filter(a => q.opts.some(o => o.id === a)) : v.filter(a => q.opts.some(o => o.id === a && !o.off)) }
    if (JSON.stringify(picks) === JSON.stringify(n.picks)) return n
    n = { ...n, picks }
  }
  return n
}
export type { Scored }
export const armorName = (id: string) => ARMOR.get(id)?.name ?? WEAPON.get(id)?.name ?? id
export const featName = (id: string) => FEAT.get(id)?.name ?? id
