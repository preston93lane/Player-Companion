import { AttunePick } from './Magic'
import { useState } from 'react'
import { toss } from './dice'
import type { Character } from '../rules/character'
import { D } from '../rules/data'
import { abilities, mod, sign } from '../rules/engine'
import type { Held, Player } from './types'

/** How many Hit Dice this character has, how big they are and how many are still to spend. */
export function hitDice(c: Character, used: Player['used']) {
  const max = c.level, spent = Math.min(max, Number(used?.hd) || 0)
  return { die: D.classes[c.classId].die, max, spent, left: max - spent, con: mod(abilities(c).con.value) }
}
/** Each die heals what it shows plus Constitution, and never less than 1. */
export const healed = (rolls: number[], con: number) => rolls.reduce((s, r) => s + Math.max(1, r + con), 0)

/** A short rest: roll Hit Dice here one at a time, or type what your own dice came to. */
export function ShortRest({ me, c, bag, go }: { me: Player; c: Character; bag: Held[]; go: (dice: number, heal: number, attune: string) => void }) {
  const [attune, setAttune] = useState('')
  const h = hitDice(c, me.used), [rolls, setRolls] = useState<number[]>([]), [own, setOwn] = useState(false), [n, setN] = useState(1), [total, setTotal] = useState('')
  const count = own ? (total ? n : 0) : rolls.length, sum = +total, ok = !own || !total || sum >= n && sum <= n * h.die
  const heal = !count || !ok ? 0 : own ? Math.max(count, sum + count * h.con) : healed(rolls, h.con), back = Math.min(heal, me.max_hp - me.hp)
  return <div className="hitdice">
    <p>One hour. Short-rest powers come back. You can also spend Hit Dice to heal. You are at <b>{me.hp} of {me.max_hp}</b> hit points.</p>
    <h3>Hit Dice <small>{h.left - count} of {h.max} d{h.die} left</small></h3>
    <div className="hd" aria-hidden>{Array.from({ length: h.max }, (_, i) => <i key={i} className={i < h.left - count ? 'left' : ''} />)}</div>
    {!h.left ? <p className="reason">No Hit Dice left. They all come back after a long rest.</p> : <>
      <p className="help">Each d{h.die} heals what it rolls {sign(h.con)} for Constitution.</p>
      <div className="seg two"><button aria-pressed={!own} onClick={() => { setOwn(false); setTotal('') }}>Roll in the app</button><button aria-pressed={own} onClick={() => { setOwn(true); setRolls([]); setN(1) }}>I’ll roll my own</button></div>
      {own ? <><div className="count"><span>How many d{h.die}?</span><button aria-label="One die fewer" disabled={n <= 1} onClick={() => setN(n - 1)}>−</button><output>{n}</output><button aria-label="One die more" disabled={n >= h.left} onClick={() => setN(n + 1)}>+</button></div>
        <label className="field">What did {n === 1 ? 'it' : 'they'} add up to, before Constitution?<input inputMode="numeric" value={total} placeholder={`${n} to ${n * h.die}`} onChange={e => setTotal(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
        {!ok && <p className="reason">{n}d{h.die} comes to between {n} and {n * h.die}.</p>}</>
        : <><button className="quiet wide" disabled={rolls.length >= h.left || me.hp + heal >= me.max_hp} onClick={() => { const v = 1 + Math.floor(Math.random() * h.die); toss([{ of: h.die, v }], () => setRolls([...rolls, v])) }}>{rolls.length ? 'Roll another' : 'Roll a'} d{h.die}</button>
          {rolls.length > 0 && <div className="dice">{rolls.map((r, i) => <span key={i} className="die">{r}<small>d{h.die}</small></span>)}</div>}</>}
    </>}
    {heal > 0 && <p className="result" role="status"><b>+{back}</b><span>hit points, to {me.hp + back}{heal > back ? '. That fills you up.' : ''}</span></p>}
    <AttunePick bag={bag} pick={attune} set={setAttune} />
    <button className="main wide" disabled={!ok} onClick={() => go(heal ? count : 0, heal, attune)}>{heal ? `Rest and heal ${back}` : 'Rest without healing'}</button>
  </div>
}
