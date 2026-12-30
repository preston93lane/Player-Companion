import type { Character } from '../rules/character'
import { SPELL, type Spell } from '../rules/data'
import { adept, attacks, casting, sign, spellDice, spellFor } from '../rules/engine'
import { abName, type Ab } from '../rules/meta'
import { Callout, Rules } from './bits'

const up = (s: string) => s[0].toUpperCase() + s.slice(1)
const time = (s: Spell) => up(s.time.replace('bonus-action', 'bonus action').replace(/^(\d+)([a-z]+)$/, '$1 $2'))
const NEEDS: Record<string, string> = { V: 'Voice', S: 'Free hand', M: 'Material' }
/** What the spell's dice are for. */
const diceFor = (s: Spell) => s.dtype[0] ? `${up(s.dtype[0])} damage` : /regains?.{0,40}hit points/i.test(s.text) ? 'Healing' : 'Dice'
/** Each spell level gets its own box. Its color differs from the levels next to it: gold for cantrips, then purple and blue by turns. */
export const levelBox = (lv: number) => ({ title: lv ? `Level ${lv} spells` : 'Cantrips', className: `lv ${lv ? lv % 2 ? 'odd' : 'even' : 'free'}`, badge: <i className="lv-badge" aria-hidden="true">{lv || ''}</i> })
/** The levels in a list of spells, lowest first, each with its spells. */
export function byLevel<T extends { id: string }>(l: T[]): [number, T[]][] {
  const out = new Map<number, T[]>(); for (const r of l) { const lv = SPELL.get(r.id)!.lv; out.set(lv, [...(out.get(lv) ?? []), r]) }
  return [...out].sort((a, b) => a[0] - b[0])
}
/** The few facts that tell one spell from another in a list. gone says what this turn already used, when that rules the spell out. */
export function SpellRow({ c, id, ab, free, gone, open }: { c: Character; id: string; ab?: Ab; free?: string; gone?: string; open: () => void }) {
  const s = spellFor(c, id), dice = diceOf(c, s, ab)
  return <li><button className={'card' + (gone ? ' gone' : '')} onClick={open}><b className="card-name">{s.name}</b><span className="chips">{gone && <span className="strong">{gone}</span>}
    {dice && <span className="strong">{dice} {s.dtype[0]?.toLowerCase() ?? (diceFor(s) === 'Healing' ? 'healing' : '')}</span>}{s.atk && <span>Attack roll</span>}{s.save && <span>{abName(s.save)} save</span>}
    {s.time !== 'action' && <span>{time(s)}</span>}<span>{s.range}</span>{s.conc && <span>Concentration</span>}{s.rit && <span>Ritual</span>}{free && <span className="good">{free}</span>}</span></button></li>
}
function diceOf(c: Character, s: Spell, ab?: Ab) { const a = !s.lv && attacks(c).find(a => a.id === s.id); return a ? a.dmg.replace(/ [a-z]+$/, '') : spellDice(s, casting(c, ab)) }
export function SpellCard({ c, id, from, ab }: { c: Character; id: string; from?: string; ab?: Ab }) {
  const s = spellFor(c, id), k = casting(c, ab), dice = diceOf(c, s, ab), added = dice !== s.dice && dice.startsWith(s.dice + ' '), beams = !s.lv && attacks(c).find(a => a.id === id)?.note?.match(/^\d+ beams[^.]*/)?.[0], element = adept(c, s)
  const facts: [string, string, string?][] = [['Casting time', time(s), s.react.replace(/^which you take /, '')], ['Range', s.range], ['Lasts', up(s.dur)], ['You need', s.comp.split('').map(x => NEEDS[x]).join(', ') || 'Nothing', s.mat]]
  return <div className="spell">
    <p className="spell-kind">{s.lv ? `Level ${s.lv}` : 'Cantrip'}, {s.school}{from && `. From ${from}`}</p>
    <div className="callouts">
      {k && s.atk && <Callout value={sign(k.hit.value)} name="Spell attack bonus" help="Roll a d20 and add this. Match their Armor Class or beat it to hit." />}
      {k && s.save && <Callout value={k.dc.value} name="Spell save DC" help={`They roll a ${abName(s.save)} save and must reach this number to resist.`} />}
      {dice && <Callout value={dice} name={diceFor(s)} help={beams ? beams + '.' : added && k ? `Roll the dice and add ${Math.abs(k.mod)}, your spellcasting modifier.` : diceFor(s) === 'Dice' ? 'See below for when you roll this.' : 'Roll this many dice and add them up.'} />}
      {k && !added && /spellcasting ability modifier/.test(s.text) && <Callout value={sign(k.mod)} name="Spellcasting modifier" help="Use this where the spell says your spellcasting ability modifier." />}
    </div>
    <dl className="spell-facts">{facts.map(([n, v, more]) => <div key={n}><dt>{n}</dt><dd>{v}{more && <small>{up(more)}</small>}</dd></div>)}</dl>
    {element && <p className="spell-note">{element.line}</p>}
    {s.conc && <p className="spell-note"><b>Concentration.</b> It ends early if you cast another concentration spell, or fail a Constitution save after taking damage.</p>}
    {s.rit && <p className="spell-note"><b>Ritual.</b> Take 10 extra minutes to cast it without a spell slot.</p>}
    <h3>What it does</h3><Rules text={s.text} />
    {s.up && <div className="boost"><h3>{s.lv ? 'With a higher slot' : 'As you level up'}</h3><Rules text={s.up} /></div>}
  </div>
}
