// The printed character sheet, on US Letter. Page one is what you need during a turn. The pages after it hold every power and
// spell, each in a box as tall as its own text, and the last page is gear and notes.
import type { Character } from '../../rules/character'
import { got, spellLine } from '../../rules/choices'
import { ARMOR, D, SPELL, WEAPON } from '../../rules/data'
import { abilities, armorClass, attacks, bgName, casting, className, equipped, features, gearIds, hitPoints, initiative, mod, packItems, packs, prof, readySpells, resources, save, sign, skill, slots, speciesName, speed, spellbook, spellFor, subName, type Attack, type Ready } from '../../rules/engine'
import { ABILITIES, SKILLS, abName } from '../../rules/meta'
import { ACCENT, BODY, FAINT, INK, PAGE, Pdf, QUIET, RULE, SMALL, tall, type Column, type Strip } from './pdf'

/** full: the whole rules text. short: one line for each power and spell. */
export type Detail = 'full' | 'short'
const GAP = 12, PAD = 7, INNER = PAGE.w - PAGE.side * 2, COL = (INNER - GAP) / 2, FLOOR = PAGE.h - PAGE.bottom
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1)
const CREDIT = 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'

/** Fills columns top to bottom, left to right, adding pages as it goes. */
class Flow {
  col: Column = { x: 0, y: 0, w: COL, bottom: 0 }
  private side = 1
  private from = 0
  constructor(private p: Pdf, private name: string) {}
  next() {
    if (this.side === 1) {
      this.p.doc.addPage(); this.side = 0; this.from = PAGE.top + 27
      this.p.text(this.name, PAGE.side, PAGE.top + 10, { f: 'title', size: 13, color: ACCENT }); this.p.line(PAGE.side, PAGE.top + 17, PAGE.w - PAGE.side, PAGE.top + 17, ACCENT, 1)
    } else this.side = 1
    this.col = { x: PAGE.side + this.side * (COL + GAP), y: this.from, w: COL, bottom: FLOOR }
  }
  page() { this.side = 1; this.next() }
  /** Starts both columns of this page below something already drawn across it. */
  under(y: number) { if (FLOOR - y < 120) this.page(); else this.col.y = this.from = y + 6 }
  get room() { return this.col.bottom - this.col.y }
  heading(t: string, need = 90) {
    if (this.room < need) this.next()
    else if (this.col.y > this.from + 3) this.col.y += 6
    const c = this.col; this.p.placed.push({ heading: true, page: this.p.doc.getNumberOfPages(), x: c.x }); this.p.text(t, c.x, c.y + 14, { f: 'title', size: 16, color: ACCENT }); c.y += 21
  }
  private waiting = ''
  /** A heading that is only drawn along with the box after it, so it never sits alone at the foot of a column. */
  headed(t: string) { this.waiting = t }
  private get lead() { return this.waiting ? 21 + (this.col.y > this.from + 3 ? 6 : 0) : 0 }
  box(title: string, tag: string, strips: Strip[]) {
    if (!this.col.bottom) this.next()     // the very first box opens the first page
    let left = strips, more = false; this.p.titles.push(title)
    do {
      const c = this.col, head = this.p.strips(more ? `${title}, continued` : title, c.w - PAD * 2 - (tag ? this.p.width(this.p.clean(tag), 'body', SMALL) + 10 : 0), { f: 'bold', size: 11.5 }), top = tall(head) + 2, spare = PAD * 2 - 1 + top
      let n = left.length
      const room = c.bottom - c.y - this.lead
      if (tall(left) + spare > room) {
        n = tall(left) + spare < 170 ? 0 : fit(left, room - spare)     // short boxes move on whole, long ones split
        if (!n) { if (c.y <= this.from + 24) n = 1; else { this.next(); continue } }
      }
      if (this.waiting) { this.heading(this.waiting, 0); this.waiting = '' }
      this.p.placed.push({ heading: false, page: this.p.doc.getNumberOfPages(), x: c.x })
      const part = left.slice(0, n), h = tall(part) + spare
      let y = c.y + PAD - 1
      for (const s of head) { s.draw(c.x + PAD, y); y += s.h }
      if (tag) this.p.text(tag, c.x + c.w - PAD, c.y + PAD + 9.5, { size: SMALL, color: QUIET, align: 'right' })
      y += 2; for (const s of part) { s.draw(c.x + PAD, y); y += s.h }
      this.p.box(c.x, c.y, c.w, h); c.y += h + 6
      left = left.slice(n); more = true
      if (left.length) this.next()
    } while (left.length)
  }
  get lastOnPage() { return this.side === 1 }
}
/** How many strips fit, without leaving a stray line on either side of the break. */
export function fit(s: Strip[], room: number): number {
  let n = 0, h = 0
  while (n < s.length && h + s[n].h <= room) h += s[n++].h
  if (n === s.length) return n
  n = Math.min(n, s.length - 2)
  while (n > 0 && s[n - 1].keep) n--
  return n < 3 ? 0 : n
}
function writing(p: Pdf, c: Column, label: string) { p.text(label, c.x, c.y + 9, { f: 'bold', size: BODY }); p.grid(c.x, c.y + 14, c.w, c.bottom - c.y - 14); c.y = c.bottom }

