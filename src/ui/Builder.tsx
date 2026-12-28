import { useEffect, useState } from 'react'
import type { Character } from '../rules/character'
import { autofill, choices, got, prune, status, suggest, type Choice, type Opt } from '../rules/choices'
import { ARMOR, BACKGROUND, D, FEAT, WEAPON, type Background, type Species } from '../rules/data'
import { armorClass, bgName, className, features, gearIds, hitPoints, mod, packItems, sign, speciesName, speed, subName, tidyGear } from '../rules/engine'
import { BG_EXTRA } from '../rules/books/older-pasts'
import { ABILITIES, BG_LINE, BG_PACKS, CLASS, SKILLS, SPECIES_LINE, abName, type Ab } from '../rules/meta'
import { MapStrip, Rules, Step } from './bits'
import { Section } from './folds'
import { toTop } from './top'
import { Shelf, Bump, Question, Row, Write } from './Question'

export type StepId = { id: string; room: string; q?: Choice }
const ROOMS: [string, string][] = [['class', 'Class'], ['background', 'Background'], ['species', 'Species'], ['abilities', 'Abilities'], ['training', 'Training'], ['magic', 'Magic'], ['gear', 'Gear'], ['finish', 'Name']]
const isMagic = (q: Choice) => (q.kind === 'spells' && /^(cantrip|spell|book|savant|arcanum|mastered|signature|discoveries|inv)/.test(q.key)) || /^(inv|meta)/.test(q.key)
export function buildSteps(c: Character): StepId[] {
  const qs = choices(c).filter(q => q.key !== 'boost'), s: StepId[] = ROOMS.slice(0, 4).map(([id]) => ({ id, room: id }))
  if (c.species === 'custom') s.splice(3, 0, { id: 'species:own', room: 'species' })
  for (const q of qs.filter(q => !isMagic(q))) s.push({ id: q.key, room: 'training', q })
  for (const q of qs.filter(isMagic)) s.push({ id: q.key, room: 'magic', q })
  return [...s, { id: 'gear', room: 'gear' }, { id: 'finish', room: 'finish' }]
}
/** Put our suggestions in when a question is opened for the first time, so agreeing takes one tap. */
export function usePrefill(c: Character, q: Choice | undefined, set: (c: Character) => void) {
  useEffect(() => {
    if (!q || q.kind === 'write' || q.key === 'subclass' || q.optional || c.picks[q.key]) return
    set({ ...c, picks: { ...c.picks, [q.key]: suggest(q) } })
  }, [q?.key])
}
const need = (c: Character, q: Choice) => q.kind === 'write' ? 'Give it a name' : q.kind === 'bump' ? 'Use every point' : `Pick ${q.count - got(c, q.key).filter(p => q.opts.some(o => o.id === p && !o.off)).length || 'again'}${q.count > 1 ? ' more' : ' one'}`.replace('Pick 1 one', 'Pick one').replace('Pick again more', 'Pick again').replace('Pick again one', 'Pick one')

