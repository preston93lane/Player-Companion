import { condsIn } from './moves'
import { condName } from './parts'
import { itemVs, usesKey, working } from './magic'
import { useMemo, useState } from 'react'
import type { Character } from '../rules/character'
import { abilities, features, mod, resources, slots } from '../rules/engine'
import { boons, boost, spendBoons } from './boons'
import { checks } from './checks'
import { toss } from './dice'
import { Roller } from './Roller'
import { scaled, sayParts, soften, wards, type Part } from './harm'
import type { Held, Act, Player, Used } from './types'

/** Features and species traits that change what the screen does, rather than only being read. */
export const knows = (c: Character | null, id: string) => !!c && features(c).some(f => f.id === id)
export const lucky = (c: Character | null) => knows(c, 'sp_luck')
/** Saves this character has Advantage on only when they are against one particular thing. */
export const versus = (c: Character | null) => [knows(c, 'sp_brave') && 'Against being Frightened (Brave)', knows(c, 'sp_fey-ancestry') && 'Against being Charmed (Fey Ancestry)'].filter((x): x is string => !!x)
/** Shield adds 5 to Armor Class until the start of your next turn, which is when the turn's marks are wiped. */
export const shieldAC = (used: Used | undefined, fighting: boolean) => fighting && used?.turn?.on?.includes('shield:reaction') ? 5 : 0
/** Concentration saves still to roll, as their DCs. The database adds one for every hit taken while concentrating. */
export const conSaves = (me: Pick<Player, 'used' | 'conditions'>) => me.conditions.includes('concentrating') ? String(me.used?.conc ?? '').split(',').map(Number).filter(n => n > 0) : []

export function ConSave({ bag, me, c, players, dc, more, act }: { bag: Held[]; me: Player; c: Character | null; players: Player[]; dc: number; more: number[]; act: Act }) {
  const save = checks(c, me).find(x => x.id === 'save:con')!, given = boons(me, players), b = boost(given, 'save', { conditions: me.conditions, turn: me.used?.turn, ability: 'con' })
  const tell = (text: string) => void act('roll', { text })
  const ward = bag.find(h => working(h) && h.data.fx?.keepConc && Number(me.used?.[usesKey(h)] ?? 0) < (h.data.fx.uses?.n ?? 1))
  return <><p>You were hit while concentrating. Roll <b>{dc} or higher</b> to keep your spell.</p>
    {ward && <button className="quiet wide" onClick={() => { void act('used', { set: { [usesKey(ward)]: Number(me.used?.[usesKey(ward)] ?? 0) + 1, conc: more.length ? more.join(',') : null } }); tell(`keeps concentrating with ${ward.data.name}.`) }}>Keep it without rolling ({ward.data.name})</button>}
    <Roller ask={{ title: save.title, hit: save.hit, adv: Math.min(1, save.adv + +b.adv), note: [save.note, ...b.why].filter(Boolean).join(' '), extras: [], auto: b.auto, offer: b.offer, luck: lucky(c), versus: itemVs(bag, me.used, 'save') }} tell={tell} done={(used, r) => {
      const kept = r.total !== undefined && r.total >= dc
      void act('used', { set: { ...spendBoons(given, 'save', used), conc: kept && more.length ? more.join(',') : null } })
      tell(kept ? 'keeps concentrating.' : 'loses concentration.')
      if (!kept) void act('conditions', { list: me.conditions.filter(x => x !== 'concentrating') })
    }} /></>
}

