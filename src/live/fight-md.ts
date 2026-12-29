import { unmask } from './items'
import type { FightLine, LogData, State } from './types'

/** Names and rolls can hold characters that Markdown would read as formatting. */
const md = (t: string) => t.replace(/[\\`*_[\]<>|~#]/g, '\\$&').replace(/\s+/g, ' ').trim()
const two = (n: number) => String(n).padStart(2, '0')
const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`
const table = (head: string[], rows: (string | number)[][]) => [row(head), row(head.map((_, i) => i ? '---:' : '---')), ...rows.map(row)]
/** Lines that only prompt someone. The headings already say whose turn it was. */
const prompt = (l: FightLine) => l.kind === 'turn' || l.kind === 'hp' && / roll a saving throw\.$/.test(l.text)

type Tally = NonNullable<LogData['recap']>['players'][number]
/** The same sums the database does when a fight ends, for one that is still going. */
function tally(s: State, lines: FightLine[]): Tally[] {
  const hits = lines.flatMap(l => l.data?.hit?.fight ? [l.data.hit] : [])
  return s.players.filter(p => s.foes.some(f => f.player_id === p.id)).map(p => {
    const dealt = hits.filter(h => h.from === p.id && !h.player && h.n < 0).map(h => -h.n)
    return { id: p.id, name: p.name, hp: p.hp, max_hp: p.max_hp, dealt: dealt.reduce((a, b) => a + b, 0), biggest: Math.max(0, ...dealt),
      healed: hits.reduce((a, h) => a + (h.from === p.id && h.n > 0 ? h.dhp ?? 0 : 0), 0), taken: hits.reduce((a, h) => a + (h.to === p.id && h.n < 0 ? -h.n : 0), 0) }
  })
}
const standing = (hp: number, max: number) => hp <= 0 ? 'Down' : `${hp} of ${max} HP`

/** A whole fight as a Markdown note: the totals, how everyone ended up, then every round line by line. left is what each player has now, by id. */
export function fightNote(s: State, lines: FightLine[], left?: Map<string, string>): { name: string; text: string } {
  const recap = lines.at(-1)?.data?.recap, players = recap?.players ?? tally(s, lines), rounds = recap?.rounds ?? s.round
  const start = new Date(lines[0]?.at ?? s.now), end = new Date(recap ? lines.at(-1)!.at : s.now), minutes = Math.round((+end - +start) / 60000)
  const time = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  // Creatures taken off the board before the end are only known from the hits they took.
  const board = recap ? recap.foes : s.foes.filter(f => f.kind === 'monster').map(f => ({ id: f.id, name: f.name, hp: f.hp ?? 0, max_hp: f.max_hp ?? 0 }))
  const foes = new Map((board ?? []).map(f => [f.id, { name: f.name, end: standing(f.hp, f.max_hp), took: 0 }]))
  for (const l of lines) { const h = l.data?.hit; if (!h?.fight || h.player) continue
    const f = foes.get(h.to) ?? { name: h.name, end: board ? 'Left the fight' : 'Not recorded', took: 0 }; if (h.n < 0) f.took -= h.n; foes.set(h.to, f) }
  const best = [...players].sort((a, b) => b.biggest - a.biggest)[0]

  const out = ['---', 'type: fight', `date: ${day(start)}`, `campaign: ${JSON.stringify(s.campaign)}`, `rounds: ${rounds}`, '---', '',
    `# Fight on ${start.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}`, '',
    `Started at ${time}. ${rounds} ${rounds === 1 ? 'round' : 'rounds'}${minutes > 0 ? `, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : ''}${recap ? '' : ', still going'}.${best?.biggest ? ` Biggest hit: ${md(best.name)}, ${best.biggest} damage.` : ''}`, '']
  if (players.length) out.push('## Players', '', ...table(['Player', 'Dealt', 'Biggest', 'Healed', 'Took', recap ? 'Ended at' : 'Now at'], players.map(p => [md(p.name), p.dealt, p.biggest, p.healed, p.taken, p.max_hp ? standing(p.hp ?? 0, p.max_hp) : ''])), '')
  if (foes.size) out.push('## Enemies', '', ...table(['Enemy', 'Took', recap ? 'Ended at' : 'Now at'], [...foes.values()].map(f => [md(f.name), f.took, f.end])), '')
  const have = players.flatMap(p => left?.get(p.id) ? [`- **${md(p.name)}**: ${md(left.get(p.id)!)}`] : [])
  if (have.length) out.push('## What they had left when this was exported', '', ...have, '')

  out.push('## What happened', '')
  let round: number | null | undefined, turn: string | null | undefined, open = false
  const gap = () => { if (open) out.push(''); open = false }
  for (const l of lines) {
    if (prompt(l) || l.data?.undone) continue
    if (l.round != null && l.round !== round) { gap(); out.push(`### Round ${l.round}`, ''); round = l.round; turn = undefined }
    if (l.turn && l.turn !== turn) { gap(); out.push(`**${md(l.turn)}’s turn**`, ''); turn = l.turn }
    out.push(`- ${md(unmask(l.text, s.library))}`); open = true
  }
  if (!open) out.push('Nothing was recorded.')
  return { name: `Fight ${day(start)} ${two(start.getHours())}.${two(start.getMinutes())}.md`, text: out.join('\n').trimEnd() + '\n' }
}
