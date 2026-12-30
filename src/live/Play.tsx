import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pop, Rules, type Sheet } from '../ui/bits'
import type { Character } from '../rules/character'
import { byLevel, levelBox, SpellCard, SpellRow } from '../ui/SpellCard'
import { D, SPELL, WEAPON } from '../rules/data'
import { adept, attacks, casting, features, hasFeat, maneuvers, maneuverSave, readySpells, resources, sign, slots, spellDice, subclassHits, subclassId, type Attack, type Held as Feature, type When } from '../rules/engine'
import { MASTERY_LINE, abName } from '../rules/meta'
import { MANEUVER, superiority } from '../rules/battle-master'
import { ManeuverSave, maneuverUse, spellNumbers } from '../ui/SheetView'
import { Gear } from './Bag'
import { canWear } from './items'
import { asExtra, isLight, mark as note, onHit, onMiss, owed, partners, vexed } from './mastery'
import { areaName, enemies, friends, isArea, useArea, type Aim } from './aim'
import { boons, boost, spendBoons, startAt, BOON, type Boon, type BoonKind } from './boons'
import { CheckPad } from './Check'
import { ArcaneRecovery, canRecover, Font, knows, lucky, MajestyBack, Mantle } from './powers'
import { hitDice, ShortRest } from './HitDice'
import { coatAfter, coatKey, coatOn, gripKey, itemVs, swapAfter, swapKey } from './magic'
import { addsType, ignores, second } from './harm'
import { CoatPick } from './Coat'
import { MagicItems, PlainRest } from './Magic'
import { Bar, Conditions, Pips, Section, Star, condName } from './parts'
import { FoldAll, Part } from '../ui/folds'
import { Paper } from './Paper'
import { readDice, Roller, type Extra, type Rolled } from './Roller'
import { Menu, SLOT, type Slot } from './Menu'
import { toss } from './dice'
import { attacked, attacksLeft, attacksPer, dashes, did, lasting, spent, unready } from './turn'
import type { Act, Counter, Held, Player, State, Turn, Used } from './types'

export type Props = { s: State; me: Player; c: Character | null; bag: Held[]; act: Act; show: (s: Sheet) => void; close: () => void; toBag: () => void; toSheet: () => void }
const HEALTH = { fresh: 'Unhurt', hurt: 'Hurt', bloodied: 'Bloodied', down: 'Down', '': '' }
/** Where this character's turn stands, and everything they can do with it. Each view that shows the turn has its own. */
export function useTurn(p: Props, moved?: () => void) {
  const { s, me, c, act } = p, used = me.used ?? {}, turn = used.turn ?? {}, foe = s.foes.find(f => f.player_id === me.id), mine = !!foe && s.turn === foe.id
  const use = (set: Record<string, unknown>) => { if (set.turn) moved?.(); return act('used', { set }) }
  const off = s.fighting && !!s.turn && !mine, live = useRef<Now>({ used, turn, off }); live.current = { used, turn, off }
  const tell = (text: string, extra?: object) => void act('roll', { text, ...extra })
  const given = boons(me, s.players), spend = (set: Record<string, unknown>) => void act('used', { set })
  const insp = used.insp ? () => { void use({ insp: null }); tell('uses Heroic Inspiration.') } : undefined
  const m = c && movesOf({ ...p, c, use, tell, insp, given, now: () => live.current })
  return { used, turn, foe, mine, off, use, tell, given, spend, insp, m }
}
export function Play(p: Props) {
  const { s, me, c, act, show, close } = p, [opened, setOpened] = useState<string[]>([]), { used, turn, foe, mine, off, use, tell, given, spend, insp, m } = useTurn(p, () => setOpened([]))
  const table = useRef({ me, s }); table.current = { me, s }
  // Whatever this turn has used up folds away, so what is left stands out. A tap opens it again, until the next thing is used or the turn moves on.
  useEffect(() => setOpened([]), [s.turn, turn.action, turn.bonus, turn.reaction])
  const [menu, setMenu] = useState<Slot | null>(null), shut = () => setMenu(null)
  return <>
    <Health me={me} act={act} show={show} close={close} roll={() => show({ title: 'Roll', body: <CheckPad bag={p.bag} me={me} c={c} tell={tell} close={close} insp={insp} given={given} use={spend} mind={m?.mind} /> })} />
    <Given given={given} me={me} drop={k => spend({ ['buff:' + k]: null })} />
    <FoldAll />
    {s.fighting && foe && <Fight {...p} foe={foe} mine={mine} turn={turn} move={n => void use({ turn: { ...turn, move: n } })} pick={setMenu} pending={m && c && mine ? owed(c, m.list, turn).map(x => `${x.a.name} attack${x.nick ? ' (Nick)' : ''}`)[0] : undefined} />}
    {s.fighting && !foe && <p className="help">A fight is on, but you are not in it.</p>}
    {c && m && <Doing {...p} c={c} used={used} use={use} off={off} m={m} opened={opened} flip={id => setOpened(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id])} />}
    <Own own={used.own ?? []} set={own => use({ own })} />
    {!c && <NoSheet {...p} />}
    <MagicItems me={me} c={c} bag={p.bag} act={act} show={show} close={close} use={spend} tell={tell} coat={h => show({ title: h.data.name, body: <CoatPick h={h} bag={p.bag} now={() => table.current} act={act} close={close} /> })} aim={m ? (many, what) => m.aim(false, many, what) : undefined} />
    <Rest me={me} c={c} bag={p.bag} act={act} show={show} close={close} />
    <Pop sheet={menu && s.fighting && foe ? { title: SLOT[menu], body: <Menu key={menu} k={menu} {...p} close={shut} m={m} turn={turn} mine={mine} use={use} tell={tell} insp={insp} given={given} /> } : null} close={shut} />
  </>
}

