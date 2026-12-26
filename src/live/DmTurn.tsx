import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { readySpells, sign } from '../rules/engine'
import { abName } from '../rules/meta'
import { Rules } from '../ui/bits'
import type { Spell } from '../rules/data'
import type { Character } from '../rules/character'
import { look } from './aim'
import type { DmProps } from './Dm'
import { GroupSave } from './DmSave'
import { attacksOf, borrowed, LAIR, readCasting, readLines, readMove, readMoves, sayDice, SETS, spellMove, spellsIn, sumOf, throwDamage, type Dmg, type Move, type Thrown } from './moves'
import { CONDITIONS, condName, Pips } from './parts'
import { recharge, setSpent, useSpent, type Spent } from './spent'
import { StatBlock } from './StatBlock'
import type { Foe, Line, Monster, Player } from './types'

type Who = { id: string; name: string; ac: number; hp: number; to: { player: string } | { foe: string }; conditions: string[]; x?: Player; f?: Foe }
type Block = (f: Foe) => Monster | undefined
type Go = (m: Move, spend: () => void, at?: string[]) => void
const d20 = () => 1 + Math.floor(Math.random() * 20)
const plus = (n: number) => n < 0 ? `− ${-n}` : `+ ${n}`
const cap = (t: string) => t.replace(/^./, c => c.toUpperCase())
/** What one tap on a move spends. from is the part of the stat block it sits in. */
function spend(id: string, from: string, m: Move, key = m.name) {
  setSpent(id, ({ back: { [key]: _, ...back }, ...s }) => ({ ...s, back, last: m.name, ...(m.limit || key !== m.name ? { used: { ...s.used, [key]: (s.used[key] ?? 0) + 1 } } : {}), ...(from === 'legendary' ? { leg: s.leg + m.cost } : from === 'reactions' ? { react: true } : from === 'actions' && m.atk ? { atk: s.atk + 1 } : {}) }))
}

/** The buttons a move has: an attack, a saving throw, or plain damage. */
function Tap({ m, off, go }: { m: Move; off?: boolean; go: () => void }) {
  const dice = sayDice((m.atk ?? m.save ?? m.dmg)?.list ?? []); if (!m.atk && !m.save && !m.dmg) return null
  return <button className="tap" disabled={off} onClick={go}>{m.atk ? <>Attack <b>{sign(m.atk.hit)}</b></> : m.save ? <>{abName(m.save.ab)} save <b>DC {m.save.dc}</b></> : <>Damage</>}{dice && <small>{dice}</small>}</button>
}
function Row({ id, m, from, spent, go, others = [], cast, children }: { id: string; m: Move; from: string; spent: Spent; go: Go; others?: Move[]; cast?: (x: Spell) => Move; children?: ReactNode }) {
  const used = spent.used[m.name] ?? 0, out = !!m.limit && used >= m.limit.n, rolled = spent.back[m.name], from_ = borrowed(m, others), spells = cast ? spellsIn(m).map(cast).filter(v => v.atk || v.save || v.dmg) : [], pay = () => spend(id, from, m)
  return <div className={'mv' + (out ? ' out' : '')}><div className="mv-top"><b>{m.title || 'Lair action'}</b>{m.cost > 1 && <small>costs {m.cost}</small>}
    {m.limit && <Pips max={m.limit.n} used={used} label={m.title} set={n => setSpent(id, s => ({ ...s, used: { ...s.used, [m.name]: n } }))} />}
    {m.limit?.at && (out || rolled) ? <small>{rolled ? `Rolled ${rolled}: ${out ? 'not back yet' : 'it’s back'}` : `Comes back on ${m.limit.at === 6 ? 'a 6' : `${m.limit.at} to 6`}`}</small> : null}
    <span className="push" /><Tap m={m} off={out} go={() => go(m, pay)} />
    {from_.map(b => { const gone = !!b.limit && (spent.used[b.name] ?? 0) >= b.limit.n; return <span key={b.name} className="via"><small>{b.title}</small><Tap m={b} off={gone} go={() => go(b, () => { spend(id, from, m); if (b.limit) spend(id, '', b) })} /></span> })}
    {spells.map(v => <span key={v.name} className="via"><small>{v.title}</small><Tap m={v} off={out} go={() => go(v, pay)} /></span>)}
    {(from === 'legendary' || m.limit) && !m.atk && !m.save && !m.dmg && !from_.length && !spells.length && <button className="tap" disabled={out} onClick={pay}>Use it</button>}{children}</div>
    <p>{/^spellcasting/i.test(m.name) ? m.text.split('\n')[0].replace(/:$/, '.') : m.text}</p></div>
}

