import { swapped } from './magic'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pop } from '../ui/bits'
import { FoldScope } from '../ui/folds'
import type { Character } from '../rules/character'
import { armorClass, className, hitPoints, initiative, skill, speciesName, speed, subName } from '../rules/engine'
import { useTable } from './api'
import { setArea } from './aim'
import { readDiceSet, setDice } from './dice'
import { equipped } from './items'
import { Play } from './Play'
import { ConSave, conSaves, SaveAsk, savesDue, shieldAC } from './powers'
import { Actions } from './Actions'
import { Bag } from './Bag'
import { Mine } from './Mine'
import { Toast, useSheet } from './parts'
import { useViews, type View } from './views'
import { ViewPick } from './ViewPick'
import { toTop } from '../ui/top'
import type { Held, Player } from './types'

/** The character as they are right now: what they chose, wearing what is equipped in their bag. */
export const dressed = (c: Character, bag: Held[]): Character => ({ ...c, gear: { ...c.gear, equipped: equipped(bag) } })
export const statsOf = (c: Character, plusAC = 0) => ({ name: c.name, line: `Level ${c.level} ${speciesName(c)} ${className(c).toLowerCase()}${subName(c) ? `, ${subName(c)}` : ''}`.slice(0, 90), ac: armorClass(c).value + plusAC, max_hp: hitPoints(c).value, init_bonus: initiative(c).value, pp: 10 + skill(c, 'perception').value, speed: speed(c).value })

