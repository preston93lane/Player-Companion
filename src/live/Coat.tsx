import { Rules } from '../ui/bits'
import { coatKey, coatOf, coatOn, doseKey, dosesLeft, lastsFor, takesCoat } from './magic'
import { isWeapon } from './items'
import { spent } from './turn'
import type { Act, Held, Player, State } from './types'

const myTurn = ({ me, s }: { me: Player; s: State }) => s.fighting && !!s.turn && s.foes.find(f => f.id === s.turn)?.player_id === me.id
/** Puts a poison or oil on one weapon. Its dose is gone once it is on, and the weapon carries it until it hits. */
export function CoatPick({ h, bag, now, act, close }: { h: Held; bag: Held[]; now: () => { me: Player; s: State }; act: Act; close: () => void }) {
  const { me, s } = now(), k = coatOf(h.data)!, used = me.used ?? {}, turn = used.turn ?? {}, left = dosesLeft(h, used), mine = myTurn(now())
  const arms = bag.filter(w => isWeapon(w.data)).sort((a, b) => +b.worn - +a.worn), fit = arms.filter(w => takesCoat(k, w.data)), no = arms.filter(w => !takesCoat(k, w.data))
  const put = async (w: Held) => {
    close(); const done = Number((now().me.used ?? {})[doseKey(h)] ?? 0) + 1, empty = done >= (k.doses ?? 1)
    // The item goes first, so a coating never lands on a weapon without its dose being paid for.
    if (empty && !await act('drop', { inv: h.id, qty: 1, why: 'used' })) return
    const { doses: _, ...on } = k
    // Read again here, so a sheet left open while the turn moves on cannot save an old turn.
    const at = now()
    if (await act('used', { set: { [coatKey(w)]: JSON.stringify({ ...on, name: h.data.name }), ...(k.doses ? { [doseKey(h)]: empty ? null : done } : {}), ...(myTurn(at) ? { turn: spent(at.me.used?.turn ?? {}, 'bonus') } : {}) } })) void act('roll', { text: `coats ${w.data.name} with ${h.data.name}.` })
  }
  return <><p className="next">+{k.dice} {k.type} damage on {lastsFor(k)}.{k.save && ` A creature that passes a DC ${k.save.dc} ${k.save.ab.toUpperCase()} save takes none of it.`}</p>
    {mine && <p className={turn.bonus ? 'reason' : 'help'}>{turn.bonus ? 'This takes a bonus action, and you have used yours this turn.' : 'This takes your bonus action.'}</p>}
    <h3>Which weapon? <small>{left} {left === 1 ? 'use' : 'uses'} left</small></h3>
    {fit.length ? <div className="stack">{fit.map(w => { const has = coatOn(w, used); return <button key={w.id} className={w.worn ? 'main' : 'quiet'} onClick={() => void put(w)}>{w.data.name}{(!w.worn || has) && ' '}<small>{[!w.worn && 'In your bag', has && `Replaces ${has.name}`].filter(Boolean).join('. ')}</small></button> })}</div> : <p className="reason">You have no weapon this works on.</p>}
    {no.length > 0 && <p className="help">It needs a blade or a point, so not {no.map(w => w.data.name).join(' or ')}.</p>}
    {h.data.text && <Rules text={h.data.text} />}</>
}
