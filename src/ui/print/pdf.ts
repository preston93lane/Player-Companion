// A small page-setting kit on top of jsPDF. Text is wrapped at a fixed size and boxes take the height the text needs,
// so nothing is ever shrunk to fit: a box that runs out of paper carries on in the next column.
import { jsPDF } from 'jspdf'
import body from './fonts/body.ttf?inline'
import bold from './fonts/bold.ttf?inline'
import italic from './fonts/italic.ttf?inline'
import title from './fonts/title.ttf?inline'

export type Face = 'body' | 'bold' | 'italic' | 'title'
export const FONTS: Record<Face, string> = { body, bold, italic, title }
/** The smallest type anywhere on the paper, in points. Rules text is BODY. */
export const SMALL = 9, BODY = 10
export const PAGE = { w: 612, h: 792, side: 36, top: 36, bottom: 40 }
export const INK = '#1c1417', QUIET = '#5c4b52', RULE = '#a5949a', FAINT = '#ddd4d7', ACCENT = '#6d1a29'
const LEAD = 1.27

type Run = { t: string; f: Face }
/** One unbreakable strip of a box: usually a line of text. */
export type Strip = { h: number; draw: (x: number, y: number) => void; keep?: boolean }
export type Column = { x: number; y: number; w: number; bottom: number }

