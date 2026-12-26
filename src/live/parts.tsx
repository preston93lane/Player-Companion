import { says } from './magic'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Callout, Pop, Rules, type Sheet } from '../ui/bits'
import { WEAPON, ARMOR, D } from '../rules/data'
import { MASTERY_LINE } from '../rules/meta'
import type { Note } from './api'
import { coins, KIND_ONE, readCoins } from './items'
import type { Item } from './types'

/** Keeps a problem in one part of the screen from taking the rest down with it. */
export class Guard extends Component<{ name: string; children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <section className="panel"><h2>{this.props.name}</h2><div className="panel-body"><p>Something saved here can’t be shown. Everything else still works.</p><button className="quiet" onClick={() => this.setState({ bad: false })}>Try again</button></div></section> : this.props.children }
}
export function Toast({ note, close }: { note: Note; close: () => void }) {
  return note && <div className={'toast live-toast' + (note.bad ? ' bad' : '')} role="status"><span>{note.text}</span><button onClick={note.undo ?? close}>{note.undo ? 'Undo' : 'OK'}</button></div>
}
export function useSheet() { const [s, show] = useState<Sheet>(null); return { show, close: () => show(null), pop: <Pop sheet={s} close={() => show(null)} /> } }
const SHUT = 'player-companion.minimized', shutNow = (): string[] => { try { const l = JSON.parse(localStorage.getItem(SHUT) ?? '[]'); return Array.isArray(l) ? l : [] } catch { return [] } }
/** Whether someone has minimized a part of their screen. This device remembers it. No id means it always stays open. */
export function useMinimized(id?: string): [boolean, () => void] {
  const [list, set] = useState(shutNow), shut = !!id && list.includes(id)
  return [shut, () => { if (!id) return; const rest = shutNow().filter(x => x !== id), next = shut ? rest : [...rest, id]; set(next); try { localStorage.setItem(SHUT, JSON.stringify(next)) } catch { /* only the memory of it is lost */ } }]
}
/** A titled box. With keep, its title is a button that minimizes it, and keep is the name that is remembered by. */
export function Section({ title, side, children, className = '', keep }: { title: string; side?: ReactNode; children: ReactNode; className?: string; keep?: string }) {
  const [shut, flip] = useMinimized(keep)
  return <section className={('panel ' + className).trim() + (shut ? ' shut' : '')}><h2>{keep ? <button className="mini" aria-expanded={!shut} onClick={flip}>{title}</button> : title}{side && !shut && <span className="side">{side}</span>}</h2>{!shut && <div className="panel-body">{children}</div>}</section>
}
/** Heroic Inspiration, lit while you have it. */
export const Star = ({ on, flip, className = '', name = '' }: { on: boolean; flip: () => void; className?: string; name?: string }) => <button className={('star ' + className).trim()} aria-pressed={on} aria-label={`${name}Heroic Inspiration: ${on ? 'ready. Tap once it is used' : 'none. Tap to add it'}`} onClick={flip}><span aria-hidden>{on ? '★' : '☆'}</span> Inspiration</button>
export function Bar({ hp, max, temp = 0 }: { hp: number; max: number; temp?: number }) {
  const p = max ? Math.min(100, hp / max * 100) : 0
  const bar = <div className={'hpbar' + (p <= 25 ? ' low' : p <= 50 ? ' half' : '')} aria-hidden><i style={{ width: `${p}%` }} /></div>
  return temp > 0 ? <div className="bars">{bar}<div className="hpbar tmp" aria-hidden><i style={{ width: `${Math.min(100, max ? temp / max * 100 : 100)}%` }} /></div></div> : bar
}
/** A box for one number or a few words that saves when you leave it or press Enter. */
export function Edit({ value, save, label, type = 'text', className = '', placeholder }: { value: string | number; save: (v: string) => void; label: string; type?: 'text' | 'number'; className?: string; placeholder?: string }) {
  const [t, setT] = useState(String(value)), busy = useRef(false)
  useEffect(() => { if (!busy.current) setT(String(value)) }, [value])
  const done = () => { busy.current = false; if (t.trim() !== String(value)) { if (type === 'number' && t.trim() !== '' && !Number.isFinite(+t)) setT(String(value)); else save(t.trim()) } }
  return <input className={className} aria-label={label} placeholder={placeholder} inputMode={type === 'number' ? 'numeric' : undefined} value={t} onFocus={e => { busy.current = true; if (type === 'number') e.target.select() }} onChange={e => setT(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setT(String(value)); busy.current = false } }} />
}
export function Money({ label, go, verb }: { label: string; verb: string; go: (cp: number) => void }) {
  const [t, setT] = useState(''), n = readCoins(t)
  return <form className="oneline" onSubmit={e => { e.preventDefault(); if (n) { go(n); setT('') } }}><input aria-label={label} placeholder="12 gp 5 sp" value={t} onChange={e => setT(e.target.value)} /><button className="quiet" disabled={!n}>{verb}{n ? ` ${coins(n)}` : ''}</button></form>
}
/** "Longsword, +1, rare" and what it does in a fight, without opening anything. */
export function itemLine(i: Item) {
  const w = WEAPON.get(i.base ?? ''), a = ARMOR.get(i.base ?? '')
  return [w ? `${i.dice ?? w.dice}${i.bonus ? ` + ${i.bonus}` : ''} ${w.type.toLowerCase()}` : a ? (a.kind === 'shield' ? `+${2 + (i.bonus ?? 0)} AC` : `AC ${a.base + (i.bonus ?? 0)}, ${a.kind}`) : i.kind === 'armor' && i.bonus ? `+${i.bonus} AC` : KIND_ONE[i.kind] ?? i.kind, i.rarity && i.rarity !== 'mundane' ? i.rarity : '', i.att ? 'attunement' : ''].filter(Boolean).join(', ')
}
/** The color of an item's rarity, as a class. */
export const tint = (i: Item) => ' r-' + (i.rarity ?? 'common').replace(' ', '-')
/** Long words get smaller letters, so a square never splits Quarterstaff in two. */
export const snug = (name: string) => { const n = Math.max(...name.split(/[\s-]+/).map(w => w.length)); return n > 10 ? ' snugger' : n > 8 ? ' snug' : '' }
/** The few facts that tell one item from another, as small tags. The first ones matter in a fight. */
export function ItemChips({ i, more = [] }: { i: Item; more?: (string | false | null | undefined)[] }) {
  const w = WEAPON.get(i.base ?? ''), a = ARMOR.get(i.base ?? ''), strong = [w && `${i.dice ?? w.dice}${i.bonus ? ` + ${i.bonus}` : ''} ${w.type.toLowerCase()}`, a && (a.kind === 'shield' ? `+${2 + (i.bonus ?? 0)} AC` : `AC ${a.base + (i.bonus ?? 0)}`), i.more && `+${i.more}`, (i.ac || (i.kind === 'armor' && !a && i.bonus)) && `+${i.ac || i.bonus} AC`, i.saves && `+${i.saves} saves`].filter(Boolean)
  const plain = [a && a.kind !== 'shield' ? `${a.kind[0].toUpperCase()}${a.kind.slice(1)} armor` : KIND_ONE[i.kind] ?? i.kind, i.rarity && i.rarity !== 'mundane' && i.rarity[0].toUpperCase() + i.rarity.slice(1), i.att && 'Attunement'].filter(Boolean)
  return <span className="chips">{strong.map(x => <span key={x as string} className="strong">{x}</span>)}{plain.map(x => <span key={x as string}>{x}</span>)}{more.map(x => x && <span key={x} className="good">{x}</span>)}</span>
}
export function ItemFacts({ i }: { i: Item }) {
  const w = WEAPON.get(i.base ?? ''), a = ARMOR.get(i.base ?? ''), plus = i.bonus ? ` + ${i.bonus}` : ''
  return <div className="facts-block"><ItemChips i={i} />
    <div className="callouts">{w && <Callout value={(i.dice ?? w.dice) + plus} name={`${w.type} damage`} help={[w.two && `${w.two}${plus} in two hands.`, 'Your ability modifier is added on top.', i.bonus && `Also adds ${i.bonus} to hit.`].filter(Boolean).join(' ')} />}
      {a && <Callout value={a.kind === 'shield' ? `+${2 + (i.bonus ?? 0)}` : a.base + (i.bonus ?? 0)} name="Armor Class" help={[a.kind === 'shield' ? 'Added while you hold it.' : a.kind === 'light' ? 'Plus your Dexterity.' : a.kind === 'medium' ? 'Plus your Dexterity, 2 at most.' : 'Dexterity adds nothing.', a.str && `Needs Strength ${a.str}.`].filter(Boolean).join(' ')} />}</div>
    {w && <dl className="spell-facts">{w.props.length > 0 && <div><dt>Properties</dt><dd>{w.props.map(p => p.replace(/-/g, ' ')).join(', ').replace(/^./, c => c.toUpperCase())}</dd></div>}{w.range !== '5' && <div><dt>Range</dt><dd>{w.range} feet</dd></div>}{!!i.wt && <div><dt>Weight</dt><dd>{i.wt} lb</dd></div>}<div><dt>Mastery</dt><dd>{w.mastery}<small>{MASTERY_LINE[w.mastery] ?? D.masteries[w.mastery]}</small></dd></div></dl>}
    {i.text && <Rules text={i.text} />}{i.curse && <p className="reason"><b>Cursed.</b> {i.curse}</p>}{i.fx && says(i.fx).map(t => <p key={t} className="help">{t}</p>)}{i.revealed && <div className="reveal"><b>What you have learned</b><Rules text={i.revealed} /></div>}</div>
}
/** Search over a list of items, showing the best matches first. */
export function useFind(list: Item[] | null, kind = '', rarity = '') {
  const [q, setQ] = useState('')
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase(), words = t.split(/\s+/)
    return (list ?? []).filter(i => (!kind || i.kind === kind) && (!rarity || (rarity === 'mundane' ? !i.rarity || i.rarity === 'mundane' : i.rarity === rarity)) && (!t || words.every(w => `${i.name} ${(i as { as?: string }).as ?? ''}`.toLowerCase().includes(w))))
      .sort((a, b) => t ? +b.name.toLowerCase().startsWith(t) - +a.name.toLowerCase().startsWith(t) || a.name.length - b.name.length : 0)
  }, [list, q, kind, rarity])
  return { q, setQ, hits }
}
export function useLoad<T>(get: () => Promise<T>): T | null { const [v, set] = useState<T | null>(null); useEffect(() => { let on = true; get().then(x => on && set(x), () => undefined); return () => { on = false } }, []); return v }   // eslint-disable-line react-hooks/exhaustive-deps