export function Builder({ draft: c, step, set, done, quit }: { draft: Character; step: string; set: (c: Character, step?: string) => void; done: () => void; quit: () => void }) {
  const steps = buildSteps(c), at = Math.max(0, steps.findIndex(s => s.id === step)), cur = steps[at], boost = choices(c).find(q => q.key === 'boost')
  const put = (n: Character) => set(prune(n))
  usePrefill(c, cur.q ?? (cur.id === 'abilities' ? boost : undefined), n => set(n))
  const go = (id: string) => { set(c, id); toTop() }
  const wait = cur.id === 'class' ? (c.classId ? '' : 'Pick a class') : cur.id === 'background' ? (c.background === 'custom' && !c.own.background.trim() ? 'Give it a name' : c.background ? '' : 'Pick a background')
    : cur.id === 'species' ? (c.species ? '' : 'Pick a species') : cur.id === 'species:own' ? (c.own.species.trim() ? '' : 'Give it a name')
    : cur.id === 'abilities' ? (buyLeft(c) < 0 ? 'Too many points spent' : boost && status(c, boost) === 'todo' ? 'Use every boost point' : '') : cur.id === 'finish' ? (c.name.trim() ? '' : 'Give them a name') : cur.q && status(c, cur.q) === 'todo' ? need(c, cur.q) : ''
  const open = steps.find(s => s.q && status(c, s.q) === 'todo'), ready = !!(c.classId && c.background && c.species)
  const stuck = cur.id === 'finish' && !wait && open
  const names = ROOMS.filter(([id]) => steps.some(s => s.room === id)), roomAt = names.findIndex(([id]) => id === cur.room), mates = steps.filter(s => s.room === cur.room)
  const lastQ = steps.filter(s => s.q).at(-1)
  const lit = !!c.classId
  return <div className="flow">
    <header className="bar"><button className="plain" onClick={quit}>Save and close</button><span>{names[roomAt][1]}{mates.length > 1 ? `, ${mates.indexOf(cur) + 1} of ${mates.length}` : ''}</span></header>
    <MapStrip rooms={names.map(([id, name], i) => ({ id, name, state: i < roomAt ? 'done' : i === roomAt ? 'now' : 'ahead', go: i <= roomAt || (ready && i <= 4) ? () => go(steps.find(s => s.room === id)!.id) : undefined }))} />
    <main>
      {cur.id === 'class' && <ClassStep c={c} put={put} />}
      {cur.id === 'background' && <BackgroundStep c={c} put={put} />}
      {cur.id === 'species' && <SpeciesStep c={c} put={put} />}
      {cur.id === 'species:own' && <OwnSpecies c={c} put={put} />}
      {cur.id === 'abilities' && <Scores c={c} set={n => set(n)} boost={boost} />}
      {cur.q && <Question c={c} q={cur.q} set={put} />}
      {cur.q && lastQ && lastQ.id !== cur.id && <button className="quiet wide" onClick={() => { const n = autofill(c), s = buildSteps(n); set(n, s.find(x => x.q && (status(n, x.q) === 'todo' || (x.q.key === 'subclass' && !c.picks.subclass)))?.id ?? 'gear'); toTop() }}>Use our suggestions for everything left</button>}
      {cur.id === 'gear' && <Gear c={c} set={n => set(n)} />}
      {cur.id === 'finish' && <Finish c={c} set={n => set(n)} go={go} open={open} />}
    </main>
    <footer className="dock">
      {lit && <dl className="live"><div><dt>HP</dt><dd>{hitPoints(c).value}</dd></div><div><dt>Armor</dt><dd>{armorClass(c).value}</dd></div>{c.species && <div><dt>Speed</dt><dd>{speed(c).value}</dd></div>}</dl>}
      <div className="nav">{at > 0 && <button className="quiet" onClick={() => go(steps[at - 1].id)}>Back</button>}
        <button className="main" disabled={!!wait} onClick={() => stuck ? go(open!.id) : cur.id === 'finish' ? done() : go(steps[at + 1].id)}>{wait || (stuck ? 'Finish the open question' : cur.id === 'finish' ? 'Save character' : 'Next')}</button></div>
    </footer>
  </div>
}