export class Pdf {
  doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true })
  /** What was printed, so tests can check that nothing is tiny or off the paper. */
  sizes = new Set<number>()
  titles: string[] = []
  spilled = false
  placed: { heading: boolean; page: number; x: number }[] = []
  edge = { left: PAGE.w, right: 0, bottom: 0 }
  private widths = new Map<string, number>()
  private glyphs = {} as Record<Face, Record<number, number>>
  constructor() {
    for (const [f, data] of Object.entries(FONTS)) {
      this.doc.addFileToVFS(f + '.ttf', data.slice(data.indexOf(',') + 1)); this.doc.addFont(f + '.ttf', f, 'normal'); this.doc.setFont(f)
      this.glyphs[f as Face] = (this.doc.getFont() as unknown as { metadata: { cmap: { unicode: { codeMap: Record<number, number> } } } }).metadata.cmap.unicode.codeMap
    }
  }
  /** Swaps letters the font can't draw for ones it can, so a name is never printed as empty boxes. */
  clean(s: string, f: Face = 'body') {
    const has = (ch: string) => !!this.glyphs[f][ch.codePointAt(0)!]
    return [...s.normalize('NFC').replace(/\s+/g, ' ')].map(ch => has(ch) ? ch : [...ch.normalize('NFKD')].filter(has).join('')).join('')
  }
  width(s: string, f: Face, size: number) {
    const k = f + s; let w = this.widths.get(k)
    if (w === undefined) { this.doc.setFont(f); this.doc.setFontSize(100); this.widths.set(k, w = this.doc.getTextWidth(s) / 100) }
    return w * size
  }
  text(s: string, x: number, y: number, o: { f?: Face; size?: number; color?: string; align?: 'left' | 'right' | 'center' } = {}) {
    const { f = 'body', size = BODY, color = INK, align = 'left' } = o, t = this.clean(s, f)
    if (!t) return
    const at = x - (align === 'left' ? 0 : this.width(t, f, size) / (align === 'right' ? 1 : 2))     // measuring changes the font, so it comes first
    this.sizes.add(size); this.edge = { left: Math.min(this.edge.left, at), right: Math.max(this.edge.right, at + this.width(t, f, size)), bottom: Math.max(this.edge.bottom, y) }
    this.doc.setFont(f); this.doc.setFontSize(size); this.doc.setTextColor(color); this.doc.text(t, at, y)
  }
  line(x1: number, y1: number, x2: number, y2: number, color = RULE, w = .75) { this.doc.setDrawColor(color); this.doc.setLineWidth(w); this.doc.line(x1, y1, x2, y2) }
  box(x: number, y: number, w: number, h: number, color = RULE, lw = .75) { this.doc.setDrawColor(color); this.doc.setLineWidth(lw); this.doc.rect(x, y, w, h) }
  /** Squared paper, like a battle map. It always means "write here". */
  grid(x: number, y: number, w: number, h: number) {
    this.doc.setDrawColor(FAINT); this.doc.setLineWidth(.4)
    for (let i = 12; i < w - 2; i += 12) this.doc.line(x + i, y, x + i, y + h)
    for (let i = 12; i < h - 2; i += 12) this.doc.line(x, y + i, x + w, y + i)
    this.box(x, y, w, h)
  }
  dot(x: number, y: number, r: number, fill = false, color = INK) { this.doc.setDrawColor(color); this.doc.setFillColor(color); this.doc.setLineWidth(.9); this.doc.circle(x, y, r, fill ? 'FD' : 'S') }

  runs(t: string, f: Face = 'body'): Run[] {
    return t.split(/(\*\*\*.+?\*\*\*|\*\*.+?\*\*|\*[^*\s][^*]*\*|(?<!\w)_[^_\s][^_]*_(?!\w))/g).filter(Boolean).flatMap((p): Run[] =>
      p.startsWith('***') && p.length > 6 ? [{ t: p.slice(3, -3), f: 'bold' }] : p.startsWith('**') && p.length > 4 ? [{ t: p.slice(2, -2).replace(/^_(.*)_$/, '$1'), f: 'bold' }] : /^([*_]).+\1$/.test(p) ? [{ t: p.slice(1, -1), f: 'italic' }] : [{ t: p, f }])
  }
  wrap(runs: Run[], w: number, size: number): Run[][] {
    const lines: Run[][] = [[]]; let at = 0
    const put = (t: string, f: Face) => { const l = lines[lines.length - 1], last = l[l.length - 1]; if (last?.f === f) last.t += t; else l.push({ t, f }); at += this.width(t, f, size) }
    const next = () => { lines.push([]); at = 0 }
    // Runs can meet in the middle of a word ("**Rage**,"), so words are gathered across them first.
    const words: Run[][] = [[]]
    for (const r of runs) this.clean(r.t, r.f).split(/( )/).forEach(p => { if (p === ' ') words.push([]); else if (p) words[words.length - 1].push({ t: p, f: r.f }) })
    for (const word of words.filter(x => x.length)) {
      const len = word.reduce((n, r) => n + this.width(r.t, r.f, size), 0), gap = this.width(' ', word[0].f, size)
      if (at && at + gap + len > w) next()
      if (at) put(' ', word[0].f)
      for (const r of word) if (len <= w) put(r.t, r.f); else for (const ch of r.t) { if (at + this.width(ch, r.f, size) > w) next(); put(ch, r.f) }
    }
    return lines.filter(l => l.length)
  }
  strips(t: string, w: number, o: { f?: Face; size?: number; color?: string; indent?: number; after?: number } = {}): Strip[] {
    const { f = 'body', size = BODY, color = INK, indent = 0, after = 0 } = o, ls = this.wrap(this.runs(t, f), w - indent, size)
    return ls.map((l, i) => ({ h: size * LEAD + (i === ls.length - 1 ? after : 0), draw: (x, y) => { let at = x + indent; for (const r of l) { this.text(r.t, at, y + size * .95, { f: r.f, size, color }); at += this.width(r.t, r.f, size) } } }))
  }
  /** Rules text: paragraphs, bullet lists and small tables. */
  rules(text: string, w: number): Strip[] {
    const out: Strip[] = []; let rows: string[][] = []
    const table = () => {
      if (!rows.length) return
      const n = Math.max(...rows.map(r => r.length)), want = Array.from({ length: n }, (_, i) => Math.max(...rows.map(r => this.runs(r[i] ?? '').reduce((a, x) => a + this.width(this.clean(x.t, 'bold'), 'bold', BODY), 0))) + 8)
      const total = want.reduce((a, b) => a + b, 0)
      if (total > w) {     // narrow columns keep their width, wide ones share the rest
        const fair = w / n, thin = want.map(x => x <= fair), left = w - want.reduce((a, x, i) => a + (thin[i] ? x : 0), 0), wide = want.reduce((a, x, i) => a + (thin[i] ? 0 : x), 0)
        want.forEach((x, i) => { if (!thin[i]) want[i] = left * x / wide })
      }
      rows.forEach((r, k) => {
        const cells = r.map((t, i) => this.strips(t, want[i] - 8, { f: k ? 'body' : 'bold' })), h = Math.max(...cells.map(c => c.reduce((a, s) => a + s.h, 0))) + 4
        out.push({ h: h + (k === rows.length - 1 ? 4 : 0), keep: k === 0, draw: (x, y) => { let cx = x; cells.forEach((c, i) => { let cy = y + 1; for (const s of c) { s.draw(cx, cy); cy += s.h } cx += want[i] }); this.line(x, y + h - 1, x + w, y + h - 1, k ? FAINT : RULE, .5) } })
      }); rows = []
    }
    for (const raw of text.split('\n')) {
      const l = raw.trim()
      if (l.startsWith('|')) { const r = l.replace(/^\||\|$/g, '').split('|').map(s => s.trim()); if (!r.every(x => /^:?-+:?$/.test(x))) rows.push(r); continue }
      table(); if (!l) continue
      if (/^[-*•] /.test(l)) { const s = this.strips(l.slice(2), w, { indent: 9, after: 2 }); if (s[0]) { const d = s[0].draw; s[0].draw = (x, y) => { this.dot(x + 3, y + 6.2, 1.1, true); d(x, y) } } out.push(...s) }
      else { const head = /^(#+ |Table: )/.test(l), s = this.strips(l.replace(/^#+ /, '').replace(/^Table: /, ''), w, { f: head ? 'bold' : 'body', after: head ? 1 : 4 }); if (head) s.forEach(x => { x.keep = true }); out.push(...s) }
    }
    table(); return out
  }
}
export const tall = (s: Strip[]) => s.reduce((a, x) => a + x.h, 0)
