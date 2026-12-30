import { useRef, useState, type ReactNode } from 'react'
import { Rules } from '../ui/bits'
import { Part } from '../ui/folds'
import { byLevel, levelBox } from '../ui/SpellCard'
import { SPELL, WEAPON } from '../rules/data'
import { abilities, hasFeat, mod, prof, sign, type Attack, type Held as Feature } from '../rules/engine'
import { friends as allies } from './aim'
import { owed } from './mastery'
import { BASICS, type Basic } from './basics'
import { boost, spendBoons, type Boon } from './boons'
import { CoatPick } from './Coat'
import { coatOf, dosesLeft } from './magic'
import { checks } from './checks'
import { condName } from './parts'
import type { Moves, Props } from './Play'
import { lucky } from './powers'
import { Roller } from './Roller'
import { attacked, attacksLeft, did, spent, undo, unready, type Slot } from './turn'
import type { Held, Turn } from './types'

export type { Slot }
export const SLOT: Record<Slot, string> = { action: 'Your action', bonus: 'Your bonus action', reaction: 'Your reaction' }
const NONE = { action: '', bonus: 'Nothing you have uses a bonus action right now. That’s fine: not every turn has one.', reaction: '' }
const STUCK = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'], QUICK = ['disengage', 'hide', 'dash']
export const healing = (h: Held) => h.data.text?.match(/regains? (\d+d\d+(?: ?\+ ?\d+)?) Hit Points/i)?.[1]
type P = Omit<Props, 'close'> & { k: Slot; close: () => void; m: Moves | null; turn: Turn; mine: boolean; use: (set: Record<string, unknown>) => Promise<boolean>; tell: (t: string) => void; insp?: () => void; given: Boon[]; start?: Pick; pick?: (at: Pick) => void }
export type Pick = { basic: Basic } | { drink: Held } | { coat: Held } | { grab: 'Grapple' | 'Shove' } | 'chance' | 'readied' | 'attack'

const Row = ({ name, hint, tag, go }: { name: string; hint?: string; tag?: string | number | false; go: () => void }) => <button onClick={go}><span>{name}{hint && <small>{hint}</small>}</span>{tag !== undefined && tag !== false && <b>{tag}</b>}</button>
const Group = ({ title, children }: { title: string; children: ReactNode[] }) => children.length ? <><h3>{title}</h3><div className="checks">{children}</div></> : null

/** What this character can do with one part of their turn, right now. Names first, and a tap for the rest.
    A list that stays on screen passes pick, to open that rest somewhere else, where start says what to open. */