export function printSheet(c: Character, detail: Detail = 'full'): Pdf {
  const p = new Pdf(), flow = new Flow(p, c.name || 'Character'), who = [`Level ${c.level}`, speciesName(c), className(c)].join(' ') + (subName(c) ? `, ${subName(c)}` : '')
  p.doc.setProperties({ title: `${c.name || 'Character'}, level ${c.level}` })
  front(p, c, who, flow)
  powers(p, c, flow, detail)
  magic(p, c, flow, detail)
  gear(p, c, flow)
  const n = p.doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) { p.doc.setPage(i); p.text(`Page ${i} of ${n}`, PAGE.w - PAGE.side, PAGE.h - 24, { size: SMALL, color: QUIET, align: 'right' }); if (i > 1) p.text(who, PAGE.w - PAGE.side, PAGE.top + 10, { size: SMALL, color: QUIET, align: 'right' }) }
  return p
}

// ---------------------------------------------------------------- page one
function front(p: Pdf, c: Character, who: string, flow: Flow) {
  const L = PAGE.side, R = PAGE.w - PAGE.side, k = casting(c)
  let size = 27; const name = c.name || 'Character'
  while (size > 16 && p.width(p.clean(name, 'title'), 'title', size) > INNER) size--
  p.text(name, L, 58, { f: 'title', size, color: ACCENT }); p.text(`${who}. ${bgName(c)} background.`, L, 75, { size: 11.5 })
  p.line(L, 82, R, 82, ACCENT, 1.5)
  // Numbers across the top, with room to write the ones that change.
  const top = 92, h = 66, hp = hitPoints(c).value, cell = (x: number, w: number, label: string, value: string) => { p.box(x, top, w, h, INK, 1); p.text(value, x + w / 2, top + 34, { f: 'bold', size: 25, align: 'center' }); label.split('|').forEach((t, i, a) => p.text(t, x + w / 2, top + (a.length > 1 ? 49 : 54) + i * 10.5, { size: SMALL, align: 'center' })) }
  p.grid(L, top, 144, h); p.box(L, top, 144, h, INK, 1); label(p, 'Hit points now', L + 5, top + 11); label(p, `of ${hp}`, L + 139, top + h - 6, 'right', 15)
  p.grid(L + 150, top, 60, h); label(p, 'Temporary', L + 155, top + 11)
  const cells: [string, string][] = [['Armor Class', `${armorClass(c).value}`], ['Initiative', sign(initiative(c).value)], ['Speed in feet', `${speed(c).value}`], ['Proficiency|bonus', sign(prof(c.level))], ...(k ? [['Spell save DC|', `${k.dc.value}`] as [string, string]] : [])]
  const w = (INNER - 216 - 5 * (cells.length - 1)) / cells.length
  cells.forEach(([l, v], i) => { const words = l.split('|').filter(Boolean); cell(L + 216 + i * (w + 5), w, words.length === 1 && p.width(l, 'body', SMALL) > w - 6 ? l.replace('|', '').replace(/ (?=\S+$)/, '|') : words.join('|'), v) })

  // Left: abilities, each with its save and skills.
  const lw = 178, ab = abilities(c), row = 13.4; let y = 170
  const line = (n: string, s: { value: number; note?: string; trained: boolean; expert?: boolean }, x: number, right: number, strong = false) => {
    p.dot(x + 4, y + 7, 3, s.trained); if (s.expert) p.dot(x + 4, y + 7, 5)
    p.text(n, x + 13, y + 10.4, { f: strong ? 'bold' : 'body' }); p.text(sign(s.value), right, y + 10.4, { f: 'bold', align: 'right' })
    const lean = /disadvantage/i.test(s.note ?? '') ? 'disadv.' : /advantage/i.test(s.note ?? '') ? 'adv.' : ''
    if (lean) p.text(lean, right - 21, y + 10.4, { f: 'italic', size: SMALL, color: QUIET, align: 'right' }); y += row
  }
  for (const a of ABILITIES) {
    const mine = Object.keys(SKILLS).filter(s => SKILLS[s][1] === a.id), from = y, bh = Math.max(44, 19 + row * (mine.length + 1))
    p.text(sign(mod(ab[a.id].value)), L + 21, y + 24, { f: 'bold', size: 20, align: 'center' }); p.text(`Score ${ab[a.id].value}`, L + 21, y + 37, { size: SMALL, align: 'center' })
    p.text(a.name, L + 47, y + 13.5, { f: 'title', size: 12.5, color: ACCENT }); y += 17
    line('Save', save(c, a.id), L + 47, L + lw - 6, true); for (const s of mine) line(SKILLS[s][0], skill(c, s), L + 47, L + lw - 6)
    p.box(L, from, lw, bh); p.line(L + 42, from, L + 42, from + bh, FAINT); y = from + bh + 4
  }
  p.dot(L + 4, y + 7, 3, true); p.text('proficient', L + 12, y + 10, { size: SMALL }); p.dot(L + 72, y + 7, 3, true); p.dot(L + 72, y + 7, 5); p.text('expertise', L + 81, y + 10, { size: SMALL }); y += 18
  p.text('Passive Perception', L, y + 10, { f: 'bold' }); p.text(`${10 + skill(c, 'perception').value}`, L + lw - 6, y + 10, { f: 'bold', align: 'right' }); y += 17
  const track = (t: string, n: number, square = false) => { p.text(t, L, y + 10); for (let i = 0; i < n; i++) { const x = L + lw - 10 - (n - 1 - i) * 14; if (square) p.box(x - 4.5, y + 2, 9, 9, INK, .9); else p.dot(x, y + 6.5, 4.5) } y += 16 }
  p.text(`Hit dice spent, of ${c.level}d${D.classes[c.classId].die}`, L, y + 10); p.line(L + lw - 40, y + 12, L + lw - 6, y + 12); y += 16
  track('Death saves passed', 3); track('Death saves failed', 3); track('Heroic Inspiration', 1, true)

  // Right: attacks, limited uses, and what each part of a turn can do. Type never shrinks: when it is tight, descriptions go first, since the later pages have them.
  const x = L + lw + GAP, rw = R - x, room = FLOOR - 170
  type Show = { note: boolean; what: boolean; lines: boolean; anyone: boolean }
  type Part = { title: string; strips: Strip[] }
  const build = ({ note, what, lines, anyone }: Show): Part[] => {
    const on = attacks(c), stowed = attacks({ ...c, gear: { ...c.gear, equipped: gearIds(c).map(id => ({ id })) } }).filter(a => WEAPON.has(a.id) && !on.some(o => o.id === a.id))
    const list = [{ title: 'Attacks', strips: [...on, ...stowed].flatMap(a => attackRow(p, a, rw, note)) }], uses = resources(c)
    if (uses.length || slots(c).length) list.push({ title: 'Limited uses', strips: [...slotRows(p, c, rw), ...uses.flatMap(r => useRow(p, r, rw, what, !note))] })
    const turn = onTurn(p, c, rw, lines); if (turn.length) list.push({ title: 'On your turn', strips: turn })
    if (anyone) list.push({ title: 'Anyone can also', strips: p.strips('**Action:** Attack, Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study or Utilize. **Reaction:** an Opportunity Attack when an enemy leaves your reach.', rw) })
    return list
  }
  const total = (l: Part[]) => l.reduce((a, s) => a + 27 + tall(s.strips), 0)
  let parts: Part[] = []
  for (const [note, what, lines, anyone] of [[1, 1, 1, 1], [1, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]].map(l => l.map(Boolean))) { parts = build({ note, what, lines, anyone }); if (total(parts) <= room) break }
  let ry = 170; const later: Part[] = []
  for (const s of parts) {
    if (later.length) { later.push(s); continue }
    const all = tall(s.strips) + 21 <= FLOOR - ry, n = all ? s.strips.length : fit(s.strips, FLOOR - ry - 21)
    if (!n) { later.push(s); continue }
    p.text(s.title, x, ry + 13, { f: 'title', size: 16, color: ACCENT }); p.line(x, ry + 18, R, ry + 18, RULE); ry += 21
    for (const t of s.strips.slice(0, n)) { t.draw(x, ry); ry += t.h } ry += 6
    if (!all) later.push({ title: `${s.title}, continued`, strips: s.strips.slice(n) })
  }
  if (!later.length && FLOOR - ry > 60) writing(p, { x, y: ry, w: rw, bottom: FLOOR }, 'Notes, conditions and effects')
  // Only a very busy character gets here. The rest opens the next page at the same size and width.
  if (later.length) { p.spilled = true; flow.page(); let y2 = flow.col.y; for (const s of later) { p.text(s.title, L, y2 + 13, { f: 'title', size: 16, color: ACCENT }); y2 += 21; for (const t of s.strips) { if (y2 + t.h > FLOOR) { flow.page(); y2 = flow.col.y } t.draw(L, y2); y2 += t.h } y2 += 6 } flow.under(y2) }
}
const label = (p: Pdf, t: string, x: number, y: number, align: 'left' | 'right' = 'left', size = SMALL) => p.text(t, x, y, { size, align, f: size > SMALL ? 'bold' : 'body' })
const stack = (l: Strip[], after = 0): Strip => ({ h: tall(l) + after, draw: (x, y) => { for (const s of l) { s.draw(x, y); y += s.h } } })
function attackRow(p: Pdf, a: Attack, w: number, notes: boolean): Strip[] {
  const hit = a.hit ? `${sign(a.hit.value)} to hit` : a.dc!, hw = p.width(p.clean(hit), 'bold', BODY), body = [...p.strips(`**${a.name}** ${a.dmg}${notes ? '' : `, ${a.range}${a.mastery ? `, ${a.mastery} mastery` : ''}`}`, w - hw - 12)], first = body[0].draw
  body[0].draw = (x, y) => { first(x, y); p.text(hit, x + w, y + BODY * .95, { f: 'bold', align: 'right' }) }
  if (notes) body.push(...p.strips([cap(a.range), a.mastery && `${a.mastery} mastery`, a.note].filter(Boolean).join('. '), w, { size: SMALL, color: QUIET }))
  return [stack(body, 4)]
}
function useRow(p: Pdf, r: { name: string; max: number; back: string; what: string }, w: number, what: boolean, tight: boolean): Strip[] {
  const pips = r.max <= 20, per = 10, rows = pips ? Math.ceil(r.max / per) : 1, pw = pips ? Math.min(r.max, per) * 13 : 76
  const body = tight ? p.strips(`**${r.name}**, ${r.back.toLowerCase()}`, w - pw - 12) : [...p.strips(`**${r.name}**`, w - pw - 12), ...p.strips(r.back + '.', w - pw - 12, { size: SMALL, color: QUIET })], first = body[0].draw
  body[0].draw = (x, y) => { first(x, y); if (pips) for (let i = 0; i < r.max; i++) p.dot(x + w - 6 - (Math.min(r.max, per) - 1 - i % per) * 13, y + 7 + Math.floor(i / per) * 13, 4.6); else { p.line(x + w - pw, y + 12, x + w - 34, y + 12, INK); p.text(`of ${r.max}`, x + w, y + 10, { f: 'bold', align: 'right' }) } }
  const strip = stack(body); strip.h = Math.max(strip.h, rows * 13 + 1)
  return [stack([strip, ...(what && r.what ? p.strips(short(r.what, 1), w) : [])], 4)]
}
function slotRows(p: Pdf, c: Character, w: number): Strip[] {
  const l = slots(c), half = Math.ceil(l.length / 2), out: Strip[] = []
  for (let i = 0; i < half; i++) out.push({ h: i === half - 1 ? 21 : 15, keep: true, draw: (x, y) => [l[i], l[i + half]].forEach((s, side) => { if (!s) return; const at = x + side * w / 2; p.text(`Level ${s.lv} slots`, at, y + 10, { f: 'bold' }); for (let n = 0; n < s.n; n++) p.dot(at + 80 + n * 13, y + 7, 4.6) }) })
  return out
}
const PARTS = [['action', 'Action'], ['bonus', 'Bonus action'], ['reaction', 'Reaction']] as const
function onTurn(p: Pdf, c: Character, w: number, lines: boolean): Strip[] {
  const f = features(c), sp = readySpells(c).map(r => SPELL.get(r.id)!), out: Strip[] = []
  for (const [when, n] of PARTS) {
    const mine = f.filter(x => x.when === when), cast = sp.filter(s => when !== 'action' && s.time.startsWith(when)).map(s => s.name)
    if (!mine.length && !cast.length) continue
    if (lines && mine.length) { out.push(...p.strips(n, w, { f: 'title', size: 12, color: ACCENT }).map(s => ({ ...s, keep: true }))); for (const x of mine) out.push(stack(p.strips(`**${x.name}.** ${x.line.replace(/^(Bonus action|Reaction|Action)[:.] /i, '').replace(/^./, a => a.toUpperCase())}`, w), 2)) }
    else if (mine.length) out.push(...p.strips(`**${n}:** ${mine.map(x => x.name).join(', ')}`, w, { after: 3 }))
    if (cast.length) out.push(...p.strips(`**${n} spells:** ${cast.join(', ')}`, w, { after: 3 }))
  }
  const rest = f.filter(x => x.when === 'always').map(x => x.name)
  if (rest.length) out.push(...p.strips(`**Always on, or part of something else:** ${rest.join(', ')}`, w, { after: 3 }))
  return out
}

