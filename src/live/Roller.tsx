import { useEffect, useRef, useState } from 'react'
import { sign, type Grip } from '../rules/engine'
import { areaName, useArea, type Aim } from './aim'
import { toss } from './dice'
import { scaled, type Part } from './harm'

/** `low` is the least each of the main damage dice can count for. `maneuver` extras spend a superiority die, only one goes on each attack, and `effect` is the save it asks for. `type` is its kind of damage, when that isn't the attack's own. */
export type Extra = { label: string; dice: string; maneuver?: boolean; effect?: string; tip?: string; on?: boolean; type?: string }
export type RollAsk = { title: string; hit?: number; hitWhy?: string; dc?: string; dmg?: string; note?: string; extras: Extra[]; hitExtras?: Extra[]; start?: string; adv?: number; crit?: number; low?: number; floor?: number; apply?: (n: number) => void; dis?: boolean; luck?: boolean; versus?: string[]; mind?: { use: () => void; back: () => void }
  auto?: Extra[]; offer?: Extra[]   /* dice others have given you: auto ones are on already, offered ones are one tap */
  aim?: Aim
  grip?: Grip & { set: (n: 1 | 2) => void }                   /* a versatile weapon: one hand or two, remembered through set */
  types?: string[]                                            /* a spell that deals one of several kinds of damage */
  magic?: boolean; pierce?: string[]                          /* the damage is magical, and which kinds ignore Resistance */
  verdict?: (total: number) => { ok: boolean; text: string }  /* what this roll means, when the number to beat is known */
  savage?: boolean                                            /* Savage Attacker is unspent: the weapon dice are thrown twice */
  miss?: { why: string; amount: (dealt?: number) => number | null }   /* what still happens on a miss */
  asks?: boolean                                              /* something depends on whether it hit, so ask even with no target */
}
/** How the roll ended. at is who it was aimed at. */
export type Rolled = { landed: boolean; crit: boolean; savage: boolean; rolled: boolean; at: { id: string; name: string }[]; dealt?: number; total?: number; nat?: number }
const d = (n: number) => 1 + Math.floor(Math.random() * n)
type Die = { of: number; v: number; from: string }
/** "2d6 + 3 slashing" into its dice and its flat part. */
export function readDice(t: string) {
  const dice: number[] = []; let flat = 0
  const s = t.replace(/−/g, '-').replace(/(\d+)d(\d+)/g, (_, n, f) => { for (let i = 0; i < +n; i++) dice.push(+f); return '' })
  for (const m of s.matchAll(/([+-])?\s*(\d+)/g)) flat += (m[1] === '-' ? -1 : 1) * +m[2]
  return { dice, flat, type: t.match(/[a-z]{4,}.*$/i)?.[0] ?? '' }
}
/**
 * One roll from start to finish: to hit, then damage. The app can throw the dice, or you can throw your own and type the number.
 * insp is there while you hold Heroic Inspiration, and spends it. Bonuses are already in. Extras are one tap, and tapping a die throws it again.
 */
