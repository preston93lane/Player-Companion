import { useState, type ReactNode } from 'react'
import type { Character } from '../rules/character'
import { autofill, choices, got, prune, status } from '../rules/choices'
import { SPELL, WEAPON, ARMOR, D } from '../rules/data'
import { spellLine } from '../rules/choices'
import { abilities, armorClass, attacks, bgName, casting, className, features, hitPoints, initiative, mod, packItems, packs, prof, readySpells, resources, save, sign, skill, slots, speciesName, speed, spellbook, subName, type Scored, type When } from '../rules/engine'
import { ABILITIES, MASTERY_LINE, SKILLS, abName } from '../rules/meta'
import { Rules, Section, WhyBody, type Sheet } from './bits'
import { Question } from './Question'
import { Gear } from './Builder'
import { Equip } from './Equip'
import { PrintPanel } from './print/PrintPanel'

const TABS = [['stats', 'Stats'], ['moves', 'Powers'], ['spells', 'Spells'], ['choices', 'Choices']]
const WHEN: [When, string, string][] = [['action', 'Uses your action', 'One of these on your turn, instead of attacking.'], ['bonus', 'Bonus action', 'One a turn, on top of your action.'], ['reaction', 'Reaction', 'One a round, often on someone else’s turn.'], ['always', 'Always on, or part of something else', '']]
type Props = { c: Character; tab: string; setTab: (t: string) => void; set: (c: Character) => void; show: (s: Sheet) => void; home: () => void; levelUp: () => void; back?: () => void; remove: () => void; backup: () => void }
export function SheetView(p: Props) {
  const { c, tab, show } = p, casts = readySpells(c).length > 0, tabs = TABS.filter(([id]) => id !== 'spells' || casts)
  return <div className="flow sheet">
    <div className="hero"><header className="bar"><button className="plain" onClick={p.home}>All characters</button>{c.level < 20 && <button className="main small" onClick={p.levelUp}>Level up</button>}</header>
      <div className="who"><h1>{c.name}</h1><p>Level {c.level} {speciesName(c)} {className(c).toLowerCase()}{subName(c) && `, ${subName(c)}`}</p></div>
      {tab !== 'moves' && tab !== 'choices' && !(tab === 'spells' && casts) && <Vitals {...p} />}</div>
    <main className={tab === 'choices' ? '' : 'cols'}>{tab === 'moves' ? <Moves c={c} /> : tab === 'spells' && casts ? <Spells c={c} show={show} /> : tab === 'choices' ? <Choices {...p} /> : <Stats {...p} />}</main>
    <nav className="tabs" aria-label="Sheet">{tabs.map(([id, n]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { p.setTab(id); scrollTo(0, 0) }}>{n}</button>)}</nav>
  </div>
}
function Vitals({ c, show, set }: Props) {
  const ab = abilities(c), k = casting(c), why = (title: string, s: Scored, plain = false, extra?: string, more?: ReactNode) => () => show({ title, body: <><WhyBody s={s} plain={plain} extra={extra} />{more}</> })
  const hp = hitPoints(c), ac = armorClass(c), sp = speed(c), ini = initiative(c)
  const Tile = ({ n, v, tap }: { n: string; v: ReactNode; tap: () => void }) => <button className="tile" onClick={tap}><b>{v}</b><span>{n}</span></button>
  return <><div className="tiles"><Tile n="Hit points" v={hp.value} tap={() => show({ title: 'Hit points', body: <HpWhy c={c} set={set} /> })} /><Tile n="Armor Class" v={ac.value} tap={why('Armor Class', ac, true, 'Attacks must roll this number or higher to hit you.')} />
      <Tile n="Speed" v={sp.value} tap={why('Speed', sp, true, 'Feet you can move each turn. A square is 5 feet.')} /><Tile n="Initiative" v={sign(ini.value)} tap={why('Initiative', ini, false, 'Added to a d20 when a fight starts. High goes first.')} />
      <Tile n="Proficiency" v={sign(prof(c.level))} tap={() => show({ title: 'Proficiency bonus', body: <p>Added to everything you are trained in: your weapons, your skills, your best saves and your spells. It goes up at levels 5, 9, 13 and 17.</p> })} />{k ? <Tile n="Spell save DC" v={k.dc.value} tap={why('Spell save DC', k.dc, true, 'Enemies must roll this or higher to resist your spells.')} /> : <Tile n="Passive Perception" v={10 + skill(c, 'perception').value} tap={passive(c, show)} />}</div>
    <p className="hint">Tap any number to see where it comes from.</p></>
}
function Stats({ c, show, set }: Props) {
  const ab = abilities(c), k = casting(c), why = (title: string, s: Scored, plain = false, extra?: string) => () => show({ title, body: <WhyBody s={s} plain={plain} extra={extra} /> })
  return <>
    <Equip c={c} set={set} />
    <Section title="Attacks"><ul className="rows">{attacks(c).map(a => <li key={a.key}><button onClick={() => show({ title: a.name, body: <>{a.hit && <WhyBody s={a.hit} extra="Roll a d20 and add this to hit." />}{a.dc && <p>No attack roll. The target makes a {a.dc}.</p>}<p><b>Damage</b> {a.dmg}</p>{a.mastery && <p><b>{a.mastery}</b> {MASTERY_LINE[a.mastery]}. {D.masteries[a.mastery]}</p>}{a.note && <p>{a.note}.</p>}{SPELL.has(a.id) && <Rules text={SPELL.get(a.id)!.text} />}</> })}>
      <span><b>{a.name}</b><small>{[a.dmg, a.range, a.mastery].filter(Boolean).join(', ')}</small></span><strong>{a.hit ? sign(a.hit.value) : a.dc!.replace(/^(\w{3})\w* save, /, '$1 ')}</strong></button></li>)}</ul></Section>
    <Section title="Abilities and saves" help="The big number is what you add to a roll. The save is for resisting something."><ul className="abs">{ABILITIES.map(a => { const s = save(c, a.id), v = ab[a.id]; return <li key={a.id}><button className="tile" onClick={why(a.name, v, true, a.use + '.')}><b>{sign(mod(v.value))}</b><span>{a.name}</span><small>Score {v.value}</small></button><button className={'save ' + (s.trained ? 'trained' : '')} onClick={why(`${a.name} save`, s)}>Save {sign(s.value)}</button></li> })}</ul></Section>
    <Section title="Skills"><ul className="rows two">{Object.keys(SKILLS).map(id => { const s = skill(c, id); return <li key={id}><button onClick={why(SKILLS[id][0], s, false, SKILLS[id][2] + '.')}><span className={s.trained ? 'trained' : ''}>{SKILLS[id][0]}{s.expert ? ' (doubled)' : ''}</span><strong>{sign(s.value)}</strong></button></li> })}</ul>
    <p className="help">Skills you are trained in are marked with a dot.{k && <> Passive Perception is {10 + skill(c, 'perception').value}.</>}</p></Section>
    <Kit c={c} />
  </>
}
const passive = (c: Character, show: (s: Sheet) => void) => () => { const s = skill(c, 'perception'); show({ title: 'Passive Perception', body: <WhyBody plain s={{ ...s, value: 10 + s.value, why: [{ label: 'Everyone starts at', n: 10 }, ...s.why] }} extra="What you notice without trying. Your DM may ask for it." /> }) }
function HpWhy({ c, set }: { c: Character; set: (c: Character) => void }) {
  const [off, setOff] = useState(c.hp[0] ?? 0), now = { ...c, hp: { ...c.hp, 0: off } }
  const put = (n: number) => { setOff(n); set({ ...c, hp: { ...c.hp, 0: n } }) }
  return <><WhyBody s={hitPoints(now)} plain /><p>Rolled your hit points on paper? Match your sheet:</p><span className="step"><button aria-label="One less" onClick={() => put(off - 1)}>−</button><output>{hitPoints(now).value}</output><button aria-label="One more" onClick={() => put(off + 1)}>+</button></span></>
}
function Kit({ c }: { c: Character }) {
  const ps = packs(c), items = [...new Set([...ps.flatMap(p => p ? packItems(p) : []), ...c.gear.extra.map(i => ARMOR.get(i)?.name ?? WEAPON.get(i)!.name)])].filter(Boolean)
  const langs = ['Common', ...got(c, 'languages'), ...got(c, 'languages:2'), ...(c.classId === 'rogue' ? ["Thieves' Cant"] : []), ...(c.classId === 'druid' ? ['Druidic'] : [])], bg = D.backgrounds.find(b => b.id === c.background)
  const tools = [bg?.tool, ...got(c, 'tools'), c.classId === 'rogue' && bg?.id !== 'criminal' && "Thieves' Tools", c.classId === 'druid' && 'Herbalism Kit'].filter(Boolean)
  return <Section title="Background, languages and gear"><dl className="facts"><dt>Background</dt><dd>{bgName(c)}</dd><dt>Languages</dt><dd>{langs.join(', ')}</dd>{tools.length > 0 && <><dt>Tools</dt><dd>{tools.join(', ')}</dd></>}<dt>Starting gear</dt><dd>{items.map(i => i[0].toUpperCase() + i.slice(1)).join(', ') || 'Nothing yet'}</dd></dl></Section>
}
function Moves({ c }: { c: Character }) {
  const f = features(c), r = resources(c), [find, setFind] = useState(''), t = find.trim().toLowerCase(), l = f.filter(x => !t || (x.name + x.line + x.text).toLowerCase().includes(t))
  return <><div className="span"><input type="search" id="movefind" placeholder="Search your powers" aria-label="Search your powers" value={find} onChange={e => setFind(e.target.value)} /></div>{r.length > 0 && <Section title="Limited uses"><ul className="rows">{r.map(x => <li key={x.name} className="res"><span><b>{x.name}</b><small>{x.what}</small><small>{x.back}</small></span><strong>{x.max}</strong></li>)}</ul></Section>}
    {WHEN.map(([w, n, h]) => { const x = l.filter(y => y.when === w); return x.length ? <Section key={w} title={n} help={h}><ul className="list">{x.map(y => <li key={y.id}><Move f={y} /></li>)}</ul></Section> : null })}
    {!l.length && <p className="help">Nothing matches that search.</p>}</>
}
function Move({ f }: { f: { name: string; line: string; text: string; from: string } }) {
  const [open, setOpen] = useState(false)
  return <><div className="gain"><span><b>{f.name}</b> <small>{f.from}</small><br />{f.line}</span>{f.text && <button className="more" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} the full rules for ${f.name}`} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Read'}</button>}</div>{open && <Rules text={f.text} />}</>
}
function Spells({ c, show }: { c: Character; show: (s: Sheet) => void }) {
  const l = readySpells(c), k = casting(c), s = slots(c), lv = [...new Set(l.map(r => SPELL.get(r.id)!.lv))], book = [...spellbook(c)].filter(i => !l.some(r => r.id === i)).map(i => SPELL.get(i)!).sort((a, b) => a.lv - b.lv)
  const free = (f: number | 'will' | undefined, from: string) => f === 'will' ? 'at will' : f ? `${f} free a ${from === 'Signature Spells' ? 'rest' : 'day'}` : ''
  const open = (id: string, from = '', ab = k?.ab) => () => { const x = SPELL.get(id)!, w = casting(c, ab); show({ title: x.name, body: <><p>{x.lv ? `Level ${x.lv}` : 'Cantrip'} {x.school}. {spellLine(x)}.</p><p>Lasts: {x.dur}. Needs: {x.comp.split('').join(', ') || x.comp}{x.mat && ` (${x.mat})`}.</p>{w && (x.atk || x.save) && <p>{x.atk ? `You roll d20 ${sign(w.hit.value)}.` : `They make a ${abName(x.save)} save against ${w.dc.value}.`}</p>}<Rules text={x.text + (x.up ? `\n\n**With a higher slot.** ${x.up}` : '')} />{from && <p className="help">From {from}.</p>}</> }) }
  return <>{k && <Section wide title="Spellcasting"><p>Your spell attacks add <b>{sign(k.hit.value)}</b>. Enemies save against <b>{k.dc.value}</b>.</p>
    {s.length > 0 && <div className="slots">{s.map(x => <div key={x.lv}><span>Level {x.lv}</span><b aria-label={`${x.n} slots`}>{'●'.repeat(x.n)}</b></div>)}</div>}</Section>}
    {lv.map(n => <Section key={n} title={n ? `Level ${n}` : 'Cantrips'} help={n ? undefined : 'Cast these as often as you like.'}><ul className="rows">{l.filter(r => SPELL.get(r.id)!.lv === n).map(r => <li key={r.id}><button onClick={open(r.id, r.from, r.ab)}><span><b>{SPELL.get(r.id)!.name}</b><small>{spellLine(SPELL.get(r.id)!)}</small></span>{r.free && <strong className="tag">{free(r.free, r.from)}</strong>}</button></li>)}</ul></Section>)}
    {book.length > 0 && <Section title="In your book, not prepared" help="Swap these in after a long rest, under Choices."><ul className="rows">{book.map(x => <li key={x.id}><button onClick={open(x.id)}><span><b>{x.name}</b><small>Level {x.lv}, {spellLine(x)}</small></span></button></li>)}</ul></Section>}</>
}
function Choices({ c, set, show, back, remove, backup }: Props) {
  const [key, setKey] = useState(''), qs = choices(c), q = qs.find(x => x.key === key), lvs = [...new Set(qs.map(x => x.lv))].sort((a, b) => a - b)
  const name = (x: (typeof qs)[0]) => x.kind === 'write' ? (c.notes[x.key] ?? []).map(n => n.name).filter(Boolean).join(', ') : x.kind === 'bump' ? [...new Set(got(c, x.key))].map(a => `${abName(a)} +${got(c, x.key).filter(y => y === a).length}`).join(', ') : got(c, x.key).map(i => x.opts.find(o => o.id === i)?.name).join(', ')
  if (key === 'gear') return <><Gear c={c} set={set} /><button className="main wide" onClick={() => setKey('')}>Done</button></>
  if (q) return <><Question c={c} q={q} set={n => set(prune(n))} /><button className="main wide" disabled={status(c, q) === 'todo'} onClick={() => { setKey(''); scrollTo(0, 0) }}>{status(c, q) === 'todo' ? 'Finish this pick' : 'Done'}</button></>
  return <><p className="help">Everything you picked. Tap one to change it.</p>
    {qs.some(x => status(c, x) === 'todo') && <button className="quiet wide" onClick={() => set(autofill(c))}>Fill the open ones with our suggestions</button>}
    <label className="field">Name<input id="rename" value={c.name} onChange={e => set({ ...c, name: e.target.value })} /></label>
    {lvs.map(l => <Section key={l} title={`Level ${l}`}><ul className="rows">{qs.filter(x => x.lv === l).map(x => <li key={x.key}><button onClick={() => { setKey(x.key); scrollTo(0, 0) }}><span><b>{x.title}</b><small>{name(x) || 'Nothing yet'}</small></span>{status(c, x) === 'todo' && <strong className="tag warn">Open</strong>}</button></li>)}{l === 1 && <li><button onClick={() => { setKey('gear'); scrollTo(0, 0) }}><span><b>Weapons and armor</b><small>Change what you carry</small></span></button></li>}</ul></Section>)}
    <Section title="Manage"><div className="stack">{back && <button className="quiet" onClick={back}>Go back to level {c.level - 1}</button>}<button className="quiet" onClick={() => show({ title: 'Print character sheet', body: <PrintPanel c={c} /> })}>Print character sheet</button><button className="quiet" onClick={backup}>Copy a backup</button><button className="quiet danger" onClick={remove}>Delete character</button></div></Section></>
}