export function Menu(p: P) {
  const { k, m, me, c, bag, turn, mine, use, tell, close, s } = p, [at, setIn] = useState<Pick | null>(p.start ?? null), setAt = p.pick ?? setIn
  const live = useRef(p); live.current = p
  const set = (t: Turn) => { void use({ turn: t }); close() }, stuck = me.hp === 0 ? 'you are down' : me.conditions.filter(x => STUCK.includes(x)).map(x => `you are ${condName(x)}`)[0]
  if (at) return <div className="menu">{!p.start && <button className="link" onClick={() => setIn(null)}>Back to your choices</button>}<One {...p} now={() => live.current} at={at} set={set} /></div>
  const open = (go: () => void) => () => { close(); go() }, more = m ? attacksLeft(turn, m.per) : 0, cunning = !!m?.f.some(y => y.id === 'rogue_cunning-action')
  const own = (m?.f ?? []).filter(y => y.when === k && y.id !== 'rogue_cunning-action'), has = (y: Feature) => m!.leftOf(y) !== 0 || !!y.maneuver && c!.level >= 15
  const spells = m ? m.spells(k).filter(r => !/minute|hour/i.test(SPELL.get(r.id)!.time)) : [], surge = m?.f.find(y => y.id === 'fighter_action-surge'), arms = m?.list.filter(a => WEAPON.has(a.id)) ?? [], isLight = (a: Attack) => WEAPON.get(a.id)!.props.includes('light'), pair = !!c && hasFeat(c, 'dual-wielder'),
    light = arms.filter(a => isLight(a) || pair && arms.some(isLight) && !WEAPON.get(a.id)!.ranged && !WEAPON.get(a.id)!.props.includes('two-handed'))
  const out = [...own.filter(y => !has(y)).map(y => y.name), ...(m ? spells.filter(r => !m.castable(r)).map(r => SPELL.get(r.id)!.name) : [])]
  const basics = (l: Basic[]) => l.map(b => <Row key={b.id} name={b.name} hint={b.hint} go={() => setAt({ basic: b })} />)
  const attack = (a: Attack, how?: 'offhand') => <Row key={a.key} name={a.name} tag={a.hit ? sign(a.hit.value) : a.dc!.replace(/^(\w{3})\w* save, /, '$1 ')} go={open(() => m!.swing(a, undefined, how))} />
  const powers = own.filter(has).map(y => { const left = m!.leftOf(y); return <Row key={y.id} name={y.name} tag={left !== undefined && `${left} left`} go={open(() => y.maneuver ? m!.maneuver(y) : m!.feature(y))} /> })
  const drinks = k === 'bonus' ? bag.filter(healing).map(h => <Row key={h.id} name={`Drink ${h.data.name}`} tag={h.qty > 1 && `${h.qty} left`} go={() => setAt({ drink: h })} />) : []
  const coats = k === 'bonus' && bag.some(h => WEAPON.has(h.data.base ?? '')) ? bag.filter(h => coatOf(h.data)).map(h => <Row key={h.id} name={`Put ${h.data.name} on a weapon`} tag={`${dosesLeft(h, me.used)} left`} go={() => setAt({ coat: h })} />) : []
  const casts = m ? byLevel(spells.filter(m.castable)).map(([lv, l]) => <Part key={lv} title={levelBox(lv).title} keep={'menu:lv:' + lv} brief={l.map(r => SPELL.get(r.id)!.name).join(', ')}><div className="checks">{l.map(r => { const x = SPELL.get(r.id)!; return <Row key={r.id} name={x.name} tag={!x.lv || r.free === 'will' || typeof r.free === 'number' && m.n(`res:Free ${x.name}`) < r.free ? 'Free' : `Lv ${x.lv}`} go={open(() => m.cast(r.id, r.from, r.ab, r.free))} /> })}</div></Part>) : []
  // With Nick the extra attack belongs to the action, so it is not offered as a bonus action.
  const nick = arms.filter(isLight).length > 1 && arms.some(a => a.mastery === 'Nick'), owing = m && c && mine ? owed(c, m.list, turn) : []
  const second = k === 'bonus' && light.length > 1 && !nick ? light.map(a => attack(a, 'offhand')) : []
  return <div className="menu">
    {stuck && <p className="reason">You can’t do any of this while {stuck}.</p>}
    {turn[k] ? <div className="state"><span>{more && k === 'action' ? <><b>{more} more {more === 1 ? 'attack' : 'attacks'}</b> with this action</> : k === 'reaction' ? 'Used until your next turn' : 'Used this turn'}</span><button className="link" onClick={() => set(undo(turn, k))}>Take it back</button></div>
      : s.turn && !mine && k !== 'reaction' && <p className="help">It isn’t your turn yet, so this is a good time to plan.{k === 'action' && ' An attack made now uses your reaction.'}</p>}
    {k === 'action' && !!turn.action && surge && !!m!.leftOf(surge) && <button className="main wide" onClick={open(() => m!.feature(surge))}>Action Surge: take another action</button>}
    {k === 'reaction' && <Group title="When it happens">{[...(turn.on?.includes('ready:action') ? [<Row key="r" name="Do what you readied" hint={turn.ready} go={() => setAt('readied')} />] : []), <Row key="o" name="Opportunity attack" hint="When an enemy walks away from you" go={() => setAt('chance')} />]}</Group>}
    {k === 'action' && <Group title="Attack">{m ? [...m.list.map(a => attack(a)), <Row key="g" name="Grapple" hint="Hold an enemy in place" go={() => setAt({ grab: 'Grapple' })} />, <Row key="s" name="Shove" hint="Push back or knock down" go={() => setAt({ grab: 'Shove' })} />] : [<Row key="a" name="Attack" hint="With a weapon or your fists" go={() => setAt('attack')} />]}</Group>}
    <Group title="Your abilities">{[...powers, ...(k === 'bonus' && cunning ? basics(QUICK.map(id => BASICS.find(b => b.id === id)!)) : [])]}</Group>
    <Group title="Second weapon">{second}</Group>
    {k === 'action' && <Group title="Still to make with this action">{owing.filter(x => x.nick).map(x => attack(x.a))}</Group>}
    {k === 'bonus' && nick && <p className="help">Because of Nick, your second weapon attack is part of your Attack action. Your bonus action is free for something else.</p>}
    {k === 'action' && <Group title="Anyone can do these">{basics(BASICS)}</Group>}
    {casts}<Group title="From your bag">{[...drinks, ...coats]}</Group>
    {k === 'bonus' && !powers.length && !cunning && !casts.length && !drinks.length && !coats.length && !second.length && <p>{NONE.bonus}</p>}
    {!m && <p className="help">Add your character to see your own abilities and spells here.</p>}
    {out.length > 0 && <p className="help">Back after a rest: {out.join(', ')}.</p>}
    {s.fighting && !turn[k] && <button className="quiet wide" onClick={() => { tell(`uses their ${k === 'bonus' ? 'bonus action' : k}.`); set(spent(turn, k)) }}>Something else: mark it used</button>}
  </div>
}
function One({ at, k, m, me, c, s, bag, now: table, turn, mine, use, set, tell, insp, given, close, act }: P & { now: () => { me: Props['me']; s: Props['s'] }; at: Pick; set: (t: Turn) => void }) {
  const [roll, setRoll] = useState(''), [plan, setPlan] = useState(''), open = (go: () => void) => () => { close(); go() }
  if (at === 'chance' || at === 'readied') {
    const ready = at === 'readied', hits = m?.list.filter(a => m.weapon(a) && (ready || !WEAPON.get(a.id)?.ranged)) ?? []
    return <><h3>{ready ? 'Do what you readied' : 'Opportunity attack'}</h3><p>{ready ? turn.ready || 'The thing you were waiting for just happened.' : 'An enemy you can see walks out of your reach without disengaging. Hit it once before it goes.'}</p>
      {hits.length > 0 && <div className="stack">{hits.map(a => <button key={a.key} className="main" onClick={open(() => m!.swing(a, undefined, ready ? 'readied' : 'reaction'))}>{a.name}</button>)}</div>}
      {(ready || !m) && <button className={(hits.length ? 'quiet' : 'main') + ' wide'} onClick={() => { tell(ready ? 'does what they readied.' : 'makes an opportunity attack.'); set(spent(ready ? unready(turn) : turn, 'reaction')) }}>{ready && hits.length ? 'It wasn’t a weapon attack' : 'Do it'}</button>}</>
  }
  if (at === 'attack') return <><h3>Attack</h3><p>Roll a d20 and add your bonus from your sheet. Your weapons are under Attacks and powers.</p><button className="main wide" onClick={() => { tell('attacks.'); set(spent(turn, 'action')) }}>Attack</button></>
  if ('grab' in at) {
    const ab = abilities(c!), str = mod(ab.str.value), dc = 8 + prof(c!.level) + (c!.classId === 'monk' ? Math.max(str, mod(ab.dex.value)) : str), hold = at.grab === 'Grapple'
    return <><h3>{at.grab}</h3><p>The enemy makes a <b>Strength or Dexterity save, DC {dc}</b>. They pick which.</p><Rules text={hold ? 'If they fail, they are Grappled: their Speed is 0, and their attacks on anyone but you have Disadvantage. You need a free hand, and they can be at most one size bigger than you. You can drag them, at half speed.' : 'If they fail, push them 5 feet away or knock them Prone. Friends next to a Prone enemy attack it with Advantage. They can be at most one size bigger than you.'} />
      <button className="main wide" onClick={() => { tell(`tries to ${at.grab.toLowerCase()} (Strength or Dexterity save, DC ${dc}).`); set(attacked(turn, m!.per, { off: !mine })) }}>{at.grab}{m!.per > 1 ? ', in place of one attack' : ''}</button></>
  }
  if ('coat' in at) return <><h3>{at.coat.data.name}</h3><CoatPick h={at.coat} bag={bag} now={table} act={act} close={close} /></>
  if ('drink' in at) return <><h3>{at.drink.data.name}</h3><Roller ask={{ title: at.drink.data.name, dmg: `${healing(at.drink)} healing`, extras: [], note: 'Drinking it, or giving it to someone next to you, takes a bonus action.', aim: { heal: true, many: false, targets: allies(s, me.id), pre: [me.id], send: hits => { if (hits.length) void act('hit', { hits, heal: true, what: at.drink.data.name }) } } }} tell={tell} done={() => { void act('drop', { inv: at.drink.id, qty: 1, why: 'used' }); set(spent(turn, 'bonus')) }} /></>
  const b = at.basic, list = checks(c, me).filter(x => b.checks?.includes(x.id)), now = list.find(x => x.id === roll), go = () => { const t = did(turn, k, ['dodge', 'disengage', 'dash', 'hide', 'ready'].includes(b.id) ? b.id : undefined); set(b.id === 'ready' ? { ...t, ready: plan.trim().slice(0, 140) } : t) }
  if (now) { const x = boost(given, 'check', { conditions: me.conditions }); return <><h3>{b.name}: {now.title}</h3><Roller key={now.id} ask={{ title: now.title, hit: now.hit, adv: Math.min(1, now.adv + +x.adv), floor: now.floor, note: [b.id === 'hide' && '15 or higher hides you.', now.note, ...x.why].filter(Boolean).join(' '), extras: [], auto: x.auto, offer: x.offer, luck: lucky(c), mind: m?.mind() }} insp={insp} tell={tell} done={used => { const gone = spendBoons(given, 'check', used); if (Object.keys(gone).length) void use(gone); go() }} /></> }
  const friends = s.players.filter(p => p.id !== me.id)
  if (b.id === 'help' && friends.length) return <><h3>Who are you helping?</h3><div className="stack">{friends.map(p => <button key={p.id} className="main" onClick={() => { void act('buff', { kind: 'help', to: p.id }); tell(`helps ${p.name}.`); go() }}>{p.name}</button>)}</div>
    <p className="help">Their screen shows Advantage until they roll, or until your next turn.</p><Rules text={b.text} />
    <button className="quiet wide" onClick={() => { tell(b.log); go() }}>Help someone who isn’t listed</button></>
  return <><h3>{b.name}</h3>
    {b.id === 'ready' && <label className="field">What are you waiting for, and what will you do?<input value={plan} maxLength={140} placeholder="When the door opens, I shoot" onChange={e => setPlan(e.target.value)} /></label>}
    {list.length > 0 ? <div className="checks">{list.map(x => <Row key={x.id} name={list.length > 1 ? x.title : `Roll ${x.title}`} tag={sign(x.hit)} go={() => setRoll(x.id)} />)}</div>
      : <button className="main wide" onClick={() => { tell(b.id === 'ready' && plan.trim() ? `readies: ${plan.trim()}` : b.log); go() }}>{b.name}</button>}
    <Rules text={b.text} />
    {list.length > 0 && <button className="quiet wide" onClick={() => { tell(b.log); go() }}>{b.name} without rolling</button>}</>
}