function Health({ me, act, show, close, roll }: Pick<Props, 'me' | 'act' | 'show' | 'close'> & { roll: () => void }) {
  const lit = !!me.used?.insp, star = (on: boolean) => ({ set: { insp: on || null } })
  const pad = () => show({ title: 'Hit points', body: <HpPad me={me} go={(a, x) => { void act(a, x); close() }} /> }), dying = me.hp === 0, d = me.deaths ?? { ok: 0, bad: 0 }
  return <section className="hero">
    <div className="who starred"><div><h1>{me.name}</h1><p>{me.line}</p></div><Star on={lit} flip={() => void act('used', star(!lit), { text: lit ? 'Heroic Inspiration used.' : 'You have Heroic Inspiration.', act: 'used', a: star(lit) })} /></div>
    <button className="hp" onClick={pad} aria-label={`${me.hp} of ${me.max_hp} hit points${me.temp > 0 ? `, and ${me.temp} temporary` : ''}. Tap to change.`}><span><b>{me.hp}</b> / {me.max_hp}{me.temp > 0 && <em className="temp">+{me.temp} temp</em>}</span><small>Tap for damage or healing</small><Bar hp={me.hp} max={me.max_hp} temp={me.temp} /></button>
    <dl className="trio"><div><dt>Armor Class</dt><dd>{me.ac}</dd></div><div><dt>Initiative</dt><dd>{sign(me.init_bonus ?? 0)}</dd></div><div><dt>Speed</dt><dd>{me.speed}</dd></div><div><dt>Passive Perception</dt><dd>{me.pp}</dd></div></dl>
    {dying && <div className="dying"><p><b>You are down.</b> At the start of your turn, roll a d20: 10 or higher is a success. Three successes and you are stable. Three failures and you die.</p>
      <div className="saves"><span>Successes</span><Pips label="success" max={3} used={3 - d.ok} set={n => act('deaths', { ...d, ok: 3 - n })} /><span>Failures</span><Pips label="failure" max={3} used={3 - d.bad} set={n => act('deaths', { ...d, bad: 3 - n })} /></div></div>}
    <div className="filters"><button className="filter roll" onClick={roll}>Roll</button>{me.conditions.map(x => <button key={x} className="filter" aria-pressed="true" onClick={() => show({ title: 'Conditions', body: <Conditions list={me.conditions} set={list => void act('conditions', { list })} /> })}>{condName(x)}</button>)}
      <button className="filter" onClick={() => show({ title: 'Conditions', body: <Conditions list={me.conditions} set={list => void act('conditions', { list })} /> })}>{me.conditions.length ? 'Change' : 'Add a condition'}</button></div>
  </section>
}
/** What others have given you, kept in sight until it is used up. */
function Given({ given, me, drop }: { given: Boon[]; me: Player; drop: (k: BoonKind) => void }) {
  return given.length ? <section className="given" aria-label="Boosts on you">{given.map(b => <div key={b.kind}><p><b>{BOON[b.kind].name}{b.die && ` (${b.die})`}</b><small>{b.from === me.id ? 'Your own spell. ' : `From ${b.fromName}. `}{BOON[b.kind].line(b.die)}</small></p><button className="quiet" onClick={() => drop(b.kind)}>{b.kind === 'bless' || b.kind === 'guidance' ? 'Ended' : 'Used'}</button></div>)}</section> : null
}
export function HpPad({ me, go }: { me: Pick<Player, 'hp' | 'max_hp' | 'temp'>; go: (act: string, a: object) => void }) {
  const [t, setT] = useState(''), n = +t, key = (k: string) => setT(k === '⌫' ? t.slice(0, -1) : (t + k).replace(/^0+/, '').slice(0, 3))
  return <div className="pad"><output aria-live="polite">{t || '0'}</output>
    <div className="keys">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].map(k => <button key={k} aria-label={k === '⌫' ? 'Delete' : k} onClick={() => key(k)}>{k}</button>)}</div>
    <div className="padgo"><button className="hurt" disabled={!n} onClick={() => go('hp', { by: -n })}>Damage</button><button className="heal" disabled={!n || me.hp >= me.max_hp} onClick={() => go('hp', { by: n })}>Heal</button><button className="quiet" onClick={() => go('temp', { to: n })}>{n ? 'Set temporary' : 'Clear temporary'}</button></div></div>
}

function Fight({ s, me, c, bag, act, show, close, foe, mine, turn, move, pick, pending }: Props & { pending?: string; foe: State['foes'][0]; mine: boolean; turn: Turn; move: (feet: number) => void; pick: (k: Slot) => void }) {
  const [t, setT] = useState(''), max = (me.speed ?? 30) * (1 + dashes(turn)), left = max - (turn.move ?? 0), order = s.foes.filter(f => f.id === s.turn || f.id === foe.id || !(f.kind === 'monster' && f.state === 'down')), i = order.findIndex(f => f.id === s.turn), mineAt = order.findIndex(f => f.id === foe.id)
  const wait = i < 0 ? 0 : (mineAt - i + order.length) % order.length
  const todo = [!turn.action && 'action', pending, !turn.bonus && 'bonus action', left > 0 && `${left} ft of movement`].filter(Boolean)
  if (foe.init === null) return <Section title="Roll initiative" className="now"><p>Roll a d20. The app adds your {sign(me.init_bonus ?? 0)}.{itemVs(bag, me.used, 'init').map(x => ` Advantage from ${x}: roll twice, keep the higher.`)}</p><form className="throw" onSubmit={e => { e.preventDefault(); if (+t) void act('init', { total: +t + (me.init_bonus ?? 0) }) }}>
    <button type="button" className="main" onClick={() => { const die = () => { const v = 1 + Math.floor(Math.random() * 20); return v === 1 && lucky(c) ? 1 + Math.floor(Math.random() * 20) : v }, l = itemVs(bag, me.used, 'init').length ? [die(), die()] : [die()], v = Math.max(...l); toss(l.map((x, i) => ({ of: 20, v: x, out: i !== l.indexOf(v) })), () => void act('init', { total: v + (me.init_bonus ?? 0) })) }}>Roll for me</button><label>or type your d20<input inputMode="numeric" placeholder="1–20" value={t} onChange={e => setT(e.target.value.replace(/\D/g, '').slice(0, 2) && String(Math.min(20, +e.target.value.replace(/\D/g, '').slice(0, 2))))} /></label>{+t > 0 && <button className="main">Use {+t + (me.init_bonus ?? 0)}</button>}</form></Section>
  const Tile = ({ k, n }: { k: Slot; n: string }) => <button className={'eco' + (turn[k] ? ' spent' : '')} aria-haspopup="dialog" aria-label={`${SLOT[k]}: ${turn[k] ? 'used' : 'not used yet'}. See your choices.`} onClick={() => pick(k)}><b>{n}</b><small>{turn[k] ? 'Used' : 'Choose'}</small></button>
  return <Section title={mine ? 'Your turn' : !s.turn ? 'Waiting to start' : wait === 1 ? 'You are next' : `${wait} turns until yours`} side={<span className="help">Round {s.round}</span>} className={mine ? 'now' : wait === 1 ? 'soon' : ''} keep={mine ? undefined : 'fight'} brief={`Round ${s.round}`}>
    <ol className="order">{s.foes.map(f => <li key={f.id} className={(f.id === s.turn ? 'on' : '') + (f.state === 'down' ? ' down' : '')} aria-current={f.id === s.turn ? 'true' : undefined}><b>{f.player_id === me.id ? 'You' : f.name}</b>{(f.state && f.state !== 'fresh' || f.conditions.length > 0) && <small>{[f.state !== 'fresh' && HEALTH[f.state ?? ''], ...f.conditions.map(condName)].filter(Boolean).join(', ')}</small>}</li>)}</ol>
    <div className="economy"><Tile k="action" n="Action" /><Tile k="bonus" n="Bonus" /><Tile k="reaction" n="Reaction" />
      <div className={'eco move' + (left <= 0 ? ' spent' : '')}><b>{left} ft</b><small>Movement</small><span><button aria-label="Move 5 feet" disabled={left <= 0} onClick={() => move((turn.move ?? 0) + 5)}>−5</button><button aria-label="Take back 5 feet" disabled={!turn.move} onClick={() => move((turn.move ?? 0) - 5)}>+5</button></span></div></div>
    {lasting(turn, mine).map(([name, what]) => <p key={name} className="lasting"><b>{name}.</b> {what}</p>)}
    {mine && <p className="next">{todo.length ? <>Still to use: <b>{todo.join(', ')}</b></> : <b>All done. End your turn when you’re ready.</b>}</p>}
    {mine && <button className="main wide" onClick={() => { const open = [!turn.action && 'action', !turn.bonus && 'bonus action'].filter(Boolean); if (!turn.action) show({ title: 'End your turn?', body: <><p>You still have your {open.join(' and ')}.</p><button className="main wide" onClick={() => { close(); void act('endturn') }}>End turn anyway</button></> }); else void act('endturn') }}>End my turn</button>}
  </Section>
}