const PLAYS: [string, string][] = [['fight', 'Hit things'], ['magic', 'Cast spells'], ['help', 'Help my friends'], ['sneak', 'Sneak and scheme']]
const TRACK = ['', 'Little to track', 'Some to track', 'A lot to track']
export const arrayOf = (id: string) => Object.fromEntries(ABILITIES.map((a, i) => [a.id, CLASS[id].array[i]])) as Record<Ab, number>
export function ClassStep({ c, put, fixedLevel }: { c: Character; put: (c: Character) => void; fixedLevel?: boolean }) {
  const [want, setWant] = useState('')
  const list = Object.entries(CLASS).filter(([, m]) => !want || m.plays.includes(want)).sort((a, b) => want ? a[1].plays.indexOf(want) - b[1].plays.indexOf(want) || a[1].track - b[1].track : 0)
  return <section><h1>What sounds fun?</h1><p className="help">Pick a class. It decides most of what you do in the game.</p>
    <div className="filters">{PLAYS.map(([id, n]) => <button key={id} className="filter" aria-pressed={want === id} onClick={() => setWant(want === id ? '' : id)}>{n}</button>)}</div>
    <ul className="opts">{list.map(([id, m]) => <Row key={id} on={c.classId === id} tap={() => c.classId !== id && put({ ...c, classId: id, method: 'array', base: arrayOf(id), gear: { ...c.gear, classPack: 0 } })}
      o={{ id, name: D.classes[id].name, tag: TRACK[m.track], line: m.line, text: D.classes[id].features.filter(f => f.levels[0] <= 5 && !/improvement$/.test(f.id)).map(f => `**Level ${f.levels[0]}: ${f.name}.** ${f.text.split('\n')[0]}`).join('\n\n') }} />)}</ul>
    {!fixedLevel && <div className="inline"><span><b>Starting level</b><br /><small>Already playing? Set your current level and rebuild the character here.</small></span><Step label="starting level" value={c.level} min={1} max={20} set={level => put({ ...c, level })} /></div>}
  </section>
}
/** "Insight and Religion", or "Survival, and one of Arcana or History". */
function bgSkills(b: Background) {
  const own = b.skills.map(s => SKILLS[s][0]).join(' and '), pick = BG_EXTRA[b.id]?.skills
  if (!pick) return own
  const n = pick[0] > 1 ? 'Two' : 'One', from = pick[1].length > 8 ? `${n.toLowerCase()} more of your choice` : `${n.toLowerCase()} of ${pick[1].map(s => SKILLS[s][0]).join(', ').replace(/, ([^,]+)$/, ' or $1')}`
  return own ? `${own}, and ${from}` : from[0].toUpperCase() + from.slice(1)
}
export function BackgroundStep({ c, put }: { c: Character; put: (c: Character) => void }) {
  const mine = CLASS[c.classId]?.main[0], suits = (b: Background) => b.abilities.length < 6 && b.abilities.includes(mine), pasts = [...D.backgrounds].sort((a, b) => +suits(b) - +suits(a))
  const opt = (b: Background): Opt => ({ id: b.id, name: b.name, line: `${BG_LINE[b.id]} ${bgSkills(b)}. Raises ${b.abilities.length === 6 ? 'any abilities you like' : b.abilities.map(abName).join(', ').replace(/, (\w+)$/, ' or $1')}.`, text: `${b.feat ? `**Feat: ${FEAT.get(b.feat)!.name}.** ${FEAT.get(b.feat)!.text}` : `**Feat.** ${BG_EXTRA[b.id]?.feats?.map(f => FEAT.get(f)!.name).join(', ').replace(/, ([^,]+)$/, ' or $1') ?? 'Any starting feat you like'}.`}\n\n**Tools.** ${b.tool || 'Your pick'}\n\n**Gear.** ${packItems(BG_PACKS[b.id]).join(', ')}, ${BG_PACKS[b.id].gp} GP`, book: b.book })
  const row = (b: Background) => <Row key={b.id} good={suits(b)} on={c.background === b.id} tap={() => put({ ...c, background: b.id })} o={opt(b)} />
  return <section><h1>Who were you before?</h1><p className="help">Your background gives you two skills, a starting feat and three ability points.</p>
    <ul className="opts">{pasts.filter(b => !b.book).map(row)}</ul><Shelf opts={pasts.filter(b => b.book).map(opt)} row={o => row(D.backgrounds.find(b => b.id === o.id)!)} open={!!D.backgrounds.find(b => b.id === c.background)?.book} />
    <ul className="opts"><Row on={c.background === 'custom'} tap={() => put({ ...c, background: 'custom' })} o={{ id: 'custom', name: 'One from your own book', line: 'Name it, then pick its skills, feat and ability points.' }} /></ul>
    {c.background === 'custom' && <label className="field">Background name<input id="bgname" value={c.own.background} onChange={e => put({ ...c, own: { ...c.own, background: e.target.value } })} /></label>}
  </section>
}
export function SpeciesStep({ c, put }: { c: Character; put: (c: Character) => void }) {
  const opt = (s: Species): Opt => ({ id: s.id, name: s.name, tag: `Speed ${s.speed}`, line: SPECIES_LINE[s.id], text: s.traits.map(t => `**${t.name}.** ${t.text}`).join('\n\n') , book: s.book })
  const row = (s: Species) => <Row key={s.id} on={c.species === s.id} tap={() => put({ ...c, species: s.id })} o={opt(s)} />
  return <section><h1>What are you?</h1><p className="help">Any species works with any class, so pick the one you like.</p>
    <ul className="opts">{D.species.filter(s => !s.book).map(row)}</ul><Shelf opts={D.species.filter(s => s.book).map(opt)} row={o => row(D.species.find(s => s.id === o.id)!)} open={!!D.species.find(s => s.id === c.species)?.book} />
    <ul className="opts"><Row on={c.species === 'custom'} tap={() => put({ ...c, species: 'custom' })} o={{ id: 'custom', name: 'One from your own book', line: 'Or a mix, such as a halfling elf. Borrow traits and add your own.' }} /></ul></section>
}
export function OwnSpecies({ c, put }: { c: Character; put: (c: Character) => void }) {
  const own = (x: Partial<Character['own']>) => put({ ...c, own: { ...c.own, ...x } })
  const pool = D.species.map(s => ({ s, traits: s.traits.filter(t => !['elven-lineage', 'gnomish-lineage', 'giant-ancestry', 'fiendish-legacy'].includes(t.id)) }))
  const seen = new Set<string>()
  return <section><h1>Your own species</h1>
    <label className="field">Species name<input id="spname" value={c.own.species} onChange={e => own({ species: e.target.value })} placeholder="Halfling elf" /></label>
    <div className="inline"><b>Speed in feet</b><Step label="speed" value={c.own.speed / 5} min={2} max={12} set={n => own({ speed: n * 5 })} /></div><p className="help">{c.own.speed} feet, which is {c.own.speed / 5} squares.</p>
    <h2>Borrow traits</h2>
    {pool.map(({ s, traits }) => { const l = traits.filter(t => !seen.has(t.id) && seen.add(t.id)); return l.length ? <div key={s.id}><h3>{s.name}</h3><ul className="opts">{l.map(t => <Row key={t.id} multi on={c.own.traits.includes(t.id)} tap={() => own({ traits: c.own.traits.includes(t.id) ? c.own.traits.filter(x => x !== t.id) : [...c.own.traits, t.id] })} o={{ id: t.id, name: t.name + (t.id.match(/darkvision-(\d+)/) ? ` ${t.id.slice(11)} feet` : ''), line: t.text.split('. ')[0].replace(/\.?$/, '.'), text: t.text.length > 90 ? t.text : undefined }} />)}</ul></div> : null })}
    <h2>Add your own traits</h2><Write c={c} set={put} q={{ key: 'species:own', lv: 1, title: '', help: '', count: 1, kind: 'write', opts: [], rec: [], more: 8, optional: true }} />
  </section>
}
const COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }
export const buyLeft = (c: Character) => c.method === 'buy' ? 27 - ABILITIES.reduce((n, a) => n + (COST[c.base[a.id]] ?? 99), 0) : 0
export function Scores({ c, set, boost }: { c: Character; set: (c: Character) => void; boost?: Choice }) {
  const [held, hold] = useState<Ab | ''>(''), m = CLASS[c.classId], left = buyLeft(c)
  const method = (id: Character['method']) => { hold(''); set({ ...c, method: id, base: id === 'array' ? arrayOf(c.classId) : id === 'buy' ? (Object.fromEntries(ABILITIES.map(a => [a.id, Math.min(15, Math.max(8, arrayOf(c.classId)[a.id]))])) as Character['base']) : c.base }) }
  const tap = (a: Ab) => { if (!held) return hold(a); set({ ...c, base: { ...c.base, [a]: c.base[held], [held]: c.base[a] } }); hold('') }
  return <section><h1>Your abilities</h1><p className="help">These six numbers sit behind every roll. A {className(c).toLowerCase()} leans on {m.main.map(abName).join(' and ')}, so we put your best numbers there.</p>
    <div className="seg" role="group" aria-label="How to set scores">{([['array', 'Ready-made'], ['buy', 'Spend points'], ['typed', 'I rolled']] as const).map(([id, n]) => <button key={id} aria-pressed={c.method === id} onClick={() => c.method !== id && method(id)}>{n}</button>)}</div>
    <p className="help" aria-live="polite">{c.method === 'array' ? (held ? `Now tap the ability to swap with ${abName(held)}.` : 'Tap two abilities to swap their numbers.') : c.method === 'buy' ? (left < 0 ? `${-left} points over. Lower something.` : `${left} of 27 points left.`) : 'Type the number you rolled for each one, or copy your sheet from before any boosts.'}</p>
    <ul className="bumps">{ABILITIES.map(a => { const v = c.base[a.id], text = <><span className="opt-text"><span className="opt-name">{a.name}{m.main.includes(a.id) && <em>Key</em>}</span><span>{a.use}</span></span><span className="score"><b>{v}</b><small>{sign(mod(v))}</small></span></>
      return <li key={a.id} className={held === a.id ? 'on' : ''}>{c.method === 'array' ? <button className="swap" aria-pressed={held === a.id} onClick={() => tap(a.id)}>{text}</button> : <>{text}{c.method === 'buy'
        ? <span className="pm"><button aria-label={`Lower ${a.name}`} disabled={v <= 8} onClick={() => set({ ...c, base: { ...c.base, [a.id]: v - 1 } })}>−</button><button aria-label={`Raise ${a.name}`} disabled={v >= 15 || COST[v + 1] - COST[v] > left} onClick={() => set({ ...c, base: { ...c.base, [a.id]: v + 1 } })}>+</button></span>
        : <Num id={a.id} label={a.name} value={v} min={3} max={20} set={n => set({ ...c, base: { ...c.base, [a.id]: n } })} />}</>}</li> })}</ul>
    {boost && <><h2>{boost.title}</h2><p className="help">{boost.help}</p><Bump c={c} q={boost} set={set} /></>}
  </section>
}
/** A number box you can clear while typing. It only saves numbers in range. */
export function Num({ id, label, value, min, max, set }: { id: string; label: string; value: number; min: number; max: number; set: (n: number) => void }) {
  const [t, setT] = useState(String(value))
  useEffect(() => setT(String(value)), [value])
  return <input id={'num-' + id} className="num" type="number" inputMode="numeric" aria-label={label} min={min} max={max} value={t} onFocus={e => e.target.select()} onChange={e => { setT(e.target.value); const n = +e.target.value; if (Number.isInteger(n) && n >= min && n <= max) set(n) }} onBlur={() => setT(String(value))} />
}
export function Gear({ c, set: save }: { c: Character; set: (c: Character) => void }) {
  const set = (n: Character) => save(tidyGear(n))
  const [find, setFind] = useState(''), bg = BG_PACKS[c.background], have = gearIds(c), f = find.trim().toLowerCase()
  const nameOf = (i: string) => ARMOR.get(i)?.name ?? WEAPON.get(i)?.name ?? i
  const all = [...D.armor.map(a => ({ id: a.id, name: a.name, line: a.kind === 'shield' ? '+2 Armor Class' : `Armor ${a.base}, ${a.kind}` })), ...D.weapons.map(w => ({ id: w.id, name: w.name, line: `${w.dice} ${w.type.toLowerCase()}` }))]
  return <section><h1>What do you carry?</h1><p className="help">Take the ready-made kit, or the gold if you would rather shop.</p>
    <h2>From your class</h2><ul className="opts">{CLASS[c.classId].packs.map((p, i) => <Row key={i} on={c.gear.classPack === i} tap={() => set({ ...c, gear: { ...c.gear, classPack: i } })} o={{ id: String(i), name: p.name, tag: `${p.gp} GP`, line: p.ids.length ? packItems(p).join(', ') : 'Buy your own gear.' }} />)}</ul>
    {bg && <><h2>From your background</h2><ul className="opts"><Row on={!c.gear.bgPack} tap={() => set({ ...c, gear: { ...c.gear, bgPack: 0 } })} o={{ id: '0', name: `${BACKGROUND.get(c.background)!.name}'s kit`, tag: `${bg.gp} GP`, line: packItems(bg).join(', ') }} /><Row on={!!c.gear.bgPack} tap={() => set({ ...c, gear: { ...c.gear, bgPack: 1 } })} o={{ id: '1', name: 'Just the gold', tag: '50 GP', line: 'Buy your own gear.' }} /></ul></>}
    <h2>Other weapons and armor</h2>
    {c.gear.extra.length > 0 && <div className="tally">{c.gear.extra.map(i => <button key={i} className="chip" aria-label={`Remove ${nameOf(i)}`} onClick={() => set({ ...c, gear: { ...c.gear, extra: c.gear.extra.filter(x => x !== i) } })}>{nameOf(i)}<span aria-hidden>×</span></button>)}</div>}
    <input type="search" id="gearfind" aria-label="Search weapons and armor" placeholder="Search weapons and armor" value={find} onChange={e => setFind(e.target.value)} />
    {f && <ul className="opts">{all.filter(a => a.name.toLowerCase().includes(f)).map(a => <Row key={a.id} multi on={have.includes(a.id)} o={{ ...a, off: have.includes(a.id) && !c.gear.extra.includes(a.id) ? 'Already in your kit' : undefined }} tap={() => { set({ ...c, gear: { ...c.gear, extra: c.gear.extra.includes(a.id) ? c.gear.extra.filter(x => x !== a.id) : [...c.gear.extra, a.id] } }) }} />)}</ul>}
    <p className="help">You can swap what you wear and hold at any time on the sheet.</p>
  </section>
}
function Finish({ c, set, go, open }: { c: Character; set: (c: Character) => void; go: (s: string) => void; open?: StepId }) {
  const f = features(c)
  return <section><h1>Name your {className(c).toLowerCase()}</h1>
    <label className="field">Name<input id="name" value={c.name} onChange={e => set({ ...c, name: e.target.value })} autoComplete="off" /></label>
    <p>Level {c.level} {speciesName(c).toLowerCase()} {className(c).toLowerCase()}{subName(c) && `, ${subName(c)}`}. {bgName(c)} background.</p>
    {open?.q && <button className="quiet wide" onClick={() => go(open.id)}>Still open: {open.q.title}</button>}
    <Section title="What you can do"><ul className="plainlist">{f.slice(0, 8).map(x => <li key={x.id}><b>{x.name}</b><br />{x.line}</li>)}</ul>{f.length > 8 && <p className="help">And {f.length - 8} more on the sheet.</p>}</Section>
  </section>
}
export { Rules }