// ---------------------------------------------------------------- powers and spells
function powers(p: Pdf, c: Character, flow: Flow, detail: Detail) {
  const f = features(c), body = COL - PAD * 2
  for (const [when, title] of [...PARTS.map(([w, n]) => [w, w === 'action' ? 'Powers that use your action' : `${n} powers`]), ['always', 'Always on, or part of something else']]) {
    const mine = f.filter(x => x.when === when); if (!mine.length) continue
    flow.headed(title)
    for (const x of mine) flow.box(x.name, x.from, detail === 'full' && x.text ? p.rules(x.text, body) : p.strips(x.line, body))
  }
}
function magic(p: Pdf, c: Character, flow: Flow, detail: Detail) {
  const l = readySpells(c), k = casting(c), body = COL - PAD * 2; if (!l.length) return
  flow.headed('Spells')
  if (k) flow.box('Casting', '', p.strips(`Spell attacks **${sign(k.hit.value)}**. Enemies save against **${k.dc.value}**. Spellcasting modifier **${sign(k.mod)}** (${abName(k.ab)}).${slots(c).length ? ' Cross off spell slots on page 1.' : ''}`, body))
  const card = (r: Ready) => {
    const x = spellFor(c, r.id), w = casting(c, r.ab), free = r.free === 'will' ? 'at will' : r.free ? `${r.free} free a ${r.from === 'Signature Spells' ? 'rest' : 'day'}` : ''
    const own = w && k && r.ab !== k.ab && (x.atk || x.save) ? ` ${x.atk ? `Attack ${sign(w.hit.value)}` : `DC ${w.dc.value}`} from ${r.from}.` : !k && w && (x.atk || x.save) ? ` ${x.atk ? `Attack ${sign(w.hit.value)}` : `DC ${w.dc.value}`}.` : ''
    const meta = `${x.time === 'action' ? 'Action, ' : ''}${spellLine(x).replace(/, Concentration/, '')}. ${x.conc ? `Concentration, ${x.dur}` : x.dur === 'instantaneous' ? 'Instant' : `Lasts ${x.dur}`}. ${(x.comp.split('').join(', ') || 'No components')}${x.mat ? ` (${x.mat.replace(/\.$/, '')})` : ''}.${own}`
    const text = x.text + (x.up ? `\n**With a higher ${x.lv ? 'slot' : 'level'}.** ${x.up}` : '')
    flow.box(x.name, free || (r.from === className(c) ? '' : r.from), [...p.strips(cap(meta), body, { f: 'italic', after: 3 }), ...(detail === 'full' ? p.rules(text, body) : p.strips(short(x.text), body))])
  }
  for (const lv of [...new Set(l.map(r => SPELL.get(r.id)!.lv))]) { flow.headed(lv ? `Level ${lv} spells` : 'Cantrips'); l.filter(r => SPELL.get(r.id)!.lv === lv).forEach(card) }
  const book = [...spellbook(c)].filter(i => !l.some(r => r.id === i)).map(i => SPELL.get(i)!).sort((a, b) => a.lv - b.lv || a.name.localeCompare(b.name))
  if (book.length) { flow.headed('In your book, not prepared'); flow.box('Swap these in after a long rest', '', book.flatMap(x => p.strips(`**${x.name}** (${x.lv}) ${spellLine(x)}`, body, { after: 2 }))) }
}
/** Whole sentences from the start of the rules, enough to recognise the spell. The dots say that there is more in the book. */
export function short(t: string, enough = 110) {
  const all = t.replace(/\*+/g, '').replace(/\s+/g, ' ').trim(), bits = all.match(/.+?[.!?](?=\s|$)\s*/g) ?? [all]; let out = ''
  for (const b of bits) { if (out.length >= enough || (out && out.length + b.length > 260)) break; out += b }
  return out.trim() + (out.trim().length < all.length ? ' …' : '')
}