/** The d6 at the start of its turn for a move that recharges: thrown here, or typed in from the table. */
function Recharge({ m, roll }: { m: Move; roll: (n: number) => void }) {
  const [t, setT] = useState(''), at = m.limit!.at!, n = +t
  return <form className="recharge" onSubmit={e => { e.preventDefault(); if (n) roll(n) }}><span><b>{m.title}</b> comes back on {at === 6 ? 'a 6' : `${at} to 6`}</span><span className="push" /><button type="button" className="tap" onClick={() => roll(1 + Math.floor(Math.random() * 6))}>Roll the d6</button><label>or your d6<input inputMode="numeric" value={t} placeholder="1–6" onChange={e => setT(e.target.value.replace(/[^1-6]/g, '').slice(-1))} /></label>{n > 0 && <button className="tap">{n >= at ? 'It’s back' : 'Not yet'}</button>}</form>
}

/** A monster's whole turn, run from its own stat block: tap a move, tap a target, roll, apply. */
export function MonsterSheet({ f, m, on, block, sheetOf, ...p }: DmProps & { f: Foe; m: Monster; on: boolean; block: Block; sheetOf: (x: Player) => Character | null }) {
  const { s, act, show, close } = p, spent = useSpent(f.id), [pick, setPick] = useState<{ m: Move; spend: () => void; n: number; at?: string[] } | null>(null), [at, setAt] = useState<string[]>([])
  const parts = useMemo(() => ({ actions: readMoves(m, m.actions), bonus: readMoves(m, m.bonus), reactions: readMoves(m, m.reactions), legendary: readMoves(m, m.legendary), lair: readMoves(m, m.lair) }), [m])
  const cast = useMemo(() => readCasting([...m.traits ?? [], ...m.actions ?? [], ...m.bonus ?? []]), [m]), traits = useMemo(() => (m.traits ?? []).map(readMove).filter(v => v.limit), [m]), of = attacksOf(m)
  const go: Go = (v, pay, who) => {
    if (v.atk || v.dmg) return setPick({ m: v, spend: pay, n: (pick?.n ?? 0) + 1, at: who })
    if (v.save) return show({ title: `${f.name}: ${v.title}`, body: <GroupSave s={s} block={block} act={act} close={close} move={v} who={who} done={pay} /> })
  }
  const dcIn = (v: Move) => +(v.text.match(/spell save DC (\d+)/i)?.[1] ?? 0) || undefined
  const group = (n: string, k: keyof typeof parts, side?: ReactNode) => parts[k].length > 0 && <section><h4>{n}{side}</h4>{parts[k].map((v, i) => <Row key={i} id={f.id} m={v} from={k} spent={spent} go={go} others={/^multi/i.test(v.name) ? [] : parts.actions} cast={x => spellMove(x, { dc: cast?.dc ?? dcIn(v), hit: cast?.hit, rows: [] }, m.cr)} />)}</section>
  // What it can do on someone else's turn comes first while it isn't its own.
  const offTurn = <>{group('Legendary actions', 'legendary', <Pips max={3} used={Math.min(3, spent.leg)} label="legendary action" set={leg => setSpent(f.id, x => ({ ...x, leg }))} />)}{group('Reactions', 'reactions', <button className="tap" aria-pressed={spent.react} onClick={() => setSpent(f.id, x => ({ ...x, react: !x.react }))}>{spent.react ? 'Reaction used' : 'Reaction ready'}</button>)}</>
  return <div className="mt"><div>
    {on && <p className="mt-count">Attacks this turn: <b>{spent.atk}</b>{of ? ` of ${of}` : ''}{spent.atk > 0 && <button className="link" onClick={() => setSpent(f.id, x => ({ ...x, atk: Math.max(0, x.atk - 1) }))}>Take one back</button>}</p>}
    {on && [...parts.actions, ...parts.bonus, ...parts.reactions].filter(v => spent.due.includes(v.name) && spent.used[v.name]).map(v => <Recharge key={v.name} m={v} roll={n => setSpent(f.id, x => recharge(x, v, n))} />)}
    {pick && <Strike key={pick.n} f={f} v={pick.m} at={pick.at ?? at} setAt={setAt} spend={pick.spend} shut={() => setPick(null)} next={who => go({ ...pick.m, atk: undefined }, () => undefined, who)} sheetOf={sheetOf} {...p} />}
    {!on && offTurn}{group('Actions', 'actions')}
    {cast && cast.rows.length > 0 && <section><h4>Spells<small>{[cast.dc && `save DC ${cast.dc}`, cast.hit !== undefined && `${sign(cast.hit)} to hit`].filter(Boolean).join(', ')}</small></h4>
      {cast.rows.map(r => { const key = 'row:' + r.label, used = spent.used[key] ?? 0; return <div key={r.label} className="mv spellrow"><small>{r.label.replace(/ each$/i, ' each')}{!r.each && r.n && <Pips max={r.n} used={used} label={r.label} set={n => setSpent(f.id, x => ({ ...x, used: { ...x.used, [key]: n } }))} />}</small>
        <div>{r.spells.map(x => { const k = r.each ? 'sp:' + x.name : key, left = r.n ? r.n - (spent.used[k] ?? 0) : 1, v = x.spell && spellMove(x.spell, cast, m.cr), roll = v && (v.atk || v.save || v.dmg), pay = () => { if (r.n) spend(f.id, '', v!, k) }
          return <button key={x.name} className="tap" disabled={!x.spell} aria-label={`${x.name}${left < 1 ? ', used up' : ''}`} onClick={() => show({ title: x.name, body: <><Rules text={x.spell!.text} /><div className="stack">{roll && <button className="main" disabled={left < 1} onClick={() => { close(); go(v, pay) }}>{v.atk ? 'Roll the attack' : v.save ? 'Ask for saves' : 'Roll the damage'}</button>}{!roll && r.n && <button className="main" disabled={left < 1} onClick={() => { close(); pay() }}>Cast it</button>}{left < 1 && <button className="quiet" onClick={() => { close(); setSpent(f.id, y => ({ ...y, used: { ...y.used, [k]: Math.max(0, (y.used[k] ?? 1) - 1) } })) }}>Used up. Give one back</button>}</div></> })}><span className={left < 1 ? 'gone' : ''}>{x.name}</span>{r.each && r.n && r.n > 1 ? <small>{left} of {r.n}</small> : null}</button> })}</div></div> })}</section>}
    {group('Bonus actions', 'bonus')}
    {on && offTurn}
    {group('Lair actions', 'lair')}
    {on && <button className="tap wide" onClick={() => void act('next')}>⏭ Next turn</button>}</div>
    <div>{traits.map(v => <div key={v.name} className="mv"><div className="mv-top"><b>{v.title}</b><span className="push" /><Pips max={v.limit!.n} used={spent.used[v.name] ?? 0} label={v.title} set={n => setSpent(f.id, x => ({ ...x, used: { ...x.used, [v.name]: n } }))} /></div></div>)}<StatBlock m={m} calm /></div></div>
}

