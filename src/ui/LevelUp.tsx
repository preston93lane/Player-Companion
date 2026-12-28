import { useEffect, useState } from 'react'
import type { Character } from '../rules/character'
import { choices, prune, status } from '../rules/choices'
import { D } from '../rules/data'
import { abilities, attacks, casting, className, gains, hitPoints, prof, sign, slots, speed, subclassId, armorClass } from '../rules/engine'
import { MapStrip, Rules } from './bits'
import { Section } from './folds'
import { toTop } from './top'
import { Question } from './Question'
import { usePrefill } from './Builder'

export function changes(a: Character, b: Character): [string, string, string][] {
  const out: [string, string, string][] = [], add = (n: string, x: string | number, y: string | number) => { if (String(x) !== String(y)) out.push([n, String(x), String(y)]) }
  const names = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const, A = abilities(a), B = abilities(b)
  add('Hit points', hitPoints(a).value, hitPoints(b).value); add('Proficiency bonus', sign(prof(a.level)), sign(prof(b.level))); add('Armor Class', armorClass(a).value, armorClass(b).value); add('Speed', speed(a).value, speed(b).value)
  for (const n of names) add(n[0].toUpperCase() + n.slice(1), A[n].value, B[n].value)
  add('Spell save DC', casting(a)?.dc.value ?? 0, casting(b)?.dc.value ?? 0)
  const sl = (c: Character) => new Map(slots(c).map(s => [s.lv, s.n])), x = sl(a), y = sl(b)
  for (let i = 1; i < 10; i++) add(`Level ${i} spell slots`, x.get(i) ?? 0, y.get(i) ?? 0)
  const was = new Map(attacks(a).map(k => [k.key, k]))
  for (const k of attacks(b)) { const o = was.get(k.key); if (o && k.id !== 'unarmed') { if (o.hit && k.hit) add(`${k.name} to hit`, sign(o.hit.value), sign(k.hit.value)); add(`${k.name} damage`, o.dmg, k.dmg) } }
  const ra = D.classes[a.classId].table[a.level - 1].res, rb = D.classes[b.classId].table[b.level - 1].res
  add('Sneak Attack dice', ra.sneak_attack ?? 0, rb.sneak_attack ?? 0); add('Rage damage', ra.rage_damage_bonus ?? 0, rb.rage_damage_bonus ?? 0)
  return out
}
export function Changes({ list }: { list: [string, string, string][] }) {
  return <table className="changes"><thead><tr><th></th><th>Was</th><th>Now</th></tr></thead><tbody>{list.map(([n, a, b]) => <tr key={n}><td>{n}</td><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
}
export function LevelUp({ was, draft: c, step, seen, set, done, quit }: { was: Character; draft: Character; step: string; seen: string[]; set: (c: Character, step?: string, seen?: string[]) => void; done: () => void; quit: () => void }) {
  const L = c.level, qs = choices(c).filter(q => seen.includes(q.key) || (status(c, q) === 'todo') || (q.lv === L && !(q.key in was.picks)))
  const ids = ['gains', ...qs.map(q => q.key), 'done'], at = Math.max(0, ids.indexOf(step)), id = ids[at], q = qs.find(q => q.key === id)
  usePrefill(c, q, n => set(n))
  useEffect(() => { if (q && !seen.includes(q.key)) set(c.picks[q.key] || q.kind === 'write' || q.key === 'subclass' || q.optional ? c : { ...c, picks: { ...c.picks, [q.key]: q.kind === 'bump' ? q.rec : q.rec.filter(r => q.opts.some(o => o.id === r && !o.off)).slice(0, q.count) } }, undefined, [...seen, q.key]) }, [q?.key])
  const go = (i: number) => { set(c, ids[i]); toTop() }
  const got = gains(c.classId, L, subclassId(was))
  const wait = q && status(c, q) === 'todo' ? (q.kind === 'write' ? 'Give it a name' : q.kind === 'bump' ? 'Use every point' : 'Finish this pick') : ''
  const next = [L + 1, L + 2, L + 3].filter(l => l <= 20).map(l => ({ l, g: gains(c.classId, l, subclassId(c)) })).filter(x => x.g.length)
  return <div className="flow">
    <header className="bar"><button className="plain" onClick={quit}>Not now</button><span>Level {L} {className(c).toLowerCase()}</span></header>
    <MapStrip rooms={ids.map((x, i) => ({ id: x, name: x === 'gains' ? 'What you get' : x === 'done' ? 'Finish' : qs.find(q => q.key === x)!.title, state: i < at ? 'done' : i === at ? 'now' : 'ahead', go: i <= at ? () => go(i) : undefined }))} />
    <main>
      {id === 'gains' && <section><h1>Level {L}</h1><p className="help">{qs.length ? `Here is what you get. Then you make ${qs.length === 1 ? 'one choice' : 'a few choices'}.` : 'Here is what you get. There is nothing to choose this time.'}</p>
        <Section title="New at this level"><ul className="list">{got.map(g => <li key={g.id}><Gain g={g} /></li>)}{!got.length && <li><b>Stronger numbers</b><br />No new feature at this level, but see what goes up below.</li>}</ul></Section>
        <Section title="What goes up"><Changes list={changes(was, c)} /></Section></section>}
      {q && <Question c={c} q={q} set={n => set(prune(n))} />}
      {id === 'done' && <section><h1>Ready for level {L}</h1><p className="help">Nothing is saved until you tap the button.</p><Section title="What goes up"><Changes list={changes(was, c)} /></Section>
        {next.length > 0 && <Section title="Coming up"><ul className="plainlist">{next.map(({ l, g }) => <li key={l}><b>Level {l}</b><br />{g.map(x => x.name).join(', ')}</li>)}</ul></Section>}</section>}
    </main>
    <footer className="dock"><div className="nav">{at > 0 && <button className="quiet" onClick={() => go(at - 1)}>Back</button>}<button className="main" disabled={!!wait} onClick={() => id === 'done' ? done() : go(at + 1)}>{wait || (id === 'done' ? `Become level ${L}` : 'Next')}</button></div></footer>
  </div>
}
export function Gain({ g }: { g: { name: string; line: string; text: string } }) {
  const [open, setOpen] = useState(false)
  return <><div className="gain"><span><b>{g.name}</b><br />{g.line}</span>{g.text && <button className="more" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Read'} the full rules for ${g.name}`} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Read'}</button>}</div>{open && <Rules text={g.text} />}</>
}
