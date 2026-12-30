import { lazy, Suspense, useState, type ReactNode } from 'react'
import type { Character } from '../rules/character'
import { autofill, choices, got, prune, status } from '../rules/choices'
import { SPELL, WEAPON, ARMOR, D } from '../rules/data'
import { MANEUVER, USE_LINE } from '../rules/battle-master'
import { abilities, armorClass, attacks, bgName, casting, className, features, hitPoints, initiative, maneuverSave, maneuvers, mod, packItems, packs, prof, readySpells, resources, save, sign, skill, slots, speciesName, speed, subName, languages, training, type Scored, type When } from '../rules/engine'
import { ABILITIES, MASTERY_LINE, SKILLS, abName } from '../rules/meta'
import { Callout, Rules, WhyBody, type Sheet } from './bits'
import { FoldAll, FoldScope, Section } from './folds'
import { toTop } from './top'
import { Question } from './Question'
import { BackgroundStep, ClassStep, Gear, OwnSpecies, Scores, SpeciesStep, buyLeft } from './Builder'
import { Catch } from './Catch'
import { byLevel, levelBox, SpellCard, SpellRow } from './SpellCard'
import { Equip } from './Equip'
const PrintPanel = lazy(() => import('./print/PrintPanel').then(m => ({ default: m.PrintPanel })))