/** Reasons an attack has Advantage or Disadvantage that the board already knows. */
export function lean(f: Pick<Foe, 'conditions'>, t: Pick<Who, 'id' | 'name' | 'conditions' | 'x'>, melee: boolean) {
  const adv: string[] = [], dis: string[] = [], has = (l: string[], c: string) => l.some(k => k.split(':')[0] === c), its = look(t.id, t.name, false, t.conditions)
  adv.push(...its.adv.map(a => `${t.name} is ${a === 'Guiding Bolt' ? 'lit by Guiding Bolt' : a === 'Faerie Fire' ? 'lit by Faerie Fire' : a}`))
  if (has(t.conditions, 'prone')) (melee ? adv : dis).push(`${t.name} is Prone`)
  if (has(t.conditions, 'invisible') && !has(t.conditions, 'faerie-fire')) dis.push(`${t.name} is Invisible`)
  if (t.x?.used?.turn?.on?.some(o => o.startsWith('dodge:'))) dis.push(`${t.name} is Dodging`)
  if (has(f.conditions, 'invisible')) adv.push('it is Invisible')
  for (const c of ['blinded', 'frightened', 'poisoned', 'prone', 'restrained']) if (has(f.conditions, c)) dis.push(`it is ${CONDITIONS[c][0]}`)
  return { adv, dis, at: +(adv.length > 0) - +(dis.length > 0), close: melee && ['paralyzed', 'unconscious'].some(c => has(t.conditions, c)) }
}

