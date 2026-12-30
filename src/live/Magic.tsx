import { useState } from 'react'
import { casting } from '../rules/engine'
import type { Character } from '../rules/character'
import type { Aim } from './aim'
import { attunable, coatKey, coatOf, coatOn, dosesLeft, drunk, lastsFor, says, shows, usesKey, working } from './magic'
import { Roller } from './Roller'
import { toss } from './dice'
import { Section } from './parts'
import type { Act, Held, ItemAct, Player, Used } from './types'

/** Items that do something: what to remember, what has uses left, and what can be drunk or smeared on a blade. */
export function MagicItems({ me, c, bag, act, show, close, use, aim, tell, coat }: { me: Player; coat: (h: Held) => void; c: Character | null; bag: Held[]; act: Act; show: (s: { title: string; body: React.ReactNode }) => void; close: () => void; use: (set: Record<string, unknown>) => void; aim?: (many: boolean, what: string) => Aim; tell: (t: string, extra?: object) => void }) {
  const list = bag.filter(h => shows(h.data) && (h.data.curse || h.data.fx?.drink || coatOf(h.data) || working(h))), used: Used = me.used ?? {}, now = drunk(used), oils = bag.flatMap(h => { const k = coatOn(h, used); return k ? [{ h, k }] : [] })
  if (!list.length && !now.length && !oils.length) return null
  const spend = (h: Held) => Number(used[usesKey(h)] ?? 0)
  const run = (h: Held, a: ItemAct) => {
    const cost = a.cost ?? 1, pay = () => use({ [usesKey(h)]: spend(h) + cost }), lands = a.atk || a.dmg
    if (!lands) { pay(); tell(`uses ${a.name} (${h.data.name}).`); close(); const l = a.hurt ? roll(a.hurt) : []; return toss(l, () => { if (l.length) void act('hp', { by: -l.reduce((s, x) => s + x.v, 0) }); show({ title: a.name, body: <><p>{a.note ?? 'Done. Your DM has been told.'}</p><button className="main wide" onClick={close}>Done</button></> }) }) }
    const aiming = aim?.(!!a.save, a.name); if (aiming && a.save) aiming.save = a.save
    show({ title: a.name, body: <Roller ask={{ title: a.name, aim: aiming, hit: a.atk ? (c ? casting(c)?.hit.value ?? 4 : 4) : undefined, dc: a.save ? `${a.save.ab.toUpperCase()} save, DC ${a.save.dc}` : undefined, dmg: a.dmg, magic: true, note: a.note, extras: [] }} tell={tell} done={() => { pay(); close() }} /> })
  }
  const drink = (h: Held) => { const f = h.data.fx!; use({ drunk: JSON.stringify([...now, ...(f.drink ?? []).map(d => ({ ...d, name: h.data.name }))]) }); void act('drop', { inv: h.id, qty: 1, why: 'used' }) }
  return <Section title="Your magic items" keep="magic" brief={list.map(h => h.data.name).join(', ')}>
    {oils.map(({ h, k }) => <p key={h.id} className="lasting"><b>{h.data.name} is coated with {k.name}.</b> +{k.dice} {k.type} on {lastsFor(k)}. <button className="link" onClick={() => use({ [coatKey(h)]: null })}>Wipe it off</button></p>)}
    {now.map(d => <p key={d.name + d.label} className="lasting"><b>{d.name}.</b> Advantage: {d.label}, until you rest.</p>)}
    {list.map(h => { const f = h.data.fx, u = f?.uses, left = u ? Math.max(0, u.n - spend(h)) : 0
      return <div key={h.id} className="magic"><p><b>{h.data.name}</b>{h.qty > 1 && ` ×${h.qty}`}{u && <span className="help"> {left} of {u.n} left, back on a {u.rest} rest</span>}</p>
        {h.data.curse && <p className="reason">Cursed: {h.data.curse}</p>}
        {f && working(h) && says(f).map(t => <p key={t} className="help">{t}</p>)}
        {u && working(h) && <div className="filters">{(u.acts?.length ? u.acts : [{ name: u.label || 'Use it' }]).map(a => <button key={a.name} className="filter" disabled={left < (a.cost ?? 1)} onClick={() => run(h, a)}>{a.name}{(a.cost ?? 1) > 1 && <small> {a.cost} charges</small>}</button>)}</div>}
        {(f?.drink || coatOf(h.data)) && <div className="filters">{coatOf(h.data) && <button className="filter" onClick={() => coat(h)}>Put it on a weapon <small>{dosesLeft(h, used)} left</small></button>}{f?.drink && <button className="filter" onClick={() => drink(h)}>Drink one</button>}</div>}</div> })}
  </Section>
}
const roll = (dice: string) => { const m = dice.match(/(\d*)d(\d+)/); return m ? Array.from({ length: +m[1] || 1 }, () => ({ of: +m[2], v: 1 + Math.floor(Math.random() * +m[2]) })) : +dice ? [{ of: 1, v: +dice }] : [] }   // a flat number is a die with one side, which is never drawn

/** A short rest is when something new gets attuned, one at a time. */
export function AttunePick({ bag, pick, set }: { bag: Held[]; pick: string; set: (id: string) => void }) {
  const can = attunable(bag), full = bag.filter(h => h.attuned).length >= 3
  if (!can.length) return null
  return <><h3>Attune to something <small>{bag.filter(h => h.attuned).length} of 3 used</small></h3>
    {full ? <p className="help">You are attuned to three items. End one from your bag first.</p> : <div className="filters">{can.map(h => <button key={h.id} className="filter" aria-pressed={pick === h.id} onClick={() => set(pick === h.id ? '' : h.id)}>{h.data.name}</button>)}</div>}</>
}
export function PlainRest({ bag, go }: { bag: Held[]; go: (attune: string) => void }) {
  const [pick, setPick] = useState('')
  return <><p>One hour. Short-rest powers come back. You can also spend Hit Dice to heal: roll them, then add the healing at the top of this screen.</p><AttunePick bag={bag} pick={pick} set={setPick} /><button className="main wide" onClick={() => go(pick)}>Take a short rest</button></>
}