export function Mantle({ c, me, players, left, go }: { c: Character; me: Player; players: Player[]; left: number; go: (to: string[], temp: number) => void }) {
  const die = Number(resources(c).find(r => r.name.startsWith('Bardic Inspiration'))?.name.match(/d(\d+)/)?.[1] ?? 6), most = Math.max(1, mod(abilities(c).cha.value))
  const [to, setTo] = useState<string[]>([]), [n, setN] = useState(''), ok = +n >= 1 && +n <= die
  if (!left) return <p className="reason">No Bardic Inspiration left.</p>
  return <><h3>Who gets it? <small>up to {most}</small></h3>
    <div className="filters targets">{players.filter(p => p.id !== me.id).map(p => <button key={p.id} className="filter ally" aria-pressed={to.includes(p.id)} disabled={!to.includes(p.id) && to.length >= most} onClick={() => setTo(to.includes(p.id) ? to.filter(x => x !== p.id) : [...to, p.id])}>{p.name}</button>)}</div>
    <div className="throw"><button className="main" onClick={() => { const v = 1 + Math.floor(Math.random() * die); toss([{ of: die, v }], () => setN(String(v))) }}>Roll the d{die}</button><label>or type your d{die}<input inputMode="numeric" value={n} placeholder={`1–${die}`} onChange={e => setN(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label></div>
    {ok && <p className="result" role="status"><b>{2 * +n}</b><span>temporary hit points for each of them</span></p>}
    <button className="main wide" disabled={!ok || !to.length} onClick={() => go(to, 2 * +n)}>Give it <small>Bonus action, one Bardic Inspiration ({left} left)</small></button></>
}

/** Spent spell slots a wizard can take back: levels adding up to half their wizard level, rounded up. */
export function ArcaneRecovery({ c, used, go }: { c: Character; used: Used; go: (set: Record<string, unknown>) => void }) {
  const budget = Math.ceil(c.level / 2), spent = slots(c).filter(s => s.lv < 6).map(s => ({ lv: s.lv, n: Math.min(s.n, Number(used[`slot:${s.lv}`]) || 0) })).filter(s => s.n)
  const [take, setTake] = useState<Record<number, number>>({}), total = Object.entries(take).reduce((t, [lv, n]) => t + +lv * n, 0)
  if (Number(used['res:Arcane Recovery'])) return <p className="reason">Already used. It comes back after a long rest.</p>
  if (!spent.some(s => s.lv <= budget)) return <p className="reason">No spent slots to get back.</p>
  return <><p>When you finish a short rest, get back spent slots. Their levels can add up to <b>{budget}</b>. Once per long rest.</p>
    {spent.map(s => <div key={s.lv} className="count"><span>Level {s.lv} <small>{s.n} spent</small></span><button aria-label={`One level ${s.lv} slot fewer`} disabled={!take[s.lv]} onClick={() => setTake({ ...take, [s.lv]: take[s.lv] - 1 })}>−</button><output>{take[s.lv] ?? 0}</output><button aria-label={`One level ${s.lv} slot more`} disabled={(take[s.lv] ?? 0) >= s.n || total + s.lv > budget} onClick={() => setTake({ ...take, [s.lv]: (take[s.lv] ?? 0) + 1 })}>+</button></div>)}
    <button className="main wide" disabled={!total} onClick={() => go({ 'res:Arcane Recovery': 1, ...Object.fromEntries(spent.filter(s => take[s.lv]).map(s => [`slot:${s.lv}`, s.n - take[s.lv] || null])) })}>Get them back</button></>
}
/** Whether there is anything Arcane Recovery could give back right now. */
export const canRecover = (c: Character | null, used: Used) => knows(c, 'wizard_arcane-recovery') && !Number(used['res:Arcane Recovery']) && slots(c!).some(s => s.lv <= Math.ceil(c!.level / 2) && Number(used[`slot:${s.lv}`]) > 0)

/** Font of Inspiration: a spell slot buys back one Bardic Inspiration, with no action. */
export function Font({ c, used, go }: { c: Character; used: Used; go: (set: Record<string, unknown>) => void }) {
  const key = 'res:' + resources(c).find(r => r.name.startsWith('Bardic Inspiration'))?.name, spent = Number(used[key]) || 0
  const open = slots(c).find(s => (Number(used[`slot:${s.lv}`]) || 0) < s.n)
  return knows(c, 'bard_font-of-inspiration') && spent && open ? <button className="quiet wide" onClick={() => go({ [`slot:${open.lv}`]: (Number(used[`slot:${open.lv}`]) || 0) + 1, [key]: spent - 1 || null })}>Trade a level {open.lv} slot for one Inspiration</button> : null
}
/** Mantle of Majesty can be bought back with a spell slot of level 3 or higher. */
export function MajestyBack({ c, used, go }: { c: Character; used: Used; go: (set: Record<string, unknown>) => void }) {
  const open = slots(c).find(s => s.lv >= 3 && (Number(used[`slot:${s.lv}`]) || 0) < s.n)
  return Number(used['res:Mantle of Majesty']) && open ? <button className="quiet wide" onClick={() => go({ [`slot:${open.lv}`]: (Number(used[`slot:${open.lv}`]) || 0) + 1, 'res:Mantle of Majesty': null })}>Spend a level {open.lv} slot to get it back</button> : null
}

export type SaveDue = { ab: string; dc: number; by: number; half: boolean; what: string; from?: string | null; parts?: Part[] }
/** Saving throws the DM is waiting on. */
export const savesDue = (me: Pick<Player, 'used'>): SaveDue[] => { try { const l = JSON.parse(String(me.used?.saves || '[]')); return Array.isArray(l) ? l : [] } catch { return [] } }
/** Roll one, and whatever damage it leaves applies itself. */
export function SaveAsk({ bag, me, c, players, due, act }: { bag: Held[]; me: Player; c: Character | null; players: Player[]; due: SaveDue[]; act: Act }) {
  const q = due[0], save = checks(c, me).find(x => x.id === 'save:' + q.ab)!, given = boons(me, players), b = boost(given, 'save', { conditions: me.conditions, turn: me.used?.turn, ability: q.ab })
  // Paralyzed, stunned and the like fail Strength and Dexterity saves whatever the die says.
  const helpless = (q.ab === 'str' || q.ab === 'dex') && ['paralyzed', 'petrified', 'stunned', 'unconscious'].some(x => me.conditions.includes(x))
  const tell = (text: string) => void act('roll', { text }), conds = condsIn(q.what), what = q.what.replace(/ ?\(fail: [^)]*\)$/, '') || 'it'
  // What they resist by themselves is on already. Anything switched on, such as Rage or a potion, is one tap.
  const parts = q.parts?.length ? scaled(q.parts, q.by) : [{ n: q.by, t: '' }], own = useMemo(() => wards(c, me, bag), [c, me, bag]), kinds = [...new Set(parts.map(x => x.t))], [flip, setFlip] = useState<string[]>([])
  const alone = (t: string) => soften([{ ...parts.find(x => x.t === t)!, n: 4, p: false }], own, { conditions: me.conditions }).n, resists = (t: string) => alone(t) < 4 !== flip.includes(t)
  const guard = Object.fromEntries(kinds.map(t => [t, !flip.includes(t) ? own[t] ?? '' : resists(t) ? 'r' : ''])), conditions = kinds.some(t => flip.includes(t)) ? [] : me.conditions
  const evades = q.ab === 'dex' && q.half && !helpless && !me.conditions.includes('incapacitated') && (knows(c, 'rogue_evasion') || knows(c, 'monk_evasion'))
  const taken = (ok: boolean) => ok ? !q.half || evades ? 0 : soften(parts, guard, { half: true, conditions }).n : soften(parts, guard, { half: evades, conditions }).n
  const settle = (passed: boolean, set: Record<string, unknown> = {}) => {
    const take = taken(passed); void act('used', { set: { ...set, saves: due.length > 1 ? JSON.stringify(due.slice(1)) : null } })
    const falls = passed ? [] : conds, so = falls.length ? ` Now ${falls.map(condName).join(' and ')}.` : ''
    // Before the damage: dropping to 0 hit points ends concentration, and a list sent afterwards would bring it back.
    if (falls.some(k => !me.conditions.includes(k))) void act('conditions', { list: [...new Set([...me.conditions, ...falls])] })
    if (q.by) tell(`${passed ? 'saves' : 'fails'}${take ? ` and takes ${take}` : ' and takes nothing'}.${so}`); else tell(passed ? 'saves.' : 'fails the save.' + so)
    if (take) void act('hp', { by: -take, from: q.from ?? null }) }
  return <><p><b>{save.title}, DC {q.dc}</b>{q.what ? ` against ${what}` : ''}.{conds.length > 0 && ` Fail: ${conds.map(condName).join(', ')}.`}{q.by > 0 && ` Fail: ${taken(false)} damage. Save: ${taken(true) || 'none'}.`}</p>
    {q.by > 0 && <div className="filters">{kinds.filter(t => !parts.some(x => x.t === t && x.p)).map(t => <button key={t} className="filter boon" aria-pressed={resists(t)} onClick={() => setFlip(flip.includes(t) ? flip.filter(x => x !== t) : [...flip, t])}>{resists(t) && !flip.includes(t) && alone(t) === 0 ? `You are immune to ${t}` : resists(t) ? `You resist ${t || 'this'}: half` : `I resist ${t || 'this'}`}</button>)}</div>}
    {evades && <p className="help">Evasion: nothing if you save, half if you fail.</p>}
    {helpless ? <><p className="reason">You can’t move, so this save fails without a roll.</p><button className="main wide" onClick={() => settle(false)}>{taken(false) ? `Take ${taken(false)} damage` : 'OK'}</button></> :
    <Roller ask={{ title: save.title, verdict: n => { const ok = n >= q.dc, d = taken(ok); return { ok, text: `${ok ? 'You save.' : 'You fail.'}${q.by ? d ? ` You take ${d}${sayParts(parts) && parts.length < 2 ? ` ${sayParts(parts)}` : ''} damage.` : ' You take nothing.' : ''}` } }, hit: save.hit, adv: Math.min(1, save.adv + +b.adv), note: [save.note, ...b.why].filter(Boolean).join(' '), extras: [], auto: b.auto, offer: b.offer, luck: lucky(c), versus: [...versus(c), ...itemVs(bag, me.used, 'save')] }} tell={tell} done={(used, r) => settle(r.total !== undefined && r.total >= q.dc, spendBoons(given, 'save', used))} />}</>
}