export function Roller({ ask, tell, done, insp }: { ask: RollAsk; insp?: () => void; tell: (text: string, extra?: object) => void; done: (used: Extra[], result: Rolled) => void }) {
  const [adv, setAdv] = useState(ask.adv ?? 0), [d20, setD20] = useState<number[]>([]), [typed, setTyped] = useState(''), [plus, setPlus] = useState<Extra[]>(() => ask.auto ?? [])
  const [dmg, setDmg] = useState<Die[] | null>(null), [typedDmg, setTypedDmg] = useState<Record<string, string>>({}), [sort, setSort] = useState(ask.types?.[0]), [on, setOn] = useState<Extra[]>(() => ask.extras.filter(e => e.on || e.label === ask.start)), [half, setHalf] = useState(false)
  const [hands, setHands] = useState(ask.grip?.now), dmgText = ask.grip ? hands === 2 ? ask.grip.two : ask.grip.one : ask.dmg ?? ''
  const regrip = (n: 1 | 2) => { if (n === hands) return; setHands(n); setDmg(null); setTypedDmg({}); setOther(null); ask.grip!.set(n) }
  const nat = typed ? +typed : d20.length ? (adv > 0 ? Math.max(...d20.slice(0, 2)) : adv < 0 ? Math.min(...d20.slice(0, 2)) : d20[0]) : undefined
  const fresh = () => Object.fromEntries((ask.auto ?? []).map(e => [e.label, d(readDice(e.dice).dice[0])]))
  const [bonusDice, setBonusDice] = useState<Record<string, number>>(fresh), extraHit = plus.reduce((s, x) => s + (bonusDice[x.label] ?? 0), 0)
  const [lucky, setLucky] = useState(!!insp), counts = nat === undefined ? undefined : Math.max(nat, ask.floor ?? 1)
  // Halfling Luck: a 1 on the d20 is thrown again, once, and the new number stands.
  const [again, setAgain] = useState(false), one = useRef(false), d20s = (n: number) => { const first = Array.from({ length: n }, () => d(20)); one.current = !!ask.luck && first.includes(1); return ask.luck ? first.map(v => v === 1 ? d(20) : v) : first }
  // The dice are thrown on screen first, and what they show is only filled in once they land. `beside` is the die already lying there with Advantage or Disadvantage.
  const throwD20 = (l: number[], a: number, land: () => void, beside: number[] = [], more: { of: number; v: number }[] = []) => { const all = [...l, ...beside], keep = all.indexOf(a < 0 ? Math.min(...all) : Math.max(...all)); toss([...l.map((v, i) => ({ of: 20, v, out: a !== 0 && all.length > 1 && i !== keep })), ...more], () => { setAgain(one.current); land() }) }
  const addDie = (label: string, of: number, on: () => void) => { const v = d(of); toss([{ of, v }], () => { setBonusDice(b => ({ ...b, [label]: v })); on() }) }
  const inspire = () => { insp?.(); setLucky(false); if (typed) return setTyped(''); const shown = d20.slice(0, adv ? 2 : 1), i = shown.indexOf(Math.min(...shown)); const [v] = d20s(1); throwD20([v], adv, () => setD20(d20.map((x, j) => j === i ? v : x)), shown.filter((_, j) => j !== i)) }
  const [mind, setMind] = useState(0), [kept, setKept] = useState(false), total = nat === undefined ? undefined : counts! + (ask.hit ?? 0) + extraHit + mind, crit = nat !== undefined && nat >= (ask.crit ?? 20), read = readDice(dmgText), base = sort ? { ...read, type: sort } : read
  // Who it is aimed at. Each target can take its own amount: half on a made save, or a share of a few darts.
  const aim = ask.aim, [at, setAt] = useState<string[]>(aim?.pre ?? []), [own, setOwn] = useState<Record<string, string>>({})
  // Whoever stands in the area on the 3D map starts out picked, and follows the shape, until the player taps a name.
  const lying = useArea(), area = aim?.area ? lying : null, caught = area ? aim!.targets.filter(t => area.who.includes(t.id)).map(t => t.id) : [], inIt = caught.join(' '), [touched, setTouched] = useState(false)
  useEffect(() => { if (area && !touched) setAt(caught) }, [area?.id, inIt, touched])   // eslint-disable-line react-hooks/exhaustive-deps
  // Sculpt Spells: friends kept safe inside the blast take nothing, even when the map puts them in it.
  const [safe, setSafe] = useState<string[]>([])
  const chosen = aim?.targets.filter(t => at.includes(t.id) && !safe.includes(t.id)) ?? [], amount = (id: string) => own[id] ?? String(dealt ?? '')
  const pick = (id: string) => { setTouched(true); const next = at.includes(id) ? at.filter(x => x !== id) : aim!.many ? [...at, id] : [id]; setAt(next)
    if (!aim!.heal && ask.hit !== undefined) lean(aim!.targets.some(t => next.includes(t.id) && t.adv.length) ? ask.dis ? 0 : 1 : ask.adv ?? 0) }
  const [savage, setSavage] = useState(!!ask.savage), [other, setOther] = useState<number | null>(null)
  const roll = (a = adv) => { const l = d20s(a ? 2 : 1), extra = fresh(); throwD20(l, a, () => { setBonusDice(b => ({ ...b, ...extra })); setTyped(''); setD20(l); setDmg(null); setTypedDmg({}) }, [], (ask.auto ?? []).filter(e => plus.some(p => p.label === e.label)).map(e => ({ of: readDice(e.dice).dice[0], v: extra[e.label] }))) }
  const lean = (a: number) => { if (d20.length !== 1 || !a) return setAdv(a); const l = d20s(1); throwD20(l, a, () => { setAdv(a); setD20([d20[0], ...l]) }, d20) }
  const [vs, setVs] = useState('')
  const pool = (x = on): [number, string][] => [...base.dice.map(f => [f, ''] as [number, string]), ...x.flatMap(e => readDice(e.dice).dice.map(f => [f, e.label] as [number, string]))]
  const throwOne = (of: number, from: string) => from ? d(of) : Math.max(ask.low ?? 1, d(of))
  const throwDmg = () => { setTypedDmg({}); const once = () => pool().map(([of, from]) => ({ of, from, v: throwOne(of, from) })), weapon = (l: Die[]) => l.reduce((s, x) => s + (x.from ? 0 : x.v), 0), a = once()
    if (!savage) return toss(a, () => { setOther(null); setDmg(a) })
    const b = once(), best = weapon(b) > weapon(a) ? b : a, kept = a.map((x, i) => x.from ? x : best[i]), less = best === a ? b : a
    toss([...kept, ...less.filter(x => !x.from).map(x => ({ ...x, out: true }))], () => { setOther(weapon(less)); setDmg(kept) }) }
  // The damage lands below the fold on a phone, so bring it up once the dice are gone.
  const hurt = useRef<HTMLElement>(null); useEffect(() => { if (dmg) hurt.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [dmg])
  const flipExtra = (e: Extra) => { const has = on.some(x => x.label === e.label), out = (l: string) => l === e.label || !!e.maneuver && on.some(x => x.maneuver && x.label === l), n = [...on.filter(x => !out(x.label)), ...(has ? [] : [e])], kept = dmg?.filter(x => !out(x.from)); setOn(n); if (e.maneuver) setPlus(plus.filter(x => !x.maneuver)); if (kept) { const more = has ? [] : readDice(e.dice).dice.map(of => ({ of, from: e.label, v: d(of) })); setDmg(kept); toss(more, () => setDmg([...kept, ...more])) } }
  // This table's critical hit: the attack's own dice count their highest number, then everything is rolled once. Added dice such as Sneak Attack are not maxed.
  const max = crit ? base.dice.reduce((s, f) => s + f, 0) : 0
  // Each kind of damage is kept apart, because a creature may resist one and not the other. Your own dice are typed in the same way.
  const typeOf = (from: string) => (from ? on.find(e => e.label === from)?.type : undefined) ?? base.type, kinds = [...new Set(pool().map(([, from]) => typeOf(from)))]; if (!kinds.length) kinds.push(base.type)
  const typedAll = kinds.every(k => typedDmg[k])
  const flat = max + base.flat + on.reduce((s, e) => s + readDice(e.dice).flat, 0), sum = typedAll ? kinds.reduce((s, k) => s + +typedDmg[k], 0) + flat : dmg ? dmg.reduce((s, x) => s + x.v, 0) + flat : undefined
  const dealt = sum === undefined ? undefined : half ? Math.floor(Math.max(0, sum) / 2) : Math.max(0, sum)
  const split = (): Part[] => { const m = new Map<string, number>(), add = (t: string, n: number) => { if (n) m.set(t, (m.get(t) ?? 0) + n) }
    add(base.type, max + base.flat); on.forEach(e => add(typeOf(e.label), readDice(e.dice).flat)); if (typedAll) kinds.forEach(k => add(k, +typedDmg[k])); else dmg?.forEach(x => add(typeOf(x.from), x.v))
    const l = [...m].map(([t, n]) => ({ n: Math.max(0, n), t: t.toLowerCase(), ...(ask.magic ? { m: true } : {}), ...(ask.pierce?.includes(t.toLowerCase()) ? { p: true } : {}) })); return l.length ? l : [{ n: 0, t: base.type.toLowerCase() }] }
  const diceText = () => { const m = new Map<number, number>(); pool().forEach(([f]) => m.set(f, (m.get(f) ?? 0) + 1)); return [...m].map(([f, n]) => `${n}d${f}`).join(' + ') }
  const grazes = ask.miss?.amount(dealt) ?? null
  // A save spell with targets goes to the DM, who rolls for the monsters. Nothing lands until then.
  const asking = aim?.save && ask.dmg && chosen.length > 0 ? aim.save : undefined
  const finish = (landed = true) => { const to = chosen.map(t => t.name === 'Yourself' ? 'themselves' : t.name).join(', '), missed = !landed && grazes ? ` ${ask.miss!.why} still deals ${grazes}.` : ''; tell([ask.hit !== undefined && total !== undefined ? `${ask.dmg ? 'attacks with' : 'rolls'} ${ask.title}: ${total}${crit && ask.dmg ? ' (critical hit)' : nat === 1 ? ' (natural 1)' : ''}` : `uses ${ask.title}${ask.dc ? ` (${ask.dc})` : ''}`, dealt !== undefined && (kinds.length > 1 ? `${split().map(x => `${x.n} ${x.t}`).join(' and ')} damage` : `${dealt} ${base.type || 'damage'}${/heal/i.test(base.type) || !base.type ? '' : ' damage'}`)].filter(Boolean).join(', ') + (to ? ` ${aim!.heal ? 'for' : landed ? 'on' : 'at'} ${to}${landed ? '' : ' and misses'}` : landed ? '' : ', and misses') + '.' + [...plus, ...on].filter(e => e.maneuver).map(e => ` ${e.label}${e.effect ? `: ${e.effect}` : ''}.`).join('') + missed, asking && dealt !== undefined ? { ask: { ...asking, by: dealt, parts: scaled(split(), Math.min(1000, dealt)), what: ask.title, to: chosen.map(t => t.id) } } : !landed && aim && !aim.heal && chosen.length ? { miss: { to: chosen[0].id, what: ask.title } } : undefined); if (dealt !== undefined && !aim) ask.apply?.(dealt); if (safe.length) tell(`keeps ${aim!.targets.filter(t => safe.includes(t.id)).map(t => t.name === 'Yourself' ? 'themselves' : t.name).join(' and ')} safe with Sculpt Spells.`); if (aim && chosen.length && !asking) aim.send(chosen.map(t => ({ id: t.id, by: Math.min(1000, landed ? +amount(t.id) || 0 : grazes ?? 0) })).filter(h => h.by > 0).map(h => aim.heal ? h : { ...h, parts: landed ? scaled(split(), h.by) : [{ ...split().find(x => x.t === base.type.toLowerCase()), t: base.type.toLowerCase(), n: h.by }] }), landed ? chosen.map(t => t.id) : []); done([...plus, ...on], { landed, crit, savage: savage && dmg !== null, rolled: total !== undefined, at: chosen, dealt, total, nat }) }
  const verdict = total !== undefined && nat! > 0 ? ask.verdict?.(total) : undefined
  const num = (v: string, max: number) => v.replace(/\D/g, '').slice(0, 3) && String(Math.min(max, +v.replace(/\D/g, '')))
  return <div className="roller">
    {aim && aim.targets.length > 0 && <section className="part"><h3>{aim.heal ? 'Who is it for?' : 'Who is it at?'} <small>{aim.many ? 'Tap all that apply' : 'Tap one'}</small></h3>
      {area && (touched && [...at].sort().join(' ') !== [...caught].sort().join(' ') ? <p className="help"><button className="link" onClick={() => setTouched(false)}>Use everyone in the {areaName(area)} on the map</button></p> : <p className="help" role="status">{caught.length ? `Picked from the ${areaName(area)} on the map. Tap a name to change it.` : `Nobody you can see is in the ${areaName(area)} on the map.`}</p>)}
      {[false, true].map(ally => { const l = aim.targets.filter(t => t.ally === ally); return l.length > 0 && <div key={+ally} className="filters targets">{!aim.heal && ally && <span className="help">Friends:</span>}{l.map(t => <button key={t.id} className={'filter' + (ally ? ' ally' : '')} aria-pressed={at.includes(t.id)} onClick={() => pick(t.id)}>{t.name}{!aim.heal && t.adv.length > 0 && <small> ★ Advantage</small>}</button>)}</div> })}
      {!aim.heal && ask.hit !== undefined && chosen.filter(t => t.adv.length || t.note.length).map(t => <p key={t.id} className="spell-note">{t.adv.length > 0 && <b>Advantage on {t.name}: {t.adv.join(', ')}. </b>}{t.note.join(' ')}</p>)}</section>}
    {!!aim?.sculpt && aim.targets.some(t => t.ally) && <section className="part"><h3>Keep safe <small>Sculpt Spells, up to {aim.sculpt}</small></h3><div className="filters targets">{aim.targets.filter(t => t.ally).map(t => <button key={t.id} className="filter ally" aria-pressed={safe.includes(t.id)} disabled={!safe.includes(t.id) && safe.length >= aim.sculpt!} onClick={() => setSafe(safe.includes(t.id) ? safe.filter(x => x !== t.id) : [...safe, t.id])}>{t.name}</button>)}</div><p className="help">They pass the save and take no damage.</p></section>}
    {ask.note && <p className="help">{ask.note}</p>}{ask.dc && <p>No attack roll. They make a <b>{ask.dc}</b>.</p>}
    {ask.hit !== undefined && <section className="part"><h3>{ask.dmg ? 'To hit' : 'Your roll'} <small>d20 {sign(ask.hit)}</small></h3>
      <div className="seg" role="group" aria-label="Advantage">{([[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']] as const).map(([a, n]) => <button key={a} aria-pressed={adv === a} onClick={() => lean(a)}>{n}</button>)}</div>
      <div className="throw"><button className="main" onClick={() => roll()}>{d20.length ? 'Reroll' : 'Roll for me'}</button><label>or type your d20<input inputMode="numeric" value={typed} placeholder="1–20" onChange={e => { setTyped(num(e.target.value, 20)); setD20([]) }} /></label></div>{adv !== 0 && !d20.length && <p className="help">Rolling at the table? Roll two d20s and type the {adv > 0 ? 'higher' : 'lower'} one.</p>}
      {d20.length > 0 && <div className="dice">{d20.slice(0, adv ? 2 : 1).map((v, i) => <button key={i} className={'die d20' + (v === nat ? '' : ' out')} aria-label={`d20 shows ${v}. Tap to reroll it.`} onClick={() => { const [n] = d20s(1); throwD20([n], adv, () => setD20(d20.map((x, j) => j === i ? n : x)), d20.slice(0, adv ? 2 : 1).filter((_, j) => j !== i)) }}>{v}</button>)}</div>}
      {ask.versus && ask.versus.length > 0 && <div className="filters">{ask.versus.map(v => <button key={v} className="filter boon" aria-pressed={vs === v} onClick={() => { const on = vs !== v; setVs(on ? v : ''); lean(on ? (ask.adv ?? 0) < 0 ? 0 : 1 : ask.adv ?? 0) }}>{v}</button>)}</div>}
      {ask.luck && (again ? <p className="help" role="status">Halfling Luck: you rolled a 1, so it was rolled again.</p> : typed === '1' && <p className="next">Halfling Luck: roll that 1 again and type the new number.</p>)}
      <div className="filters">{[4, 6, 8, 10, 12].map(f => { const l = `+d${f}`; const is = plus.some(p => p.label === l); return <button key={f} className="filter" aria-pressed={is} onClick={() => is ? setPlus(plus.filter(p => p.label !== l)) : addDie(l, f, () => setPlus([...plus, { label: l, dice: `1d${f}` }]))}>{l}{is ? `: ${bonusDice[l]}` : ''}</button> })}
        {[...ask.auto ?? [], ...ask.offer ?? []].map(e => { const is = plus.some(p => p.label === e.label); return <button key={e.label} className="filter boon" aria-pressed={is} onClick={() => is ? setPlus(plus.filter(p => p.label !== e.label)) : addDie(e.label, readDice(e.dice).dice[0], () => setPlus([...plus, e]))}>{e.label} <small>{is ? `+${bonusDice[e.label]}` : `+${e.dice}`}</small></button> })}
        {ask.hitExtras?.map(e => { const is = plus.some(p => p.label === e.label); return <button key={e.label} className="filter" aria-pressed={is} onClick={() => { if (is) return setPlus(plus.filter(p => p.label !== e.label)); addDie(e.label, readDice(e.dice).dice[0], () => setPlus([...plus, e])); if (on.some(x => x.maneuver)) { const gone = on.filter(x => x.maneuver).map(x => x.label); setOn(on.filter(x => !x.maneuver)); setDmg(dmg && dmg.filter(x => !gone.includes(x.from))) } }}>{e.label} <small>{is ? `+${bonusDice[e.label]}` : `+${e.dice}`}</small></button> })}</div>
      {total !== undefined && nat! > 0 && <p className="result" role="status"><b>{total}</b><span>{counts} {sign(ask.hit)}{extraHit ? ` + ${extraHit}` : ''}{ask.dmg && crit ? '. Critical hit! Max damage dice, plus your roll.' : ask.dmg && nat === 1 ? '. A natural 1 always misses.' : counts !== nat ? `. Your ${nat} counts as ${counts}.` : ''}{verdict && <strong className={verdict.ok ? 'up' : 'dn'}> {verdict.text}</strong>}</span></p>}
      {ask.mind && total !== undefined && nat! > 0 && (!mind ? <button className="filter boon" onClick={() => { const v = d(10); ask.mind!.use(); toss([{ of: 10, v }], () => setMind(v)) }}>Failed? Add 1d10 <small>Tactical Mind, uses a Second Wind</small></button>
        : <p className="help">Tactical Mind added {mind}. {kept ? 'You keep the Second Wind.' : <button className="link" onClick={() => { ask.mind!.back(); setKept(true) }}>Still failed? Keep your Second Wind</button>}</p>)}
      {lucky && total !== undefined && nat! > 0 && <button className="filter" onClick={inspire}>★ Use Heroic Inspiration to reroll</button>}
    </section>}
    {ask.dmg && <section className="part" ref={hurt}><h3>{/heal/i.test(ask.dmg) ? 'Healing' : 'Damage'} <small>{diceText()}{flat ? ` ${sign(flat)}` : ''} {base.type}</small></h3>
      {ask.grip && <><div className="seg two" role="group" aria-label="How you hold it">{([[1, 'One hand', ask.grip.one], [2, 'Two hands', ask.grip.two]] as const).map(([n, name, t]) => <button key={n} aria-pressed={hands === n} onClick={() => regrip(n)}>{name} <small>{t.replace(/ [a-z]+$/, '')}</small></button>)}</div>{ask.grip.thrown && hands === 2 && <p className="help">Throwing it? That takes one hand.</p>}</>}
      {ask.types && ask.types.length > 1 && <div className="filters" role="group" aria-label="Kind of damage">{ask.types.map(t => <button key={t} className="filter" aria-pressed={sort === t} onClick={() => { setSort(t); setTypedDmg({}) }}>{t.replace(/^./, c => c.toUpperCase())}</button>)}</div>}
      {ask.extras.length > 0 && <div className="filters">{ask.extras.map(e => <button key={e.label} className="filter" aria-pressed={on.some(x => x.label === e.label)} onClick={() => flipExtra(e)}>{e.label} <small>+{e.dice}{e.type && ` ${e.type}`}</small></button>)}</div>}
      {on.filter(e => e.maneuver).map(e => <p key={e.label} className="spell-note">{e.tip} {e.effect && <b>{e.effect}.</b>}</p>)}
      {ask.savage && <div className="filters"><button className="filter boon" aria-pressed={savage} onClick={() => setSavage(!savage)}>Savage Attacker: roll twice, keep the higher</button></div>}
      {savage && other !== null && dmg && <p className="help">The other roll of the weapon dice was {other}.</p>}
      <div className="throw"><button className={ask.hit === undefined || total !== undefined ? 'main' : 'quiet'} onClick={throwDmg}>{dmg ? 'Reroll' : 'Roll for me'}</button>{kinds.map(k => <label key={k}>{kinds.length > 1 ? `or your ${k || 'other'} dice` : 'or type your dice'}<input inputMode="numeric" value={typedDmg[k] ?? ''} placeholder="Dice total" onChange={e => { setTypedDmg({ ...typedDmg, [k]: num(e.target.value, 999) }); setDmg(null) }} /></label>)}</div>
      {dmg && <div className="dice">{dmg.map((x, i) => <button key={i} className="die" aria-label={`d${x.of} shows ${x.v}. Tap to reroll it.`} onClick={() => { const v = throwOne(x.of, x.from); toss([{ of: x.of, v }], () => setDmg(dmg.map((y, j) => j === i ? { ...y, v } : y))) }}>{x.v}<small>d{x.of}</small></button>)}</div>}
      {dealt !== undefined && <><p className="result" role="status"><b>{dealt}</b><span>{kinds.length > 1 ? split().map(x => `${x.n} ${x.t}`).join(' + ') : base.type}{max ? `, with ${max} for the critical hit${flat - max ? ` and ${sign(flat - max)}` : ''} already added` : flat ? `, with ${sign(flat)} already added` : ''}</span></p>{ask.dc && !chosen.length && <button className="filter" aria-pressed={half} onClick={() => setHalf(!half)}>They saved: half</button>}</>}
    </section>}
    {!asking && chosen.length > 0 && dealt !== undefined && (aim!.many && chosen.length > 1 || ask.dc) && <ul className="amounts">{chosen.map(t => <li key={t.id}><span>{t.name}</span><input inputMode="numeric" aria-label={`Amount for ${t.name}`} value={amount(t.id)} onChange={e => setOwn({ ...own, [t.id]: num(e.target.value, 999) })} />{ask.dc && <><button className="filter" onClick={() => setOwn({ ...own, [t.id]: String(Math.floor(dealt / 2)) })}>Half</button><button className="filter" onClick={() => setOwn({ ...own, [t.id]: '0' })}>None</button></>}</li>)}</ul>}
    <button className="main wide" disabled={ask.hit !== undefined && (total === undefined || nat === 0) || chosen.length > 0 && !!ask.dmg && dealt === undefined} onClick={() => finish()}>{asking && dealt !== undefined ? 'Send to the DM for saves' : chosen.length && dealt !== undefined ? aim!.heal ? 'Heal them' : ask.hit !== undefined ? 'It hit: apply the damage' : 'Apply the damage' : ask.asks ? 'It hit' : verdict ? 'Done' : 'Done, tell the DM'}</button>
    {(chosen.length > 0 && !aim!.heal || ask.asks) && ask.hit !== undefined && total !== undefined && <button className="quiet wide" onClick={() => finish(false)}>{ask.miss && grazes !== 0 ? `It missed: ${ask.miss.why} still deals ${grazes ?? 'half'}` : 'It missed'}</button>}
  </div>
}