export const CONDITIONS: Record<string, [string, string]> = {
  'faerie-fire': ['Faerie Fire', 'Outlined in light: attacks against you have Advantage, and you can’t benefit from being Invisible.'],
  'guiding-bolt': ['Guiding Bolt', 'The next attack against you has Advantage.'],
  bane: ['Bane', 'Take a d4 off your attack rolls and saving throws.'],
  concentrating: ['Concentrating', 'Holding a spell. Taking damage means a Constitution save: DC 10, or half the damage if that is higher. Being Incapacitated ends it.'],
  blinded: ['Blinded', 'You can’t see. Your attacks have Disadvantage, and attacks against you have Advantage.'],
  charmed: ['Charmed', 'You can’t attack or harm the charmer, who has Advantage on social checks with you.'],
  deafened: ['Deafened', 'You can’t hear, and fail any check that needs hearing.'],
  exhausted: ['Exhausted', 'Each level takes 2 off every d20 roll and 5 feet off your Speed. Six levels is death. A long rest removes one.'],
  frightened: ['Frightened', 'Disadvantage on checks and attacks while you can see what scares you. You can’t willingly move closer to it.'],
  grappled: ['Grappled', 'Your Speed is 0. Attacks on anyone but the grappler have Disadvantage.'],
  incapacitated: ['Incapacitated', 'No actions, Bonus Actions or Reactions, and no speech. Concentration ends.'],
  invisible: ['Invisible', 'Your attacks have Advantage, and attacks against you have Disadvantage. Advantage on Initiative.'],
  paralyzed: ['Paralyzed', 'Incapacitated with Speed 0. You fail Strength and Dexterity saves, attacks against you have Advantage, and hits from within 5 feet are critical.'],
  petrified: ['Petrified', 'Turned to stone: Incapacitated, Speed 0, Resistance to all damage, and attacks against you have Advantage.'],
  poisoned: ['Poisoned', 'Disadvantage on attacks and ability checks.'],
  prone: ['Prone', 'You can crawl, or spend half your Speed to stand. Your attacks have Disadvantage. Attacks against you have Advantage from within 5 feet, otherwise Disadvantage.'],
  restrained: ['Restrained', 'Speed 0. Attacks against you have Advantage, yours have Disadvantage, and so do your Dexterity saves.'],
  stunned: ['Stunned', 'Incapacitated. You fail Strength and Dexterity saves, and attacks against you have Advantage.'],
  unconscious: ['Unconscious', 'Incapacitated and Prone, and you drop what you hold. Attacks against you have Advantage, and hits from within 5 feet are critical.'],
}
export const condName = (c: string) => CONDITIONS[c.split(':')[0]]?.[0] ?? c
export function Conditions({ list, set }: { list: string[]; set: (l: string[]) => void }) {
  const [now, setNow] = useState(list), flip = (c: string) => { const n = now.includes(c) ? now.filter(x => x !== c) : [...now, c]; setNow(n); set(n) }
  return <ul className="opts">{Object.entries(CONDITIONS).map(([id, [n, t]]) => <li key={id} className={'opt' + (now.includes(id) ? ' on' : '')}><button className="opt-main" aria-pressed={now.includes(id)} onClick={() => flip(id)}><span className="box" /><span className="opt-text"><span className="opt-name">{n}</span><span>{t}</span></span></button></li>)}</ul>
}
export function Pips({ max, used, set, label }: { max: number; used: number; set: (n: number) => void; label: string }) {
  if (max > 10) return <span className="pipnum"><button aria-label={`Use one ${label}`} disabled={used >= max} onClick={() => set(used + 1)}>−</button><output>{max - used}<small> of {max}</small></output><button aria-label={`Get back one ${label}`} disabled={used <= 0} onClick={() => set(used - 1)}>+</button></span>
  return <span className="pips" role="group" aria-label={`${label}: ${max - used} of ${max} left`}>{Array.from({ length: max }, (_, i) => { const left = i < max - used; return <button key={i} className={left ? 'left' : ''} aria-label={left ? `Use one ${label}` : `Get back one ${label}`} onClick={() => set(left ? used + 1 : used - 1)} /> })}</span>
}