export function PlayerApp({ table, leave }: { table: ReturnType<typeof useTable>; leave: () => void }) {
  const { state, act, note, say, away } = table, s = state!, me = s.players.find(p => p.id === s.me)!, bag = useMemo(() => s.inv.filter(i => i.player === me.id), [s.inv, me.id])
  const [tab, setTab] = useState<View>('play'), views = useViews(tab), [picking, setPicking] = useState(false), sheet = useSheet(), [bagTab, setBagTab] = useState('mine')
  const c = useMemo(() => me.sheet ? dressed(me.sheet, swapped(bag, me.used)) : null, [me.sheet, bag, me.used])
  // The DM's screen shows numbers the sheet works out, so send them whenever they move.
  const plus = shieldAC(me.used, s.fighting), now = c && JSON.stringify(statsOf(c, plus)), sent = useRef('')
  useEffect(() => { if (!now || sent.current === now) return; const t = JSON.parse(now); if ((Object.keys(t) as (keyof Player)[]).some(k => me[k] !== t[k])) { sent.current = now; void act('stats', t) } }, [now, me, act])
  // A hit while concentrating leaves a save to roll, and it comes up by itself.
  const due = conSaves(me), [later, setLater] = useState('')
  useEffect(() => { if (!me.used?.conc) setLater(''); else if (!me.conditions.includes('concentrating')) void act('used', { set: { conc: null } }) }, [me.used?.conc, me.conditions, act])
  // Being next comes with a nudge, so turns don't start cold.
  const order = s.foes.filter(f => f.id === s.turn || f.player_id === me.id || !(f.kind === 'monster' && f.state === 'down')), at = order.findIndex(f => f.id === s.turn)
  const soon = s.fighting && at >= 0 && order.length > 1 && order[(at + 1) % order.length].player_id === me.id
  useEffect(() => { if (!soon) return; say({ text: 'You’re up next. Get ready.' }); try { navigator.vibrate?.([60, 60, 60]) } catch { /* not on this phone */ } }, [soon, say])
  const asked = savesDue(me), [skipped, setSkipped] = useState(''), key = JSON.stringify(asked)
  const conc = asked.length && skipped !== key ? { title: 'Roll a saving throw', body: <SaveAsk bag={bag} key={key} me={me} c={c} players={s.players} due={asked} act={act} /> }
    : due.length > 0 && later !== due.join() ? { title: 'Keep concentrating?', body: <ConSave bag={bag} key={due.join()} me={me} c={c} players={s.players} dc={due[0]} more={due.slice(1)} act={act} /> } : null
  useEffect(() => { setDice(readDiceSet(me.used?.dice)); return () => setDice(null) }, [me.used?.dice])
  useEffect(() => { setArea(s.area ?? null); return () => setArea(null) }, [s.area])
  // Tell the player about things that happened to them: damage, loot, their turn, a shop opening.
  const heard = useRef(s.log[0]?.id ?? 0)
  useEffect(() => {
    const fresh = s.log.filter(l => l.id > heard.current && !['self', 'roll'].includes(l.kind)); heard.current = Math.max(heard.current, s.log[0]?.id ?? 0)
    if (fresh.length) { say({ text: fresh.slice(0, 2).reverse().map(l => l.text.replace(new RegExp(`^${me.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( took| regained| received| spent| has| is|,)`), (_, v) => v === ',' ? 'Now,' : 'You' + (v === ' is' ? ' are' : v === ' has' ? ' have' : v))).join(' ').replace(/^Now, it is your turn/, 'It is your turn') }); try { navigator.vibrate?.(fresh.some(l => l.kind === 'turn' || l.kind === 'hp') ? [80, 60, 80] : 40) } catch { /* not on this phone */ } }
  }, [s.log, me.name, say])
  const { on } = views, many = on.length > 1, first = on.includes('play') ? 'play' : on[0], go = (t: View) => { if (!on.includes(t)) setTab(t); toTop(t) }, mine = s.turn && s.foes.find(f => f.id === s.turn)?.player_id === me.id, open = s.shops.length
  const playing = { s, me, c, bag, act, show: sheet.show, close: sheet.close, toBag: () => go('bag'), toSheet: () => go('sheet') }
  const view = (t: View) => t === 'play' ? <Play {...playing} /> : t === 'acts' ? <Actions {...playing} />
    : t === 'bag' ? <Bag s={s} me={me} c={c} bag={bag} act={act} show={sheet.show} close={sheet.close} tab={bagTab} setTab={setBagTab} />
    : <Mine me={me} c={c} bag={bag} act={act} show={sheet.show} leave={leave} campaign={s.campaign} />
  return <div className={'sheet table-app' + (many ? ' views' : '')} style={many ? { gridTemplateColumns: `repeat(${on.length}, minmax(0, 1fr))` } : undefined}>
    {away && <p className="notkept" role="status">Reconnecting to the table…</p>}
    {on.map((t, i) => <FoldScope key={t}><main data-view={t} style={many ? { gridColumn: i + 1 } : undefined}>{t === first && <>{asked.length > 0 && skipped === key && <button className="main wide" onClick={() => setSkipped('')}>Roll your saving throw (DC {asked[0].dc})</button>}{due.length > 0 && later === due.join() && <button className="main wide" onClick={() => setLater('')}>Roll to keep concentrating (DC {due[0]})</button>}</>}{view(t)}</main></FoldScope>)}
    <nav className="tabs" aria-label="Main">
      <button aria-current={on.includes('play') ? 'page' : undefined} onClick={() => go('play')}>{mine ? 'Your turn' : 'Play'}</button>
      {many && views.layout.order.slice(0, Math.min(views.layout.n, views.fits)).includes('acts') && <button aria-current={on.includes('acts') ? 'page' : undefined} onClick={() => go('acts')}>Actions</button>}
      <button aria-current={on.includes('bag') && bagTab !== 'shops' ? 'page' : undefined} onClick={() => { setBagTab('mine'); go('bag') }}>Bag</button>
      {open > 0 && <button aria-current={on.includes('bag') && bagTab === 'shops' ? 'page' : undefined} onClick={() => { setBagTab('shops'); go('bag') }}>{open > 1 ? 'Shops' : 'Shop'}</button>}
      <button aria-current={on.includes('sheet') ? 'page' : undefined} onClick={() => go('sheet')}>Character</button>
      {views.fits > 1 && <button className="beside" aria-haspopup="dialog" onClick={() => setPicking(true)}><i aria-hidden />Side by side</button>}</nav>
    <Pop sheet={picking && views.fits > 1 ? { title: 'Side by side', body: <ViewPick layout={views.layout} fits={views.fits} choose={l => { views.choose(l); setTab(l.n > 1 ? l.order[0] : 'play') }} /> } : null} close={() => setPicking(false)} />
    {sheet.pop}<Pop sheet={conc} close={() => asked.length && skipped !== key ? setSkipped(key) : setLater(due.join())} /><Toast note={note} close={() => say(null)} />
  </div>
}