const TABS = [['stats', 'Stats'], ['moves', 'Powers'], ['spells', 'Spells'], ['choices', 'Choices']]
const WHEN: [When, string, string][] = [['action', 'Uses your action', 'One of these on your turn, instead of attacking.'], ['bonus', 'Bonus action', 'One a turn, on top of your action.'], ['reaction', 'Reaction', 'One a round, often on someone else’s turn.'], ['always', 'Always on, or part of something else', '']]
export type Props = { c: Character; tab: string; setTab: (t: string) => void; set: (c: Character) => void; show: (s: Sheet) => void; home: () => void; levelUp: () => void; back?: () => void; remove: () => void; backup: () => void; live?: boolean }
export function SheetView(p: Props) {
  const { c, tab, show } = p, casts = readySpells(c).length > 0, tabs = TABS.filter(([id]) => id !== 'spells' || casts)
  return <div className="flow sheet">
    <div className="hero"><header className="bar"><button className="plain" onClick={p.home}>All characters</button>{c.level < 20 && <button className="main small" onClick={p.levelUp}>Level up</button>}</header>
      <div className="who"><h1>{c.name}</h1><p>Level {c.level} {speciesName(c)} {className(c).toLowerCase()}{subName(c) && `, ${subName(c)}`}</p></div>
      {tab !== 'moves' && tab !== 'choices' && !(tab === 'spells' && casts) && <Vitals {...p} />}</div>
    <FoldScope><main className={tab === 'choices' ? '' : 'cols'}>{tab !== 'choices' && <FoldAll />}{tab === 'moves' ? <Moves c={c} show={show} /> : tab === 'spells' && casts ? <Spells c={c} show={show} /> : tab === 'choices' ? <Choices {...p} /> : <Stats {...p} />}</main></FoldScope>
    <nav className="tabs" aria-label="Sheet">{tabs.map(([id, n]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { p.setTab(id); toTop() }}>{n}</button>)}</nav>
  </div>
}
export function Vitals({ c, show, set }: Props) {
  const ab = abilities(c), k = casting(c), why = (title: string, s: Scored, plain = false, extra?: string, more?: ReactNode) => () => show({ title, body: <><WhyBody s={s} plain={plain} extra={extra} />{more}</> })
  const hp = hitPoints(c), ac = armorClass(c), sp = speed(c), ini = initiative(c)
  const Tile = ({ n, v, tap }: { n: string; v: ReactNode; tap: () => void }) => <button className="tile" onClick={tap}><b>{v}</b><span>{n}</span></button>
  return <><div className="tiles"><Tile n="Hit points" v={hp.value} tap={() => show({ title: 'Hit points', body: <HpWhy c={c} set={set} /> })} /><Tile n="Armor Class" v={ac.value} tap={why('Armor Class', ac, true, 'Attacks must roll this number or higher to hit you.')} />
      <Tile n="Speed" v={sp.value} tap={why('Speed', sp, true, 'Feet you can move each turn. A square is 5 feet.')} /><Tile n="Initiative" v={sign(ini.value)} tap={why('Initiative', ini, false, 'Added to a d20 when a fight starts. High goes first.')} />
      <Tile n="Proficiency" v={sign(prof(c.level))} tap={() => show({ title: 'Proficiency bonus', body: <p>Added to everything you are trained in: your weapons, your skills, your best saves and your spells. It goes up at levels 5, 9, 13 and 17.</p> })} />{k ? <Tile n="Spell save DC" v={k.dc.value} tap={why('Spell save DC', k.dc, true, 'Enemies must roll this or higher to resist your spells.')} /> : <Tile n="Passive Perception" v={10 + skill(c, 'perception').value} tap={passive(c, show)} />}</div>
    <p className="hint">Tap any number to see where it comes from.</p></>
}
export function Stats({ c, show, set, live }: Props) {
  const ab = abilities(c), k = casting(c), why = (title: string, s: Scored, plain = false, extra?: string) => () => show({ title, body: <WhyBody s={s} plain={plain} extra={extra} /> })
  return <>
    {!live && <Equip c={c} set={set} />}
    <Section title="Attacks" keep="c:attacks" tucked={live} brief={attacks(c).map(a => a.name).join(', ')}><ul className="rows">{attacks(c).map(a => <li key={a.key}><button onClick={() => show({ title: a.name, body: SPELL.has(a.id) ? <SpellCard c={c} id={a.id} ab={readySpells(c).find(r => r.id === a.id)?.ab} /> : <>{a.hit && <WhyBody s={a.hit} extra="Roll a d20 and add this to hit." />}<p><b>Damage</b> {a.dmg}{a.grip && `, or ${a.grip.line}`}</p>{a.mastery && <p><b>{a.mastery}</b> {MASTERY_LINE[a.mastery]}. {D.masteries[a.mastery]}</p>}{a.note && <p>{a.note}.</p>}</> })}>
      <span><b>{a.name}</b><small>{[a.dmg, a.range, a.mastery].filter(Boolean).join(', ')}</small></span><strong>{a.hit ? sign(a.hit.value) : a.dc!.replace(/^(\w{3})\w* save, /, '$1 ')}</strong></button></li>)}</ul></Section>
    <Training c={c} show={show} />
    <Section title="Abilities and saves" keep="c:abilities" brief={ABILITIES.map(a => `${a.name.slice(0, 3)} ${sign(mod(ab[a.id].value))}`).join(', ')} help="The big number is what you add to a roll. The save is for resisting something."><ul className="abs">{ABILITIES.map(a => { const s = save(c, a.id), v = ab[a.id]; return <li key={a.id}><button className="tile" onClick={why(a.name, v, true, a.use + '.')}><b>{sign(mod(v.value))}</b><span>{a.name}</span><small>Score {v.value}</small></button><button className={'save ' + (s.trained ? 'trained' : '')} onClick={why(`${a.name} save`, s)}>Save {sign(s.value)}</button></li> })}</ul></Section>
    <Section title="Skills" keep="c:skills" brief={Object.keys(SKILLS).filter(id => skill(c, id).trained).map(id => SKILLS[id][0]).join(', ')}><ul className="rows two">{Object.keys(SKILLS).map(id => { const s = skill(c, id); return <li key={id}><button onClick={why(SKILLS[id][0], s, false, SKILLS[id][2] + '.')}><span className={s.trained ? 'trained' : ''}>{SKILLS[id][0]}{s.expert ? ' (doubled)' : ''}</span><strong>{sign(s.value)}</strong></button></li> })}</ul>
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
/** What the character is trained in, with armor and masteries shown even when nothing is equipped. */
function Training({ c, show }: { c: Character; show: (s: Sheet) => void }) {
  const t = training(c), open = choices(c).filter(q => /^mastery:|:mastery$/.test(q.key)).reduce((n, q) => n + Math.max(0, q.count - got(c, q.key).length), 0), weapons = t.weapons.join(', ')
  const Fact = ({ n, v, small, body }: { n: string; v: string; small?: string; body: ReactNode }) => <li><button onClick={() => show({ title: n, body })}><span><b>{n}</b><small>{v}</small>{small && <small>{small}</small>}</span></button></li>
  return <Section title="Training and weapon masteries" keep="c:training" brief={[t.armor.length ? t.armor.join(', ') : 'No armor', ...t.masteries.map(w => `${w.name} (${w.mastery})`)].join(', ')}>
    <ul className="rows"><Fact n="Armor training" v={t.armor.join(', ') || 'None'} small={t.noArmor.length && t.armor.length ? `Not trained: ${t.noArmor.join(', ').toLowerCase()}` : undefined} body={<><p>{t.armor.length ? `You are trained in ${t.armor.join(', ').toLowerCase().replace(/, ([^,]+)$/, ' and $1')}.` : 'You are not trained in any armor or shields.'}</p><p>If you wear armor you are not trained in, you can’t cast spells, and any roll that uses Strength or Dexterity has Disadvantage. A shield you are not trained with doesn’t raise your Armor Class.</p></>} />
      <Fact n="Weapon training" v={weapons} body={<><p>{t.allWeapons ? 'You are trained with every simple and martial weapon.' : `You are trained with every simple weapon${t.weapons.length > 1 ? `, and with these martial ones: ${t.weapons.slice(1).join(', ').replace(/, ([^,]+)$/, ' and $1')}` : ''}.`}</p><p>You add your proficiency bonus, {sign(prof(c.level))}, to hit with weapons you are trained with. You can use any other weapon, but without that bonus.</p></>} />
      {t.tools.length > 0 && <Fact n="Tools" v={t.tools.join(', ')} body={<p>You add your proficiency bonus, {sign(prof(c.level))}, to checks you make with these. If you are also trained in a skill the check uses, you have Advantage too.</p>} />}</ul>
    {(t.masteries.length > 0 || open > 0) && <><h3>Weapon masteries</h3><p className="help">An extra effect you get with these weapons. After a long rest, you can swap {['fighter', 'barbarian'].includes(c.classId) ? 'one of them' : 'them'} under Choices.</p>
      <ul className="rows">{t.masteries.map(w => <li key={w.id}><button onClick={() => show({ title: `${w.name}: ${w.mastery}`, body: <><p><b>{MASTERY_LINE[w.mastery]}.</b></p><p>{D.masteries[w.mastery]}</p></> })}><span><b>{w.name}</b><small>{MASTERY_LINE[w.mastery]}</small></span><strong>{w.mastery}</strong></button></li>)}</ul>
      {open > 0 && <p className="spell-note">{open === 1 ? 'One mastery is' : `${open} masteries are`} not picked yet. Pick under Choices.</p>}</>}
  </Section>
}
function Kit({ c }: { c: Character }) {
  const ps = packs(c), items = [...new Set([...ps.flatMap(p => p ? packItems(p) : []), ...c.gear.extra.map(i => ARMOR.get(i)?.name ?? WEAPON.get(i)!.name)])].filter(Boolean)
  const langs = languages(c)
  return <Section title="Background, languages and gear" keep="c:kit" tucked brief={bgName(c)}><dl className="facts"><dt>Background</dt><dd>{bgName(c)}</dd><dt>Languages</dt><dd>{langs.join(', ')}</dd><dt>Starting gear</dt><dd>{items.map(i => i[0].toUpperCase() + i.slice(1)).join(', ') || 'Nothing yet'}</dd></dl></Section>
}
function Moves({ c, show }: { c: Character; show: (s: Sheet) => void }) {
  const f = features(c), r = resources(c), [find, setFind] = useState(''), t = find.trim().toLowerCase(), l = f.filter(x => !t || (x.name + x.line + x.text).toLowerCase().includes(t))
  return <><div className="span"><input type="search" id="movefind" placeholder="Search your powers" aria-label="Search your powers" value={find} onChange={e => setFind(e.target.value)} /></div>{r.length > 0 && <Section title="Limited uses" keep="p:uses"><ul className="rows">{r.map(x => <li key={x.name} className="res"><span><b>{x.name}</b><small>{x.what}</small><small>{x.back}</small></span><strong>{x.max}</strong></li>)}</ul></Section>}
    {maneuvers(c).length > 0 && l.some(x => x.maneuver) && <Section title="Maneuvers" keep={t ? undefined : 'p:maneuvers'} help="Each one costs a superiority die. Only one can go on each attack."><div className="callouts"><ManeuverSave c={c} show={show} /></div><ul className="list">{l.filter(x => x.maneuver).map(y => <li key={y.id}><Move f={{ ...y, from: maneuverUse(y.id) }} /></li>)}</ul></Section>}
    {WHEN.map(([w, n, h]) => { const x = l.filter(y => y.when === w && !y.maneuver); return x.length ? <Section key={w} title={n} keep={t ? undefined : 'p:' + w} brief={x.map(y => y.name).join(', ')} help={h}><ul className="list">{x.map(y => <li key={y.id}><Move f={y} /></li>)}</ul></Section> : null })}
    {!l.length && <p className="help">Nothing matches that search.</p>}</>
}
export const maneuverUse = (id: string) => USE_LINE[MANEUVER.get(id.replace('man_', ''))!.use]
export function ManeuverSave({ c, show }: { c: Character; show?: (s: Sheet) => void }) {
  const s = maneuverSave(c), help = 'Enemies must roll this number or higher to resist your maneuvers.'
  return <Callout value={s.value} name="Maneuver save DC" help={help} onClick={show && (() => show({ title: 'Maneuver save DC', body: <WhyBody s={s} plain extra={help} /> }))} />
}
function Move({ f }: { f: { name: string; line: string; text: string; from: string } }) {
  const [open, setOpen] = useState(false)
  return <><div className="gain"><span><b>{f.name}</b> <small>{f.from}</small><br />{f.line}</span>{f.text && <button className="more" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} the full rules for ${f.name}`} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Read'}</button>}</div>{open && <Rules text={f.text} />}</>
}
/** The three numbers a caster needs, each with when to use it. */
export function spellNumbers(c: Character, show: (s: Sheet) => void) {
  const k = casting(c); if (!k) return []
  const dc = 'Enemies must roll this number or higher to resist your spells.', hit = 'Add this to your d20 when a spell asks for an attack roll.'
  return [
    { value: k.dc.value, name: 'Spell save DC', help: dc, onClick: () => show({ title: 'Spell save DC', body: <WhyBody s={k.dc} plain extra={dc} /> }) },
    { value: sign(k.hit.value), name: 'Spell attack bonus', help: hit, onClick: () => show({ title: 'Spell attack bonus', body: <WhyBody s={k.hit} extra={hit} /> }) },
    { value: sign(k.mod), name: 'Spellcasting modifier', help: 'Add this only when a spell says to, such as to the healing from Cure Wounds.', onClick: () => show({ title: 'Spellcasting modifier', body: <><p>This is your {abName(k.ab)} modifier.</p><p>Add it when a spell tells you to add your spellcasting ability modifier, usually to healing. It is already counted in your spell attack bonus and your spell save DC, so never add it to those again.</p></> }) },
  ]
}
function Spells({ c, show }: { c: Character; show: (s: Sheet) => void }) {
  const l = readySpells(c), k = casting(c), s = slots(c)
  const free = (f: number | 'will' | undefined, from: string) => f === 'will' ? 'Free at will' : f ? `${f} free a ${from === 'Signature Spells' ? 'rest' : 'day'}` : ''
  const open = (id: string, from = '', ab = k?.ab) => () => show({ title: SPELL.get(id)!.name, body: <SpellCard c={c} id={id} from={from} ab={ab} /> })
  return <>{k && <Section wide title="Spellcasting" keep="s:numbers" brief={`Save DC ${k.dc.value}, ${sign(k.hit.value)} to hit`}><div className="callouts">
      {spellNumbers(c, show).map(x => <Callout key={x.name} {...x} />)}</div>
    {s.length > 0 && <h3>Spell slots</h3>}
    {s.length > 0 && <div className="slots">{s.map(x => <div key={x.lv}><span>Level {x.lv}</span><b aria-label={`${x.n} slots`}>{'●'.repeat(x.n)}</b></div>)}</div>}</Section>}
    {byLevel(l).map(([n, y]) => <Section key={n} {...levelBox(n)} keep={'s:' + n} brief={y.map(r => SPELL.get(r.id)!.name).join(', ')} help={n ? undefined : 'Cast these as often as you like.'}><ul className="cards">{y.map(r => <SpellRow key={r.id} c={c} id={r.id} ab={r.ab} free={free(r.free, r.from)} open={open(r.id, r.from, r.ab)} />)}</ul></Section>)}</>
}
/** The choices that make the character who they are. From level 2 they are locked, so nobody changes one by accident. */
const ROOTS = [['class', 'Class'], ['background', 'Background'], ['species', 'Species'], ['abilities', 'Ability scores']]
const isRoot = (key: string) => /^(bg:|sp:|boost$|lineage|skills$|tools$|languages$|order$)/.test(key)
function Root({ c, id, done, cancel }: { c: Character; id: string; done: (c: Character) => void; cancel: () => void }) {
  const [d, setD] = useState(c), put = (n: Character) => setD(prune(n)), boost = choices(d).find(q => q.key === 'boost')
  const wait = id === 'background' && d.background === 'custom' && !d.own.background.trim() || id === 'species' && d.species === 'custom' && !d.own.species.trim() ? 'Give it a name' : id === 'abilities' && (buyLeft(d) < 0 || boost && status(d, boost) === 'todo') ? 'Use every point' : ''
  const open = choices(d).filter(q => status(d, q) === 'todo' && !(q.key in c.picks && status(c, q) === 'todo')).length
  return <>{id === 'class' ? <ClassStep c={d} put={put} fixedLevel /> : id === 'background' ? <BackgroundStep c={d} put={put} /> : id === 'abilities' ? <Scores c={d} set={setD} boost={boost} /> : <><SpeciesStep c={d} put={put} />{d.species === 'custom' && <OwnSpecies c={d} put={put} />}</>}
    {open > 0 && id !== 'abilities' && <p className="spell-note">This change opens {open === 1 ? 'one choice' : `${open} choices`} for you to answer again. They will be marked Open.</p>}
    <footer className="dock over"><div className="nav"><button className="quiet" onClick={cancel}>Cancel</button><button className="main" disabled={!!wait} onClick={() => done(d)}>{wait || 'Save change'}</button></div></footer></>
}
export function Choices({ c, set, show, back, remove, backup, live }: Props) {
  const [key, setKey] = useState(''), [free, setFree] = useState(false), locked = c.level > 1 && !free, qs = choices(c), q = qs.find(x => x.key === key), lvs = [...new Set(qs.map(x => x.lv))].sort((a, b) => a - b)
  const name = (x: (typeof qs)[0]) => x.kind === 'write' ? (c.notes[x.key] ?? []).map(n => n.name).filter(Boolean).join(', ') : x.kind === 'bump' ? [...new Set(got(c, x.key))].map(a => `${abName(a)} +${got(c, x.key).filter(y => y === a).length}`).join(', ') : got(c, x.key).map(i => x.opts.find(o => o.id === i)?.name).join(', ')
  if (key === 'gear') return <><Gear c={c} set={set} /><footer className="dock over"><div className="nav"><button className="main" onClick={() => setKey('')}>Done</button></div></footer></>
  if (q) return <><Question c={c} q={q} set={n => set(prune(n))} /><footer className="dock over"><div className="nav"><button className="main" disabled={status(c, q) === 'todo'} onClick={() => { setKey(''); toTop() }}>{status(c, q) === 'todo' ? 'Finish this pick' : 'Done'}</button></div></footer></>
  const leave = () => { setKey(''); toTop() }, enter = (k: string) => () => { setKey(k); toTop() }
  if (ROOTS.some(r => r[0] === key)) return <Root c={c} id={key} cancel={leave} done={n => { set(n); leave() }} />
  const rootLine: Record<string, string> = { class: className(c), background: bgName(c), species: speciesName(c), abilities: ABILITIES.map(a => `${a.name.slice(0, 3)} ${c.base[a.id]}`).join(', ') + ' before boosts' }
  return <><p className="help">Everything you picked. Tap one to change it.</p>
    {qs.some(x => status(c, x) === 'todo') && <button className="quiet wide" onClick={() => set(autofill(c))}>Fill the open ones with our suggestions</button>}
    <label className="field">Name<input id="rename" value={c.name} onChange={e => set({ ...c, name: e.target.value })} /></label>
    {c.level > 1 && <div className="lock"><span><b>{locked ? 'Early choices are locked' : 'Early choices are unlocked'}</b><small>{locked ? 'Class, background, species, ability scores and starting skills were set at level 1.' : 'Lock them again when you are done.'}</small></span><button className="quiet" onClick={() => setFree(!free)}>{locked ? 'Unlock' : 'Lock'}</button></div>}
    <FoldAll /><Section title="Who you are" keep="o:roots" brief={[className(c), speciesName(c), bgName(c)].join(', ')}><ul className="rows">{ROOTS.map(([id, n]) => <li key={id}><button disabled={locked} onClick={enter(id)}><span><b>{n}</b><small>{rootLine[id]}</small></span>{locked && <strong className="tag quiet-tag">Locked</strong>}</button></li>)}</ul></Section>
    {lvs.map(l => <Section key={l} title={`Level ${l}`} keep={qs.some(x => x.lv === l && status(c, x) === 'todo') ? undefined : 'o:' + l} tucked brief={qs.filter(x => x.lv === l).map(name).filter(Boolean).join(', ')}><ul className="rows">{qs.filter(x => x.lv === l).map(x => { const shut = locked && isRoot(x.key) && status(c, x) === 'done'; return <li key={x.key}><button disabled={shut} onClick={enter(x.key)}><span><b>{x.title}</b><small>{name(x) || 'Nothing yet'}</small></span>{status(c, x) === 'todo' ? <strong className="tag warn">Open</strong> : shut && <strong className="tag quiet-tag">Locked</strong>}</button></li> })}{l === 1 && !live && <li><button onClick={() => { setKey('gear'); toTop() }}><span><b>Weapons and armor</b><small>Change what you carry</small></span></button></li>}</ul></Section>)}
    <Section title="Manage" keep="o:manage" tucked brief="Print, back up"><div className="stack">{back && <button className="quiet" onClick={back}>Go back to level {c.level - 1}</button>}<button className="quiet" onClick={() => show({ title: 'Print character sheet', body: <Catch><Suspense fallback={<p>Getting the printer ready…</p>}><PrintPanel c={c} /></Suspense></Catch> })}>Print character sheet</button><button className="quiet" onClick={backup}>Copy a backup</button><button className="quiet danger" onClick={remove}>{live ? 'Take off the table' : 'Delete character'}</button></div></Section></>
}