const BACK = (c: Character) => ({ sneak: c.classId === 'rogue' ? `${Math.ceil(c.level / 2)}d6` : '' })
function extrasFor(c: Character, a: Attack, held?: Held): Extra[] {
  const w = WEAPON.get(held?.data.base ?? a.id), out: Extra[] = [], sneak = BACK(c).sneak
  if (held?.data.more && (!held.data.att || held.attuned)) out.push({ label: held.data.name, dice: held.data.more.split(' ')[0], type: held.data.more.split(' ')[1]?.toLowerCase() })
  if (a.id === 'unarmed') out.push(...subclassHits(c, true))
  if (!w) return out
  out.push(...subclassHits(c))
  if (sneak && (w.ranged || w.props.includes('finesse'))) out.push({ label: 'Sneak Attack', dice: sneak })
  if (c.classId === 'paladin') out.push({ label: 'Divine Smite', dice: '2d8' }); if (c.classId === 'paladin' && c.level >= 11 && !w.ranged) out.push({ label: 'Radiant Strikes', dice: '1d8' })
  if (c.classId === 'ranger') out.push({ label: 'Hunter’s Mark', dice: '1d6' }); if (readySpells(c).some(r => r.id === 'hex')) out.push({ label: 'Hex', dice: '1d6' })
  if (c.classId === 'barbarian' && !w.ranged) out.push({ label: 'Rage', dice: String(c.level >= 16 ? 4 : c.level >= 9 ? 3 : 2) })
  if (subclassId(c) === 'hunter') out.push({ label: 'Colossus Slayer', dice: '1d8' }); if (c.classId === 'cleric' && c.level >= 7) out.push({ label: 'Divine Strike', dice: '1d8' })
  if (subclassId(c) !== 'battle-master' && Object.values(c.notes).flat().some(n => /maneuver|superiority|battle master/i.test(n.name + n.text))) out.push({ label: 'Superiority die', dice: c.level >= 18 ? '1d12' : c.level >= 10 ? '1d10' : '1d8' })
  return out
}
/** Maneuvers that go on an attack roll or its damage. With no dice left, level 15 and up still get a free d8. */
function strikes(c: Character, left: number): Extra[] {
  const die = left ? superiority(c.level).die : c.level >= 15 ? 8 : 0
  return die ? maneuvers(c).filter(m => m.adds).map(m => ({ label: m.name, dice: `1d${die}`, maneuver: true, tip: m.line, effect: m.save && `${abName(m.save)} save, DC ${maneuverSave(c).value}` })) : []
}
/** Riposte and Lunging Attack only work with a melee attack. */
const fits = (id: string, a: Attack) => !(WEAPON.get(a.id)?.ranged && ['riposte', 'lunging-attack'].includes(id))
const isFree = (b: string) => /^bonus/i.test(b) ? 'bonus' as const : /^reaction/i.test(b) ? 'reaction' as const : 'action' as const
type How = 'reaction' | 'offhand' | 'readied' | 'nick' | 'cleave'
type Now = { used: Used; turn: Turn; off: boolean }
export type Moves = ReturnType<typeof movesOf>
/** Everything this character can do, and what tapping it opens. now() is read when something is used, so a sheet left open while the turn moves on cannot save an old turn. */
function movesOf({ s, me, c, bag, act, show, close, use, tell, insp, given, now }: Props & { c: Character; given: Boon[]; insp?: () => void; use: (set: Record<string, unknown>) => Promise<boolean>; tell: (t: string, extra?: object) => void; now: () => Now }) {
  const list = attacks(c), res = resources(c), f = features(c), sp = readySpells(c), sl = slots(c), n = (key: string) => Number(now().used[key] ?? 0), fight = s.fighting
  /** The equipped weapon behind an attack that carries a poison or oil. Two of the same name count as either. */
  const coated = (a: Attack) => { if (!WEAPON.get(a.id)) return undefined; for (const h of bag) { const k = h.worn && h.data.name === a.name && h.data.base ? coatOn(h, now().used) : null; if (k) return { h, k } } return undefined }
  const held = (a: Attack) => bag.find(h => h.worn && h.data.name === a.name && h.data.base), per = attacksPer(c)
  const dice = res.find(r => r.name.startsWith('Superiority dice')), diceLeft = dice ? dice.max - Math.min(dice.max, n('res:' + dice.name)) : 0
  const resOf = (name: string) => res.find(r => r.name.toLowerCase().replace(/ \(.*/, '') === name.toLowerCase().replace(/ \(.*/, ''))
  /** How many uses are left, or undefined for something without a limit. */
  const leftOf = (y: Feature) => { if (y.id === 'college-of-glamour_mantle-of-majesty' && now().used.majesty && me.conditions.includes('concentrating')) return undefined; const r = y.maneuver ? dice : resOf(y.spends ?? y.name); return r && r.max - Math.min(r.max, n('res:' + r.name)) }
  /** Points a roll at targets. Damage and healing go straight to the tracker, and a Guiding Bolt on a target is used up. */
  const vex = () => vexed(now().used.vex, fight, s.round)
  const aim = (heal: boolean, many: boolean, what: string, mark?: Aim['mark'], area = false): Aim => {
    const v = vex(), targets = heal ? friends(s, me.id) : [...enemies(s).map(t => v && t.id === v.id ? { ...t, adv: [...t.adv, 'Vex'] } : t), ...(many && fight ? friends(s, me.id) : [])]
    return { heal, many, targets, area, mark, pre: !heal && !many && v && targets.some(t => t.id === v.id) ? [v.id] : undefined, send: (hits, at) => { const spent = heal ? [] : targets.filter(t => at.length && at.includes(t.id) && t.adv.includes('Guiding Bolt')).map(t => t.id), on = mark ? hits.map(h => h.id) : []
      if (hits.length || spent.length) void act('hit', { hits, heal, what, spent, ...(on.length ? { mark, on } : {}) }) } }
  }
  const boosted = () => boost(given, 'attack', { conditions: me.conditions, turn: now().turn })
  const weapon = (a: Attack) => !!a.hit && !SPELL.has(a.id), precise = (e: Extra) => e.label === MANEUVER.get('precision-attack')!.name
  const swing = (a: Attack, start?: string, as?: How) => {
    const how = as ?? (fight && !now().off ? asExtra(c, list, now().turn, a, per) : undefined), extra = how === 'offhand' || how === 'nick' || how === 'cleave'
    const aiming = aim(false, SPELL.has(a.id), a.name, undefined, SPELL.has(a.id) && isArea(SPELL.get(a.id)!)), v = a.hit ? vex() : undefined, miss = onMiss(c, a, f)
    if (fight && a.dc && SPELL.get(a.id)?.save) aiming.save = { ab: SPELL.get(a.id)!.save, dc: +(a.dc.match(/\d+$/)?.[0] ?? 10), half: !!miss }
    // With the Vex target already picked, or with nobody to pick, its Advantage is on from the start.
    const vexing = !!v && (aiming.targets.length === 0 || !!aiming.pre?.includes(v.id))
    const wet = coated(a), oil = wet?.k
    const savage = !!WEAPON.get(a.id) && hasFeat(c, 'savage-attacker') && !(fight && now().turn.on?.some(x => x.startsWith('savage:')))
    show({ title: a.name, body: <><Roller key={a.key + (start ?? '') + (how ?? '')} ask={{ title: a.name, aim: aiming, types: SPELL.has(a.id) ? kindsOf(SPELL.get(a.id)!) : undefined, magic: SPELL.has(a.id) || !!held(a)?.data.bonus || !!held(a)?.data.att || !!held(a)?.data.rarity, pierce: ignores(c, SPELL.has(a.id)), miss, savage, asks: !!a.hit && (!!oil || !!miss || !!onHit(c, a, '') || how === undefined && partners(c, list, a).length > 0), start, adv: a.hit ? startAt(boosted(), start === MANEUVER.get('feinting-attack')!.name || vexing) : 0, dis: a.hit ? boosted().dis : false, luck: lucky(c), auto: a.hit ? boosted().auto : [], offer: a.hit ? boosted().offer : [], hit: a.hit?.value, dc: a.dc, dmg: extra ? offhand(c, a) : a.dmg, grip: a.grip && !extra && held(a) ? { ...a.grip, set: g => void use({ [gripKey(held(a)!)]: g }) } : undefined, low: a.low, crit: subclassId(c) === 'champion' ? (c.level >= 15 ? 18 : 19) : 20, note: [a.range !== '5 ft' && `Range ${a.range}.`, how === 'nick' && 'Nick: this second attack is part of your Attack action. Your bonus action stays free.', how === 'cleave' && 'Cleave: a second creature within 5 feet of the first.', v && `Vex: Advantage on ${v.name || 'the creature you just hit'}.`, oil && `${oil.name} is on this weapon.${oil.save ? ` On a hit they make a DC ${oil.save.dc} ${abName(oil.save.ab)} save. If they pass, tap it off under Damage.` : ''}${oil.lasts ? '' : (oil.hits ?? 1) > 1 ? ` Good for ${oil.hits} more hits.` : ' A hit uses it up, a miss doesn’t.'}`, how === 'offhand' && (hasFeat(c, 'dual-wielder') ? 'Only after you attack with a different Light weapon this turn. This one doesn’t need to be Light.' : 'Only after you attack with another Light weapon this turn.'), a.mastery && how !== 'nick' && `${a.mastery}: ${MASTERY_LINE[a.mastery] ?? ''}.`, a.note && (extra ? a.note.replace(/Light: [^.]*(\. |$)/, '') : a.note + '.').replace(/([^.])$/, '$1.'), ...(a.hit ? boosted().why : [])].filter(Boolean).join(' '), extras: [...(a.turn ? [{ label: a.turn.label, dice: String(a.turn.n), on: !how && start !== MANEUVER.get('riposte')!.name }] : []), ...extrasFor(c, a, held(a)).map(e => ({ type: addsType(e.label, c), ...e })), ...(oil ? [{ label: oil.name, dice: oil.dice, on: true, type: oil.type.toLowerCase() }] : []), ...(weapon(a) ? strikes(c, diceLeft).filter(e => !precise(e) && fits(maneuvers(c).find(m => m.name === e.label)!.id, a)) : [])], hitExtras: weapon(a) ? strikes(c, diceLeft).filter(precise) : [] }} tell={tell} done={(used, r) => { close(); const set: Record<string, unknown> = a.hit ? spendBoons(given, 'attack', used) : {}
      // Vex is used up by the next attack on that creature, and a new hit with a Vex weapon sets it again.
      const target = r.at.map(t => t.name).join(', '), hurt = r.landed && r.dealt !== 0
      if (a.hit && v && (!r.at.length || r.at.some(t => t.id === v.id))) set.vex = null
      if (a.mastery === 'Vex' && r.rolled && hurt) set.vex = `${fight ? s.round : 0}|${r.at[0]?.id ?? ''}|${target}`
      const w = held(a)
      if (w?.data.swap && (!w.data.att || w.attuned) && a.hit && r.rolled) { const was = !!now().used[swapKey(w)], is = swapAfter(w.data.swap.on, was, r.landed && r.nat !== 1, r.nat); if (is !== was) set[swapKey(w)] = is ? true : null }
      // A hit uses the coating up, even when a save or a tap left its damage out. A miss leaves it on.
      if (wet && r.landed && r.nat !== 1) { const left = coatAfter(wet.k); if (left !== now().used[coatKey(wet.h)]) set[coatKey(wet.h)] = left }
      // The item's own effects, curse included, are worked out by the database, which knows the target's AC.
      const h = held(a); if (h && a.hit && r.rolled && (h.data.att || h.data.rarity || h.data.fx)) void act('strike', { inv: h.id, total: r.total, nat: r.nat, targets: r.landed ? r.at.map(t => t.id) : [] })
      if (dice && diceLeft && used.some(e => e.maneuver)) set['res:' + dice.name] = n('res:' + dice.name) + 1; let turn = now().turn
      if (fight) { const m = maneuvers(c).find(x => used.some(e => e.label === x.name))
        if (how === 'nick') turn = note(turn, 'extra:action')
        else if (how === 'cleave') turn = note(turn, 'cleave:action')
        else { turn = attacked(how === 'readied' ? unready(turn) : turn, per, { off: now().off, with: how === 'readied' ? 'reaction' : how ?? m?.use, spell: SPELL.has(a.id) }); if (how === 'offhand') turn = note(turn, 'extra:bonus'); else if (!how && !now().off && !SPELL.has(a.id) && isLight(a)) turn = note(turn, `light.${a.key}:action`) }
        if (r.savage) turn = note(turn, 'savage:action')
        set.turn = turn }
      if (Object.keys(set).length) void use(set)
      after(a, how, r, turn) }} insp={insp} />{held(a)?.data.text && <Rules text={held(a)!.data.text!} />}</> })
  }
  /** What the attack that was just made opens up, put in front of them so it isn't forgotten. */
  const after = (a: Attack, how: How | undefined, r: Rolled, turn: Turn) => {
    const target = r.at.map(t => t.name).join(', '), hit = r.landed && r.rolled ? onHit(c, a, target) : undefined
    const free = !how && !(fight && now().off), ready = free && (!fight || !turn.on?.some(x => x.startsWith('extra:')))
    const second = ready ? partners(c, list, a).map(b => ({ b, nick: a.mastery === 'Nick' || b.mastery === 'Nick' })).filter(x => x.nick || !(fight && turn.bonus)) : []
    const cleave = r.landed && r.rolled && a.mastery === 'Cleave' && how !== 'cleave' && !(fight && turn.on?.some(x => x.startsWith('cleave:')))
    const great = r.crit && r.landed && hasFeat(c, 'great-weapon-master') && !!WEAPON.get(a.id) && !WEAPON.get(a.id)!.ranged && WEAPON.get(a.id)!.props.includes('heavy')
    if (!hit && !second.length && !cleave && !great) return
    show({ title: 'Don’t forget', body: <div className="after">{hit && <p className="next">{hit}</p>}
      {great && <p className="next">Great Weapon Master: after that critical hit you can attack once more as a bonus action.</p>}
      {second.map(x => <button key={x.b.key} className="main wide" onClick={() => swing(x.b, undefined, x.nick ? 'nick' : 'offhand')}>Attack with your {x.b.name}<small>{x.nick ? 'Nick: part of this action' : 'Uses your bonus action'}</small></button>)}
      {cleave && <button className="main wide" onClick={() => swing(a, undefined, 'cleave')}>Cleave: attack a second creature</button>}
      <button className="quiet wide" onClick={close}>Done</button></div> })
  }
  const cast = (id: string, from: string, ab: typeof sp[0]['ab'], free?: number | 'will') => {
    const x = SPELL.get(id)!, w = casting(c, ab), key = `res:Free ${x.name}`, hasFree = typeof free === 'number' && n(key) < free
    const pay = (lv: number, viaFree = false, ritual = false) => { const when = isFree(x.time), set: Record<string, unknown> = {}; if (viaFree) set[key] = n(key) + 1; else if (lv) set[`slot:${lv}`] = n(`slot:${lv}`) + 1; if (fight) set.turn = id === 'shield' ? did(now().turn, when, 'shield') : spent(now().turn, when)
      if (x.conc) { set.conc = null; if (now().used.majesty) set.majesty = null }
      // A new spell to concentrate on ends the last one you handed out.
      if (x.conc) { for (const kind of ['bless', 'guidance']) void act('buff', { kind, off: true }); void act('hit', { off: true }) }
      void use(set); tell(`casts ${x.name}${ritual ? ' as a ritual' : lv > x.lv ? ` with a level ${lv} slot` : ''}.`); if (x.conc && !me.conditions.includes('concentrating')) void act('conditions', { list: [...me.conditions, 'concentrating'] }) }
    /** Who the spell goes to. Bless reaches one more for each slot above its level. */
    const share = SHARED[x.name], others = s.players
    const Share = ({ many }: { many: number }) => { const [to, setTo] = useState<string[]>([])
      return <><h3>Who gets it?</h3><div className="filters">{others.map(p => <button key={p.id} className="filter" aria-pressed={to.includes(p.id)} disabled={!to.includes(p.id) && to.length >= many} onClick={() => { if (to.includes(p.id)) return; setTo([...to, p.id]); void act('buff', { kind: share, to: p.id }) }}>{p.id === me.id ? 'Yourself' : p.name}</button>)}</div>
        <p className="help">{many > 1 ? `Up to ${many}. ` : ''}It shows on their screen until you stop concentrating.</p></> }
    const marking = MARKS[x.name], two = second(x.name)
    const Mark = () => { const [on, setOn] = useState<string[]>([]), lying = useArea(), area = isArea(x) ? lying : null, inside = (id: string) => !!area?.who.includes(id), list = enemies(s).sort((a, b) => +inside(b.id) - +inside(a.id))
      return list.length ? <><h3>Who is caught in it?</h3><div className="filters targets">{list.map(t => <button key={t.id} className="filter" aria-pressed={on.includes(t.id)} onClick={() => { if (on.includes(t.id)) return; setOn([...on, t.id]); void act('hit', { mark: marking, on: [t.id] }) }}>{t.name}{inside(t.id) && <small> in the {areaName(area!)}</small>}</button>)}</div><p className="help">Tap each one that failed its save. Everyone is told, and it ends when you stop concentrating.</p></> : null }
    const Cast = () => { const [done, setDone] = useState(false), [level, setLevel] = useState(x.lv), open = sl.filter(y => y.lv >= x.lv && n(`slot:${y.lv}`) < y.n)
      return <>
        {x.conc && me.conditions.includes('concentrating') && !done && <p className="reason">You are already concentrating. Casting this ends the other spell.</p>}
        {!done ? <div className="stack">{(!x.lv || free === 'will') && <button className="main" onClick={() => { pay(0); setDone(true) }}>Cast it</button>}{hasFree && <button className="main" onClick={() => { pay(0, true); setDone(true) }}>Cast free ({(free as number) - n(key)} left)</button>}
          {x.rit && x.lv > 0 && !fight && <button className="quiet" onClick={() => { pay(0, false, true); setDone(true) }}>Cast as a ritual (10 minutes longer, no slot)</button>}{x.lv > 0 && free !== 'will' && open.map((y, i) => <button key={y.lv} className={i || hasFree ? 'quiet' : 'main'} onClick={() => { pay(y.lv); setLevel(y.lv); setDone(true) }}>Cast with a level {y.lv} slot ({y.n - n(`slot:${y.lv}`)} left)</button>)}{x.lv > 0 && free !== 'will' && !hasFree && !open.length && <p className="reason">No slots left for this. They come back after a {c.classId === 'warlock' ? 'short or ' : ''}long rest.</p>}</div>
          : <p className="cast" role="status">Cast. {w && x.save ? `They make a ${abName(x.save)} save against ${w.dc.value}.` : ''}</p>}
        {done && x.lv > 0 && /enchantment|illusion/i.test(x.school) && f.filter(y => y.id === 'college-of-glamour_beguiling-magic').map(y => <button key={y.id} className="main wide" onClick={() => feature(y)}>Beguiling Magic: use it right now<small>Charm or frighten someone after this spell</small></button>)}
        {done && x.lv === 0 && x.save && x.dice && f.some(y => y.id === 'evoker_potent-cantrip') && <p className="help">Potent Cantrip: a creature that saves still takes half.</p>}
        {done && marking && <Mark />}
        {done && share && <Share many={share === 'bless' ? 3 + Math.max(0, level - x.lv) : 1} />}
        {done && w && !share && !marking && (x.atk || x.dice) && <Roller ask={{ title: x.name, aim: heals(x) || x.dtype.length ? { ...aim(heals(x), true, x.name, x.name === 'Guiding Bolt' ? 'guiding-bolt' : undefined, isArea(x)), sculpt: x.save && /evocation/i.test(x.school) && knows(c, 'evoker_sculpt-spells') ? 1 + level : 0, save: fight && x.save && !heals(x) ? { ab: x.save, dc: w.dc.value, half: /half as much/i.test(x.text) || !x.lv && f.some(y => y.id === 'evoker_potent-cantrip') } : undefined } : undefined, hit: x.atk ? w.hit.value : undefined, adv: x.atk ? startAt(boosted()) : 0, dis: x.atk ? boosted().dis : false, luck: lucky(c), auto: x.atk ? boosted().auto : [], offer: x.atk ? boosted().offer : [], dc: x.save ? `${abName(x.save)} save, DC ${w.dc.value}` : undefined, types: kindsOf(x), magic: true, pierce: ignores(c, true), dmg: x.dice ? `${two?.first || spellDice(x, w)} ${(x.dtype[0] ?? 'healing').toLowerCase()}` : undefined, extras: two ? [{ label: two.type.replace(/^./, y => y.toUpperCase()), dice: two.dice, type: two.type, on: true }] : [], low: adept(c, x)?.low, note: [...(x.atk ? boosted().why : []), x.up && `${x.lv ? 'With a higher slot' : 'As you level up'}: ${x.up}`].filter(Boolean).join(' ') || undefined }} tell={tell} insp={insp} done={used => { const set = x.atk ? spendBoons(given, 'attack', used) : {}; if (Object.keys(set).length) void use(set); close() }} />}
        <SpellCard c={c} id={id} from={from} ab={ab} /></> }
    show({ title: x.name, body: <Cast /> })
  }
  const maneuver = (y: Feature) => show({ title: y.name, body: MANEUVER.get(y.id.slice(4))!.adds ? <><p>{diceLeft || c.level >= 15 ? 'Pick what you are attacking with. The die is one tap on the attack.' : 'No superiority dice left. They come back after a short or long rest.'}</p>{(diceLeft > 0 || c.level >= 15) && <div className="stack">{list.filter(a => weapon(a) && fits(y.id.slice(4), a)).map(a => <button key={a.key} className="main" onClick={() => swing(a, y.name)}>{a.name}</button>)}</div>}{MANEUVER.get(y.id.slice(4))!.save && <ManeuverSave c={c} />}<Rules text={y.text} /></> : <UseManeuver c={c} id={y.id.slice(4)} left={diceLeft} go={text => { const set: Record<string, unknown> = {}; if (diceLeft) set['res:' + dice!.name] = n('res:' + dice!.name) + 1; if (fight && y.when !== 'always') set.turn = spent(now().turn, y.when); void use(set); tell(text) }} /> })
  /** Second Wind heals as it is used: a d10 plus your Fighter level. */
  const secondWind = (y: Feature) => { const r = resOf(y.name)!, left = leftOf(y) ?? 0
    show({ title: y.name, body: left ? <Roller ask={{ title: y.name, dmg: `1d10 + ${c.level} healing`, extras: [], note: `Bonus action. ${left} left.${knows(c, 'fighter_tactical-shift') ? ' Tactical Shift: you can also move up to half your Speed without opportunity attacks.' : ''}`, aim: { heal: true, many: false, targets: friends(s, me.id).filter(t => t.id === me.id), pre: [me.id], send: hits => { if (hits.length) void act('hit', { hits, heal: true, what: y.name }) } } }} tell={tell} done={() => { close(); void use({ ['res:' + r.name]: n('res:' + r.name) + 1, ...(fight ? { turn: spent(now().turn, 'bonus') } : {}) }) }} /> : <p className="reason">None left.</p> }) }
  const mantle = (y: Feature) => { const r = resOf('Bardic Inspiration')!
    show({ title: y.name, body: <><Mantle c={c} me={me} players={s.players} left={leftOf(y) ?? 0} go={(to, temp) => { close(); void act('hit', { hits: to.map(id => ({ id, by: temp })), temp: true, what: y.name }); void use({ ['res:' + r.name]: n('res:' + r.name) + 1, ...(fight ? { turn: spent(now().turn, 'bonus') } : {}) }); tell(`uses ${y.name}: ${temp} temporary HP to ${s.players.filter(p => to.includes(p.id)).map(p => p.name).join(' and ')}, who can each use a reaction to move.`) }} /><Rules text={y.text || y.line} /></> }) }
  /** Mantle of Majesty: once per long rest, then Command again as a bonus action for a minute while concentrating. */
  const majestic = () => !!now().used.majesty && me.conditions.includes('concentrating')
  const majesty = (y: Feature) => { const active = majestic(), left = leftOf(y) ?? 0, dc = casting(c, 'cha')!.dc.value
    const command = (start: boolean) => { close()
      if (start && me.conditions.includes('concentrating')) { for (const kind of ['bless', 'guidance']) void act('buff', { kind, off: true }); void act('hit', { off: true }) }
      void use({ ...(start ? { 'res:Mantle of Majesty': n('res:Mantle of Majesty') + 1, majesty: true, conc: null } : {}), ...(fight ? { turn: spent(now().turn, 'bonus') } : {}) })
      if (!me.conditions.includes('concentrating')) void act('conditions', { list: [...me.conditions, 'concentrating'] })
      tell(`casts Command with ${y.name} (Wisdom save, DC ${dc}).`) }
    show({ title: y.name, body: <>{active ? <><button className="main wide" onClick={() => command(false)}>Command again <small>Bonus action, no slot</small></button><button className="quiet wide" onClick={() => { close(); void use({ majesty: null }) }}>It has ended</button></>
      : left ? <button className="main wide" onClick={() => command(true)}>Use it and cast Command <small>Bonus action, free ({left} left)</small></button> : <p className="reason">None left.</p>}
      <p className="help">They make a Wisdom save against {dc}. Anyone you have Charmed fails.</p>{!active && <MajestyBack c={c} used={now().used} go={set => { close(); void use(set) }} />}<Rules text={y.text || y.line} /></> }) }
  const recover = (y: Feature) => show({ title: y.name, body: <ArcaneRecovery c={c} used={now().used} go={set => { close(); void use(set); tell(`uses ${y.name}.`) }} /> })
  /** Tactical Mind: a failed ability check can take a d10, and the Second Wind is only spent if that saves it. */
  const mind = () => { const key = 'res:Second Wind'
    return f.some(y => y.id === 'fighter_tactical-mind') && (resOf('Second Wind')?.max ?? 0) > n(key) ? { use: () => void use({ [key]: n(key) + 1 }), back: () => void use({ [key]: n(key) - 1 || null }) } : undefined }
  const feature = (y: Feature) => { const w = y.when, r = resOf(y.spends ?? y.name), left = leftOf(y) ?? 0
    if (y.id === 'fighter_second-wind' && r) return secondWind(y)
    if (y.id === 'college-of-glamour_mantle-of-inspiration' && r) return mantle(y)
    if (y.id === 'wizard_arcane-recovery') return recover(y)
    if (y.id === 'college-of-glamour_mantle-of-majesty') return majesty(y)
    const go = () => { const set: Record<string, unknown> = {}; if (r) set['res:' + r.name] = n('res:' + r.name) + (y.cost ?? 1); if (fight && y.id === 'fighter_action-surge') set.turn = spent(now().turn, 'action', false); else if (fight && w !== 'always') set.turn = did(now().turn, w, y.id === 'sp_adrenaline-rush' ? 'dash' : undefined); void use(set); close() }
    // Bardic Inspiration goes to someone else, and shows up on their screen.
    const die = y.id === 'bard_bardic-inspiration' && r?.name.match(/d\d+/)?.[0], friends = s.players.filter(p => p.id !== me.id)
    show({ title: y.name, body: <>{die && friends.length > 0 ? left ? <><h3>Who gets the {die}? <small>{left} left</small></h3><div className="stack">{friends.map(p => <button key={p.id} className="main" onClick={() => { go(); void act('buff', { kind: 'bardic', to: p.id, die }); tell(`gives ${p.name} Bardic Inspiration (${die}).`) }}>{p.name}</button>)}</div></> : <p className="reason">None left.</p>
      : (r || fight && w !== 'always') && <button className="main wide" disabled={!!r && left < (y.cost ?? 1)} onClick={() => { go(); tell(`uses ${y.name}.`) }}>{r ? left >= (y.cost ?? 1) ? `Use it (${y.cost ? `costs ${y.cost}, ` : ''}${left} left)` : left ? `Needs ${y.cost}, ${left} left` : 'None left' : 'Use it'}</button>}<Rules text={y.text || y.line} /><p className="help">From {y.from}.</p></> }) }
  const cantrips = new Set(list.filter(a => SPELL.has(a.id)).map(a => a.id)), spells = (w: When) => sp.filter(r => isFree(SPELL.get(r.id)!.time) === w && !cantrips.has(r.id))
  /** Whether a spell can be cast right now: at will, free, or with a slot that is left. */
  const castable = (r: typeof sp[0]) => { const x = SPELL.get(r.id)!; return !x.lv || r.free === 'will' || typeof r.free === 'number' && n(`res:Free ${x.name}`) < r.free || sl.some(y => y.lv >= x.lv && n(`slot:${y.lv}`) < y.n) }
  return { aim, list, res, f, sp, sl, n, mind, vex, held, per, dice, diceLeft, resOf, leftOf, weapon, coated, swing, cast, maneuver, feature, spells, castable }
}
/** Spells whose help is worn by whoever receives them. */
const SHARED: Record<string, BoonKind | undefined> = { Bless: 'bless', Guidance: 'guidance' }
/** Spells that leave a mark on enemies for the whole table to use. */
const MARKS: Record<string, string | undefined> = { 'Faerie Fire': 'faerie-fire', Bane: 'bane' }
/** Which kind of damage a spell deals, when its caster picks. */
const kindsOf = (x: { name: string; dtype: string[] }) => x.dtype.length > 1 && !second(x.name) ? x.dtype.map(t => t.toLowerCase()) : undefined
const heals = (x: { dtype: string[]; text: string }) => !x.dtype.length && /regain[^.]*Hit Points/i.test(x.text)
/** An extra attack with a second Light weapon leaves your ability modifier out of the damage, unless you have the fighting style. */
const offhand = (c: Character, a: Attack) => { const m = Math.max(0, a.hit?.why[0]?.n ?? 0); if (!m || features(c).some(f => /^two-weapon fighting$/i.test(f.name))) return a.dmg; const { flat } = readDice(a.dmg), left = flat - m; return a.dmg.replace(/ [+−] \d+/, left ? ` ${left < 0 ? '−' : '+'} ${Math.abs(left)}` : '') }
function Doing({ s, c, bag, act, show, used, use, off, toBag, m, opened, flip }: Props & { c: Character; used: Used; use: (set: Record<string, unknown>) => Promise<boolean>; off: boolean; m: Moves; opened: string[]; flip: (id: string) => void }) {
  const { list, res, f, sl, n, per, dice, resOf, swing, cast, maneuver, feature } = m, k = casting(c), [find, setFind] = useState(''), q = find.trim().toLowerCase(), fight = s.fighting, turnNow = used.turn ?? {}, more = attacksLeft(turnNow, per)
  const gone = (w: When) => fight && w !== 'always' && turnNow[w] ? { action: 'Action used', bonus: 'Bonus action used', reaction: 'Reaction used' }[w] : ''
  const second = fight && !off ? owed(c, list, turnNow) : [], vex = m.vex()
  const noAttack = !fight ? '' : off && turnNow.reaction ? 'Reaction used' : !more && !second.length ? gone('action') : ''
  const WHEN: [When, string][] = [['action', 'Actions'], ['bonus', 'Bonus actions'], ['reaction', 'Reactions'], ['always', 'Always on, or part of something else']]
  const [look, setLook] = useState(''), lq = look.trim().toLowerCase(), levels = byLevel(m.sp.filter(r => !lq || SPELL.get(r.id)!.name.toLowerCase().includes(lq)))
  const late = (r: { id: string }) => gone(isFree(SPELL.get(r.id)!.time)), slotsLeft = (lv: number) => { const x = sl.find(y => y.lv === lv); return x ? `${x.n - Math.min(x.n, n(`slot:${lv}`))} of ${x.n} slots left` : '' }
  return <>
    <Fold title="Attacks" why={noAttack} open={opened.includes('attacks')} flip={() => flip('attacks')} keep="attacks" brief={list.map(a => a.name).join(', ')} panel>{fight && off ? <p className="help">It isn’t your turn, so an attack now uses your reaction.</p> : more > 0 && <p className="next"><b>{more} more {more === 1 ? 'attack' : 'attacks'}</b> with this action</p>}{second.map(x => <p key={x.a.key} className="next"><b>Still to make:</b> {x.a.name} attack. {x.nick ? 'Nick makes it part of your action.' : 'It uses your bonus action.'}</p>)}{vex && <p className="next"><b>Vex:</b> Advantage on your next attack on {vex.name || 'the creature you hit'}.</p>}{bag.some(h => canWear(h.data)) && <Part title="Your gear" keep="gear" tucked={bag.some(h => h.worn)} brief={bag.filter(h => h.worn).map(h => h.data.name).join(', ') || 'Nothing equipped'}><Gear bag={bag} act={act} c={c} /></Part>}<ul className="cards">{list.map(a => <li key={a.key}><button className="card split" onClick={() => swing(a)}><b className="card-name">{a.name}</b><span className="chips"><span className="strong">{a.dmg}</span>{a.grip && <span>{a.grip.now === 2 ? 'Two hands' : 'One hand'}</span>}<span>{a.range}</span>{a.mastery && <span>{a.mastery}</span>}{(k => k && <span className="good">+{k.dice} {k.type}, {k.name}</span>)(m.coated(a)?.k)}</span><strong className={a.hit ? '' : 'dc'}>{a.hit ? sign(a.hit.value) : a.dc!.replace(/^(\w{3})\w* save, /, '$1 ')}</strong></button></li>)}</ul>
      {!bag.some(h => WEAPON.has(h.data.base ?? '')) && <p className="help">Weapons in your bag show up here. <button className="link" onClick={toBag}>Open your bag</button></p>}</Fold>
    <Section title="What you have left" keep="left" brief={[...sl.map(x => `Level ${x.lv} slots ${x.n - Math.min(x.n, n(`slot:${x.lv}`))}/${x.n}`), ...res.map(r => `${r.name.replace(/ \(.*/, '')} ${r.max - Math.min(r.max, n('res:' + r.name))}/${r.max}`)].join(', ')}><ul className="rows">
      {sl.map(x => <li key={x.lv} className="res"><span><b>Level {x.lv} slots</b></span><Pips label={`level ${x.lv} slot`} max={x.n} used={Math.min(x.n, n(`slot:${x.lv}`))} set={v => use({ [`slot:${x.lv}`]: v || null })} /></li>)}
      {res.map(r => <li key={r.name} className="res"><span><b>{r.name}</b><small>{r.what}</small></span><Pips label={r.name} max={r.max} used={Math.min(r.max, n('res:' + r.name))} set={v => use({ ['res:' + r.name]: v || null })} />{r.name.startsWith('Bardic Inspiration') && <Font c={c} used={used} go={use} />}{r.name === 'Mantle of Majesty' && <MajestyBack c={c} used={used} go={use} />}</li>)}
      <li className="res"><span><b>Hit Dice (d{hitDice(c, used).die})</b><small>Spend them on a short rest</small></span><Pips label="Hit Die" max={c.level} used={hitDice(c, used).spent} set={v => use({ hd: v || null })} /></li></ul></Section>
    {dice && maneuvers(c).length > 0 && <Section title="Maneuvers" keep="maneuvers" brief={`${m.diceLeft} of ${dice.max} dice left`}><p className="help">Each one costs a superiority die. The ones that go on a hit are also one tap away when you attack.</p><div className="callouts"><ManeuverSave c={c} show={show} /></div>
      <ul className="cards">{f.filter(y => y.maneuver).map(y => <li key={y.id}><button className={'card' + (gone(y.when) ? ' gone' : '')} onClick={() => maneuver(y)}><b className="card-name">{y.name}</b><small>{y.line}</small><span className="chips"><span>{gone(y.when) || maneuverUse(y.id)}</span></span></button></li>)}</ul></Section>}
    {(k || m.sp.length > 5) && <Section title="Spells" keep={lq ? undefined : 'spells'} brief={k ? `Save DC ${k.dc.value}, ${sign(k.hit.value)} to hit` : undefined}>{k && <div className="tiles three">{spellNumbers(c, show).map(x => <button key={x.name} className="tile" onClick={x.onClick}><b>{x.value}</b><span>{x.name}</span></button>)}</div>}
      {m.sp.length > 5 && <input type="search" aria-label="Search your spells" placeholder="Search your spells" value={look} onChange={e => setLook(e.target.value)} />}{lq && !levels.length && <p className="help">No spell of yours matches that.</p>}</Section>}
    {levels.map(([lv, y]) => { const used = y.map(late), id = 'lv:' + lv   // a level folds away only when nothing in it can be cast any more this turn
      return <Fold key={id} {...levelBox(lv)} panel why={!lq && used.every(Boolean) ? new Set(used).size > 1 ? 'Used this turn' : used[0] : ''} open={opened.includes(id)} flip={() => flip(id)} keep={lq ? undefined : id} note={slotsLeft(lv)} brief={[slotsLeft(lv), ...y.map(r => SPELL.get(r.id)!.name)].filter(Boolean).join(', ')}><ul className="cards">{y.map(r => { const hit = list.find(a => a.id === r.id)
        return <SpellRow key={r.id} c={c} id={r.id} ab={r.ab} gone={late(r)} free={r.free === 'will' ? 'Free at will' : typeof r.free === 'number' && n(`res:Free ${SPELL.get(r.id)!.name}`) < r.free ? 'Free cast ready' : undefined} open={() => hit ? swing(hit) : cast(r.id, r.from, r.ab, r.free)} /> })}</ul></Fold> })}
    <Section title="Powers" keep="all" brief="What you can do besides attacks and spells">
      <input type="search" aria-label="Search your powers" placeholder="Search your powers" value={find} onChange={e => setFind(e.target.value)} />
      {WHEN.map(([w, title]) => { const x = f.filter(y => y.when === w && !y.maneuver && (!q || (y.name + y.line).toLowerCase().includes(q))); if (!x.length) return null
        return <Fold key={w} title={title} why={q ? '' : gone(w)} open={opened.includes(w)} flip={() => flip(w)} keep={q ? undefined : 'all:' + w} tucked={w === 'always'} brief={x.map(z => z.name).join(', ')}><ul className="cards">{x.map(y => { const r = resOf(y.spends ?? y.name), left = r ? r.max - Math.min(r.max, n('res:' + r.name)) : 0; return <li key={y.id}><button className="card" onClick={() => feature(y)}><b className="card-name">{y.name}</b><small>{y.line}</small>{r && <span className="chips"><span className={left ? 'good' : ''}>{left} of {r.max} left</span></span>}</button></li> })}</ul></Fold> })}</Section>
  </>
}
/** A part of the turn that closes to one line once it is used up. why says what used it. Until then a player can minimize it, by the name in keep. */
function Fold({ title, badge, className, note, why, open, flip, panel, keep, tucked, brief, children }: { title: string; badge?: ReactNode; className?: string; note?: ReactNode; why: string; open: boolean; flip: () => void; panel?: boolean; keep?: string; tucked?: boolean; brief?: string; children: ReactNode }) {
  if (why && !open) return <button className={'fold' + (panel ? ' alone' : '')} aria-expanded={false} onClick={flip}><b>{title}</b><span>{why}</span><em>Show</em></button>
  const hide = why && <button className={panel ? undefined : 'link'} aria-expanded={true} onClick={flip}>Hide</button>
  if (panel) return <Section title={title} badge={badge} className={className} note={note} side={hide || undefined} keep={hide ? undefined : keep} brief={brief}>{children}</Section>
  return <Part title={title} side={hide} keep={hide ? undefined : keep} tucked={tucked} brief={brief}>{children}</Part>
}
/** Spend a die on one maneuver, and see what it rolled and what the enemy has to beat. */
function UseManeuver({ c, id, left, go }: { c: Character; id: string; left: number; go: (text: string) => void }) {
  const m = MANEUVER.get(id)!, [got, setGot] = useState<number | 'own' | null>(null), free = !left && c.level >= 15, die = free ? 8 : superiority(c.level).die, dc = maneuverSave(c).value
  const use = (own: boolean) => { const v = own ? 'own' as const : 1 + Math.floor(Math.random() * die); toss(v === 'own' ? [] : [{ of: die, v }], () => { setGot(v); go(`uses ${m.name}${own ? '' : ` and rolls ${v} on the d${die}`}.${m.save ? ` ${abName(m.save)} save, DC ${dc}.` : ''}`) }) }
  return <>{got === null ? left || free ? <div className="stack"><button className="main" onClick={() => use(false)}>Use it and roll the d{die} ({free ? 'free' : `${left} left`})</button><button className="quiet" onClick={() => use(true)}>Use it, I’ll roll my own d{die}</button></div> : <p className="reason">No superiority dice left. They come back after a short or long rest.</p>
    : <p className="cast" role="status">{got === 'own' ? `Used. Roll your d${die}.` : <>You rolled <b>{got}</b> on the d{die}.</>}</p>}
    {m.save && <ManeuverSave c={c} />}<Rules text={m.text} /></>
}
function NoSheet({ me, bag, act, show, toSheet }: Props) {
  const w = bag.filter(h => h.worn && WEAPON.has(h.data.base ?? ''))
  return <><Paper me={me} show={show} /><Section title="Attacks and powers" keep="attacks"><Gear bag={bag} act={act} c={null} />{w.length > 0 && <ul className="rows">{w.map(h => { const x = WEAPON.get(h.data.base!)!; return <li key={h.id} className="res"><span><b>{h.data.name}</b><small>{x.dice}{h.data.bonus ? ` + ${h.data.bonus}` : ''} {x.type.toLowerCase()} plus your modifier</small></span></li> })}</ul>}
    <p>Add your character and this screen lists every attack, spell and power with your bonuses already in.</p><button className="main wide" onClick={toSheet}>Add my character</button></Section></>
}
function Own({ own, set }: { own: Counter[]; set: (o: Counter[]) => void }) {
  const [add, setAdd] = useState(false), [n, setN] = useState(''), [max, setMax] = useState('3'), [rest, setRest] = useState<'short' | 'long'>('long')
  return <Section title="Your own trackers" keep="own" tucked={!own.length} brief={own.map(o => `${o.n} ${Math.max(0, o.max - o.u)}/${o.max}`).join(', ')} side={<button className="more" aria-expanded={add} onClick={() => setAdd(!add)}>{add ? 'Cancel' : 'Add'}</button>}>
    {!own.length && !add && <p className="help">For anything with limited uses from your own books or your paper sheet, such as superiority dice.</p>}
    <ul className="rows">{own.map((o, i) => <li key={o.n + i} className="res"><span><b>{o.n}</b><small>Back on a {o.rest === 'short' ? 'short or long' : 'long'} rest <button className="link" onClick={() => set(own.filter((_, j) => j !== i))}>Remove</button></small></span><Pips label={o.n} max={o.max} used={o.u} set={u => set(own.map((x, j) => j === i ? { ...x, u } : x))} /></li>)}</ul>
    {add && <form className="newown" onSubmit={e => { e.preventDefault(); if (!n.trim()) return; set([...own, { n: n.trim(), max: Math.max(1, Math.min(99, +max || 1)), u: 0, rest }]); setN(''); setAdd(false) }}><label className="field">What is it?<input value={n} onChange={e => setN(e.target.value)} placeholder="Superiority dice (d8)" /></label><label className="field">How many?<input inputMode="numeric" value={max} onChange={e => setMax(e.target.value.replace(/\D/g, ''))} /></label>
      <div className="seg two"><button type="button" aria-pressed={rest === 'short'} onClick={() => setRest('short')}>Back on a short rest</button><button type="button" aria-pressed={rest === 'long'} onClick={() => setRest('long')}>On a long rest</button></div><button className="main wide" disabled={!n.trim()}>Add tracker</button></form>}
  </Section>
}
/** What is still spent after a rest. */
export function afterRest(used: Used, c: Character | null, long: boolean): Used {
  // Heroic Inspiration stays until it is spent, and a human wakes up with it.
  const dies = Object.fromEntries(Object.entries(used).filter(([k]) => k === 'dice' || k.startsWith('swap:') || k.startsWith('grip:') || k.startsWith('dose:')))   // how their dice look and how they hold a weapon are theirs for good, a changed die waits for the next attack, and an opened vial stays as empty as it was
  if (long) return { ...dies, ...(used.own ? { own: used.own.map(o => ({ ...o, u: 0 })) } : {}), ...(used.insp || c?.species === 'human' ? { insp: true } : {}) }
  const out: Used = { ...used }; delete out.turn
  delete out.vex
  delete out.conc; delete out.majesty; delete out.saves; delete out.drunk
  for (const k of Object.keys(out)) if (k.startsWith('coat:') || k.startsWith('item:') && k.endsWith(':short')) delete out[k]
  for (const k of ['buff:bardic', 'buff:bless', 'buff:guidance', 'buff:help']) delete out[k]   // none of these outlasts an hour's rest
  if (out.own) out.own = out.own.map(o => o.rest === 'short' ? { ...o, u: 0 } : o)
  if (c) { for (const r of resources(c)) { const k = 'res:' + r.name; if (/^Short/.test(r.back)) delete out[k]; else if (/^One back/.test(r.back) && Number(out[k])) { if (Number(out[k]) > 1) out[k] = Number(out[k]) - 1; else delete out[k] } } if (c.classId === 'warlock') for (const k of Object.keys(out)) if (k.startsWith('slot:')) delete out[k] }
  return out
}
function Rest({ me, c, bag, act, show, close }: Pick<Props, 'me' | 'c' | 'bag' | 'act' | 'show' | 'close'>) {
  const go = (long: boolean, attune = '') => { close(); void act('rest', { long, used: afterRest(me.used ?? {}, c, long), ...(attune ? { attune } : {}) }) }
  const nap = async (dice: number, heal: number, attune: string) => { close(); const used = afterRest(me.used ?? {}, c, false); if (dice) used.hd = (Number(used.hd) || 0) + dice; if (!await act('rest', { long: false, used, ...(attune ? { attune } : {}) })) return; if (heal) await act('hp', { by: heal })
    if (canRecover(c, used)) show({ title: 'Arcane Recovery', body: <ArcaneRecovery c={c!} used={used} go={set => { close(); void act('used', { set }); void act('roll', { text: 'uses Arcane Recovery.' }) }} /> }) }
  return <Section title="Rest" keep="rest" brief="Short or long"><div className="pair"><button className="quiet" onClick={() => show({ title: 'Short rest', body: c ? <ShortRest me={me} c={c} bag={bag} go={(dice, heal, attune) => void nap(dice, heal, attune)} /> : <PlainRest bag={bag} go={attune => go(false, attune)} /> })}>Short rest</button>
    <button className="quiet" onClick={() => show({ title: 'Long rest', body: <><p>Eight hours. You go back to {me.max_hp} hit points, and every Hit Die, slot and limited use comes back.{c?.species === 'human' && ' You also gain Heroic Inspiration.'}</p><button className="main wide" onClick={() => go(true)}>Take a long rest</button></> })}>Long rest</button></div></Section>
}