/** One attack, or damage with no roll to hit, from this creature. Everything it needs is live, so a Shield from a player's phone changes the answer at once. */
function Strike({ f, v, at, setAt, spend, shut, next, sheetOf, s, act, say }: DmProps & { f: Foe; v: Move; at: string[]; setAt: (l: string[]) => void; spend: () => void; shut: () => void; next: (who: string[]) => void; sheetOf: (x: Player) => Character | null }) {
  const a = v.atk, hurt = (a ?? v.dmg)!, melee = /\bmelee\b/i.test(v.text) && !/\bor ranged\b/i.test(v.text.slice(0, 40))
  const all = useMemo((): Who[] => { const out: Who[] = [], here = s.players.filter(x => s.foes.some(y => y.player_id === x.id)); for (const x of here.length ? here : s.players) out.push({ id: x.id, name: x.name, ac: x.ac ?? 10, hp: x.hp, to: { player: x.id }, conditions: x.conditions, x })
    for (const y of s.foes) if (y.kind === 'monster' && y.id !== f.id && (y.hp ?? 1) > 0) out.push({ id: y.id, name: y.name, ac: y.ac ?? 10, hp: y.hp ?? 0, to: { foe: y.id }, conditions: y.conditions, f: y }); return out }, [s.players, s.foes, f.id])
  const chosen = all.filter(t => at.includes(t.id)).slice(0, a ? 1 : 99), t = chosen[0], why = t && a ? lean(f, t, melee) : null
  const [adv, setAdv] = useState<number | null>(null), [two, setTwo] = useState<number[]>([]), [typed, setTyped] = useState(''), [thrown, setThrown] = useState<Thrown[] | null>(null), [own, setOwn] = useState(''), [half, setHalf] = useState(false)
  const [on, setOn] = useState<Record<number, boolean>>({}), [critical, setCritical] = useState<boolean | null>(null), [conds, setConds] = useState(hurt.maybe ? [] : hurt.conds), [bane, setBane] = useState(0), [did, setDid] = useState<{ text: string; who: string[] } | null>(null)
  const way = adv ?? why?.at ?? 0, nat = typed ? +typed : two.length ? way > 0 ? Math.max(...two) : way < 0 ? Math.min(...two) : two[0] : undefined, total = nat === undefined || !a ? undefined : nat + a.hit - bane
  // Damage "if the attack roll had Advantage" joins in by itself. A second way to deal the damage, such as two hands, replaces the first.
  const isOn = (i: number, d: Dmg) => on[i] ?? (!!d.when && /advantage/i.test(d.when) && way > 0), swap = hurt.list.findIndex((d, i) => d.or && isOn(i, d))
  const counts = (i: number) => { const d = hurt.list[i]; return d.or ? i === swap : i === 0 ? swap < 0 : d.when ? isOn(i, d) : true }
  const hits = !a || total !== undefined && nat !== 1 && (nat === 20 || !!t && total >= t.ac), crit = !!a && (critical ?? (nat === 20 || hits && !!why?.close)), live = thrown?.filter((_, i) => counts(i)), sum = own !== '' ? +own : live ? sumOf(live, crit) : undefined, by = sum === undefined ? 0 : half ? Math.floor(sum / 2) : sum
  const roll = () => { setTyped(''); setOwn(''); setDid(null); setCritical(null); setTwo([d20(), d20()]); setBane(f.conditions.some(c => c.split(':')[0] === 'bane') ? 1 + Math.floor(Math.random() * 4) : 0); setThrown(throwDamage(hurt.list)) }
  // The answer can land below the fold, so bring its buttons up.
  const end = useRef<HTMLDivElement>(null); useEffect(() => { if (thrown) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [thrown])
  const again = () => { setTwo([]); setTyped(''); setThrown(null); setOwn(''); setAdv(null); setCritical(null); setHalf(false) }
  const land = async () => {
    const names = chosen.map(x => x.name).join(', ')
    for (const x of chosen) {
      // Conditions go first: dropping to 0 hit points ends concentration, and a list sent afterwards would bring it back.
      const more = conds.filter(c => !x.conditions.includes(c)); if (more.length && !await act('conditions', { ...x.to, list: [...x.conditions, ...more] })) return
      const y = x.x ?? x.f!
      if (by > 0 && !await act('hp', { ...x.to, by: -by }, { text: `${x.name}: ${by} damage.`, act: 'sethp', a: { ...x.to, undo: true, hp: y.hp, temp: y.temp ?? 0, ...(x.x ? { conditions: x.x.conditions, deaths: x.x.deaths } : {}) } })) return
    }
    spend(); again(); setDid({ text: `${names} took ${by}${conds.length ? ` and is ${conds.map(condName).join(' and ')}` : ''}.`, who: chosen.map(x => x.id) })
  }
  const miss = () => { spend(); again(); setDid({ text: `Missed ${t?.name ?? ''}.`, who: [] }); say(`${f.name} missed${t ? ` ${t.name}` : ''}.`) }
  const pick = (id: string) => { setAt(a ? [id] : at.includes(id) ? at.filter(x => x !== id) : [...at, id]); setAdv(null); setDid(null) }
  // Shield is worth a word before the damage lands, because players forget they have it.
  const shield = useMemo(() => { if (!a || !hits || nat === 20 || total === undefined || !t?.x || total >= t.ac + 5 || t.x.used?.turn?.reaction || t.x.used?.turn?.on?.includes('shield:reaction')) return false
    try { const c = sheetOf(t.x); return !!c && readySpells(c).some(x => x.id === 'shield') } catch { return false } }, [a, hits, nat, total, t, sheetOf])
  const num = (x: string, most: number) => { const n = x.replace(/\D/g, '').slice(0, 3); return n && String(Math.min(most, +n)) }
  return <section className="strike" aria-label={`${f.name}: ${v.title}`}><h4>{v.title}<small>{a ? `${sign(a.hit)} to hit` : 'No attack roll'}{hurt.list.length ? `, ${sayDice(hurt.list)}` : ''}</small><button className="tap" onClick={shut}>Close</button></h4>
    <div className="filters targets">{all.map(x => <button key={x.id} className={'filter' + (x.x ? ' ally' : '')} aria-pressed={chosen.includes(x)} onClick={() => pick(x.id)}>{x.name} <small>AC {x.ac}, {x.hp} HP</small></button>)}</div>
    {why && [...why.adv.map(w => ['Advantage', w]), ...why.dis.map(w => ['Disadvantage', w])].map(([k, w]) => <p key={k + w} className="spell-note"><b>{k}:</b> {w}.</p>)}
    <div className="strike-go">{a && <div className="seg" role="group" aria-label="Advantage">{([[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']] as const).map(([k, n]) => <button key={k} aria-pressed={way === k} onClick={() => setAdv(k)}>{n}</button>)}</div>}
      <button className={thrown ? 'quiet' : 'main'} disabled={!chosen.length} onClick={roll}>{!chosen.length ? 'Pick who it’s at' : thrown ? 'Reroll' : a ? 'Roll the attack' : 'Roll the damage'}</button>
      {a && <label>or your d20<input inputMode="numeric" value={typed} placeholder="1–20" disabled={!t} onChange={e => { setTyped(num(e.target.value, 20)); setTwo([]); setDid(null); if (!thrown) setThrown(throwDamage(hurt.list)) }} /></label>}</div>
    {did && <p className="mt-did" role="status"><b>{did.text}</b>{v.save && did.who.length > 0 && <button className="tap" onClick={() => next(did.who)}>Now their {abName(v.save.ab)} save <b>DC {v.save.dc}</b></button>}</p>}
    {thrown && chosen.length > 0 && (!a || nat !== undefined && nat > 0) && <>
      {a && <p className={'result' + (hits ? '' : ' no')} role="status"><b>{total}</b><span><strong>{nat === 1 ? 'A natural 1 always misses' : hits ? crit ? 'Critical hit' : 'It hits' : 'It misses'}</strong> {nat} {plus(a.hit)}{bane > 0 && ` − ${bane} from Bane`} against AC {t.ac}{two.length && way && !typed ? `. Dice: ${two.join(' and ')}` : ''}</span></p>}
      {shield && <p className="spell-note"><b>{t.name} could cast Shield.</b> It would turn this into a miss. If they do, the answer here changes by itself.</p>}
      {hurt.list.length > 0 && <div className="strike-dmg"><label>Damage<input inputMode="numeric" value={own !== '' ? own : String(sum ?? '')} onChange={e => setOwn(num(e.target.value, 999))} /></label>
        <p>{own === '' && live!.map((x, i) => <span key={i}>{x.rolls.length ? `${x.part.dice.replace(/[+-].*/, '')}${crit ? ' twice:' : ' rolled'} ${[...x.rolls, ...(crit ? x.more : [])].join(' + ')}` : ''}{x.flat ? ` ${x.rolls.length ? plus(x.flat) : x.flat}` : ''} {x.part.type}</span>)}</p>
        <div className="filters"><button className="filter" aria-pressed={half} onClick={() => setHalf(!half)}>Resists: half</button>{a && <button className="filter" aria-pressed={crit} onClick={() => setCritical(!crit)}>Critical</button>}{hurt.list.map((d, i) => (d.when || d.or) && <button key={i} className="filter" aria-pressed={d.or ? i === swap : isOn(i, d)} onClick={() => { setOwn(''); setOn({ ...on, [i]: d.or ? i !== swap : !isOn(i, d) }) }}>{d.or ? 'Instead' : 'Add'} {d.dice} {d.type} <small>{d.or === 'instead' ? '' : d.or ?? d.when}</small></button>)}</div></div>}
      {hurt.conds.length > 0 && <div className="filters"><span className="help">{hurt.maybe ? 'If the text above applies:' : 'Also makes them:'}</span>{hurt.conds.map(c => <button key={c} className="filter" aria-pressed={conds.includes(c)} onClick={() => setConds(conds.includes(c) ? conds.filter(x => x !== c) : [...conds, c])}>{condName(c)}</button>)}</div>}
      <div className="strike-end" ref={end}>{hits ? <><button className="main" disabled={!by && hurt.list.length > 0} onClick={() => void land()}>{hurt.list.length ? `${by} damage to ${chosen.map(x => x.name).join(', ')}` : `It hit ${t?.name}`}</button>{a && <button className="quiet" onClick={miss}>It missed</button>}</> : <><button className="main" onClick={miss}>It missed</button><button className="quiet" onClick={() => void land()}>{hurt.list.length ? `It hit anyway: ${by} damage` : 'It hit anyway'}</button></>}</div></>}
  </section>
}

/** The lair's own turn. Its actions live in the lair's notes as plain paragraphs, so they save and load with the encounter. */
export function LairSheet({ f, block, ...p }: DmProps & { f: Foe; block: Block }) {
  const { s, act, show, close, say } = p, spent = useSpent(f.id), lines = readLines(f.notes ?? ''), moves = lines.map(readMove), [pick, setPick] = useState<{ m: Move; n: number } | null>(null), [at, setAt] = useState<string[]>([])
  const join = (l: Line[]) => l.map(([n, t]) => n ? `${n}. ${t}` : t).join('\n')
  const write = (l: Line[]) => { const notes = join(l); if (notes.length > 2000) return say('That is more than the lair can hold. Shorten or remove one first.'); void act('foe', { id: f.id, notes }) }
  const go: Go = (v, pay) => v.save && !v.atk ? show({ title: `Lair: ${v.title || 'lair action'}`, body: <GroupSave s={s} block={block} act={act} close={close} move={v} done={pay} /> }) : setPick({ m: v, n: (pick?.n ?? 0) + 1 })
  const theirs = s.foes.flatMap(x => { const m = x.kind === 'monster' ? block(x) : undefined; return m?.lair?.length ? [m] : [] }).filter((m, i, l) => l.findIndex(y => y.id === m.id) === i)
  const add = (l: Line[]) => { close(); write([...lines, ...l]) }
  return <div className="mt lair-turn"><div>
    {pick && <Strike key={pick.n} f={f} v={pick.m} at={at} setAt={setAt} spend={() => spend(f.id, 'lair', pick.m)} shut={() => setPick(null)} next={who => show({ title: `Lair: ${pick.m.title}`, body: <GroupSave s={s} block={block} act={act} close={close} move={pick.m} who={who} /> })} sheetOf={() => null} {...p} />}
    {moves.map((v, i) => <Row key={i} id={f.id} m={v} from="lair" spent={spent} go={go}>{spent.last === v.name && <small>used last</small>}{!v.save && !v.atk && !v.dmg && <button className="tap" onClick={() => spend(f.id, 'lair', v)}>Use it</button>}<button className="tap danger" aria-label={`Remove ${v.title || 'this lair action'}`} onClick={() => void act('foe', { id: f.id, notes: join(lines.filter((_, j) => j !== i)) }, { text: `Removed ${v.title || 'a lair action'}.`, act: 'foe', a: { id: f.id, notes: f.notes ?? '' } })}>✕</button></Row>)}
    {!moves.length && <p className="help">No lair actions yet. Add a ready-made one, or make your own.</p>}
    <div className="filters"><button className="tap" onClick={() => show({ title: 'Add a lair action', body: <AddLair have={lines} theirs={theirs} add={add} /> })}>+ Lair action</button>{lines.length > 0 && <button className="tap" onClick={() => show({ title: 'Lair actions as text', body: <LairText value={f.notes ?? ''} save={t => { close(); void act('foe', { id: f.id, notes: t }) }} /> })}>Edit the text</button>}</div></div></div>
}
function LairText({ value, save }: { value: string; save: (t: string) => void }) {
  const [t, setT] = useState(value)
  return <><p className="help">One action on each line: a name, a period, then what it does. “DC 15 Dexterity saving throw” and “10 (3d6) fire damage” become buttons.</p><textarea rows={10} maxLength={2000} aria-label="Lair actions" value={t} onChange={e => setT(e.target.value)} /><button className="main wide" onClick={() => save(t)}>Save</button></>
}
function AddLair({ have, theirs, add }: { have: Line[]; theirs: Monster[]; add: (l: Line[]) => void }) {
  const [v, setV] = useState({ name: '', text: '', ab: 'dex', dc: '15', dice: '', type: 'fire', cond: '', half: true }), put = (x: Partial<typeof v>) => setV({ ...v, ...x }), dice = v.dice.replace(/\s/g, '').match(/^(\d{1,2}d\d{1,3}([+-]\d+)?|\d{1,3})$/i)?.[0].toLowerCase(), bad = !!v.dice.trim() && !dice
  const does = [v.text.trim().replace(/([^.!?])$/, '$1.'), v.ab && `DC ${v.dc || 10} ${abName(v.ab)} saving throw`].filter(Boolean).join(' ')
  const ends = !v.ab ? dice ? `Everyone caught in it takes ${dice} ${v.type} damage${v.cond ? ` and is ${v.cond}` : ''}.` : v.cond ? `Everyone caught in it is ${v.cond}.` : '' : dice ? `, taking ${dice} ${v.type} damage${v.cond ? ` and becoming ${v.cond}` : ''} on a failed save${v.half ? ', or half as much damage on a success' : ''}.` : v.cond ? ` or be ${v.cond}.` : '.'
  const made: Line = [v.name.trim().replace(/[.:]/g, ''), (does + (v.ab ? '' : ' ') + ends).trim()]
  return <div className="addlair">{theirs.map(m => <section key={m.id}><h3>{m.name}’s lair</h3>{m.lair!.map((l, i) => <button key={i} className="lairpick" disabled={have.some(h => h[1] === l[1])} onClick={() => add([l])}><b>{l[0] || 'Lair action'}</b><small>{l[1]}</small></button>)}</section>)}
    <h3>Ready-made</h3><div className="lairpicks">{LAIR.map(l => <button key={l[0]} className="lairpick" disabled={have.some(h => h[0] === l[0])} onClick={() => add([l])}><b>{l[0]}</b><small>{l[1]}</small></button>)}</div>
    <h3>Or make your own</h3><label className="field">Name<input value={v.name} maxLength={50} placeholder="Boiling mud" onChange={e => put({ name: e.target.value })} /></label><label className="field">What happens<input value={v.text} maxLength={300} placeholder="Mud bursts up through the floor" onChange={e => put({ text: e.target.value })} /></label>
    <div className="quick"><label>Save<select value={v.ab} onChange={e => put({ ab: e.target.value })}><option value="">No save</option>{['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => <option key={a} value={a}>{abName(a)}</option>)}</select></label>{v.ab && <label>DC<input inputMode="numeric" value={v.dc} onChange={e => put({ dc: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>}
      <label>Damage dice<input value={v.dice} placeholder="3d6" onChange={e => put({ dice: e.target.value })} /></label><label>Damage type<select value={v.type} onChange={e => put({ type: e.target.value })}>{['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'].map(t => <option key={t} value={t}>{cap(t)}</option>)}</select></label>
      <label>{v.ab ? 'If they fail, they’re' : 'It makes them'}<select value={v.cond} onChange={e => put({ cond: e.target.value })}><option value="">Nothing extra</option>{SETS.map(c => <option key={c} value={c}>{CONDITIONS[c][0]}</option>)}</select></label></div>
    {v.ab && dice && <div className="filters"><button className="filter" aria-pressed={v.half} onClick={() => put({ half: !v.half })}>Half damage on a save</button></div>}
    {bad && <p className="reason">Write dice like 3d6 or 2d8+4.</p>}<button className="main wide" disabled={!made[0] || !made[1] || bad} onClick={() => add([made])}>Add it</button></div>
}
