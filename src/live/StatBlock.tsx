import { mod, sign } from '../rules/engine'
import { Part as Folder } from '../ui/folds'
import { crText } from './monsters'
import type { Line, Monster } from './types'
const AB = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'], cap = (s: string) => s && s[0].toUpperCase() + s.slice(1)
const pairs = (o?: Record<string, number>) => o ? Object.entries(o).map(([k, v]) => `${cap(k)} ${sign(v)}`).join(', ') : ''
/** calm leaves out what a creature can do on its turn, for a screen that shows those as buttons. */
export function StatBlock({ m, calm }: { m: Monster; calm?: boolean }) {
  const Row = ({ n, v }: { n: string; v?: string }) => v ? <div><dt>{n}</dt><dd>{v}</dd></div> : null
  const Part = ({ n, l }: { n: string; l?: Line[] }) => l?.length ? <Folder as="h4" title={n} keep={'sb:' + n} brief={l.map(x => x[0]).filter(Boolean).join(', ')}>{l.map(([a, t], i) => <p key={i}>{a && <b>{a}. </b>}{t.replace(/\*\*|__/g, '').replace(/ \[Area of Effect\]\|XPHB\|\w+/g, '')}</p>)}</Folder> : null
  const numbers = <><p className="help">{[[[m.size, m.type].filter(Boolean).join(' '), m.align].filter(Boolean).join(', '), m.src].filter(Boolean).join('. ')}</p>
    <dl><Row n="AC" v={String(m.ac)} /><Row n="HP" v={`${m.hp}${m.hd ? ` (${m.hd})` : ''}`} /><Row n="Speed" v={m.speed} /><Row n="Challenge" v={m.cr === undefined ? '' : crText(m.cr)} /></dl>
    {m.ab && <ul className="abrow">{m.ab.map((v, i) => <li key={i}><small>{AB[i]}</small><b>{sign(mod(v))}</b><small>{v}</small></li>)}</ul>}
    <dl><Row n="Saves" v={pairs(m.save)} /><Row n="Skills" v={pairs(m.skill)} /><Row n="Vulnerable" v={m.vuln} /><Row n="Resists" v={m.res} /><Row n="Immune" v={m.imm} /><Row n="Senses" v={m.sense} /><Row n="Languages" v={m.lang} /></dl>
  </>
  return <article className="stat">{calm ? <Folder as="h4" title="Its numbers" keep="sb:numbers" tucked brief="Abilities, skills, senses">{numbers}</Folder> : numbers}
    {m.notes && <p>{m.notes}</p>}<Part n="Traits" l={m.traits} />{!calm && <><Part n="Actions" l={m.actions} /><Part n="Bonus actions" l={m.bonus} /><Part n="Reactions" l={m.reactions} /><Part n="Legendary actions" l={m.legendary} /><Part n="Lair actions" l={m.lair} /></>}</article>
}