// ---------------------------------------------------------------- gear
function gear(p: Pdf, c: Character, flow: Flow) {
  const on = equipped(c), nameOf = (id?: string) => ARMOR.get(id ?? '')?.name ?? WEAPON.get(id ?? '')?.name ?? '', worn = on.map(w => ({ name: (w.name || nameOf(w.id)) + (w.bonus && !/\+\d/.test(w.name ?? '') ? ` +${w.bonus}` : ''), base: nameOf(w.id) }))
  const owned = [...new Set([...packs(c).flatMap(x => x ? packItems(x) : []), ...c.gear.extra.map(nameOf)])].filter(n => n && !worn.some(w => w.base === n)).map(cap)
  const items = [...worn.map(w => ({ n: w.name, tag: 'equipped' })), ...owned.map(n => ({ n, tag: '' }))]
  flow.heading('Gear', 300)     // straight after the last power when there is room, to save a page
  const c0 = flow.col, foot = 46, row = (n: string, tag: string) => { const col = flow.col, s = p.strips(n, col.w - 66), h = Math.max(20, tall(s) + 7); if (col.y + h > col.bottom - foot) { flow.next(); return row2(n, tag) } return row2(n, tag) }
  const row2 = (n: string, tag: string) => { p.placed.push({ heading: false, page: p.doc.getNumberOfPages(), x: flow.col.x }); const col = flow.col, s = p.strips(n, col.w - 66), h = Math.max(20, tall(s) + 7); let y = col.y + h - tall(s) - 3; for (const t of s) { t.draw(col.x + 2, y); y += t.h } if (tag) p.text(tag, col.x + col.w - 2, col.y + h - 6, { size: SMALL, color: QUIET, align: 'right' }); col.y += h; p.line(col.x, col.y, col.x + col.w, col.y, RULE, .5) }
  for (const i of items) row(i.n, i.tag)
  while (flow.col === c0 && c0.y + 20 <= c0.bottom - foot) row2('', '')
  if (flow.col === c0) flow.next()
  // The other column: what gets rewritten most, then background, then writing space.
  let col = flow.col; if (col.bottom - col.y < 330) { flow.next(); col = flow.col }
  p.text('Coins', col.x, col.y + 14, { f: 'title', size: 16, color: ACCENT }); col.y += 21
  const cw = (col.w - 16) / 5; ['Copper', 'Silver', 'Electrum', 'Gold', 'Platinum'].forEach((n, i) => { const x = col.x + i * (cw + 4); p.grid(x, col.y, cw, 42); p.text(n, x + cw / 2, col.y + 53, { size: SMALL, align: 'center' }) }); col.y += 64
  p.text('Attuned magic items, 3 at most', col.x, col.y + 10, { f: 'bold' }); for (let i = 1; i <= 3; i++) p.line(col.x, col.y + 12 + i * 20, col.x + col.w, col.y + 12 + i * 20, RULE, .5); col.y += 82
  const bg = D.backgrounds.find(b => b.id === c.background), langs = ['Common', ...got(c, 'languages'), ...got(c, 'languages:2'), ...(c.classId === 'rogue' ? ["Thieves' Cant"] : []), ...(c.classId === 'druid' ? ['Druidic'] : [])]
  const tools = [bg?.tool, ...got(c, 'tools'), ...got(c, 'tools:war'), c.classId === 'rogue' && bg?.id !== 'criminal' && "Thieves' Tools", c.classId === 'druid' && 'Herbalism Kit'].filter(Boolean)
  flow.box('Background and training', '', [...p.strips(`**Background:** ${bgName(c)}`, col.w - PAD * 2, { after: 2 }), ...p.strips(`**Languages:** ${langs.map(x => cap(String(x))).join(', ')}`, col.w - PAD * 2, { after: 2 }), ...(tools.length ? p.strips(`**Tools:** ${tools.join(', ')}`, col.w - PAD * 2) : [])])
  const write = (t: string) => writing(p, { ...flow.col, y: flow.col.y + 2, bottom: flow.col.bottom - foot + 6 }, t)
  write('Story, allies and notes'); if (!flow.lastOnPage) { flow.next(); write('More notes') }
  let y = FLOOR - foot + 14; for (const s of p.strips(CREDIT, INNER, { size: SMALL, color: QUIET })) { s.draw(PAGE.side, y); y += s.h }
}
