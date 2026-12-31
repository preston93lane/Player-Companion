import { useEffect, useMemo, useRef, useState } from 'react'
import type { useTable } from './api'
import { srdItems, unmask } from './items'
import { FoldScope, Section } from '../ui/folds'
import { Conditions, Guard, Toast, useLoad, useSheet } from './parts'
import { backupSheet } from './DmBackups'
import { DmBags } from './DmBags'
import { DmFight } from './DmFight'
import { DmItems } from './DmItems'
import { DmParty, sound } from './DmParty'
import { DmShops } from './DmShops'
import { DmPacks } from './DmPacks'
import { DmBestiary, DmSpells } from './DmBrowse'
import { DmHomebrew } from './DmHomebrew'
import { DmLoot } from './DmLoot'
import { ExportFight, FixHit, Recap } from './DmAfter'
import { statsOf } from './Player'
import { dmDice, setDice } from './dice'
import { shieldAC } from './powers'
import { useDrafts, type Drafts } from './scribe'
import { present, type Act, type Item, type LogLine, type State } from './types'
import type { Sheet } from '../ui/bits'

export type DmProps = { s: State; now: () => State; act: Act; show: (s: Sheet) => void; close: () => void; say: (text: string) => void; srd: Item[] | null; drafts: Drafts; go: (t: Tab) => void }
const TABS = [['fight', 'Fight'], ['party', 'Party'], ['bags', 'Bags'], ['bestiary', 'Bestiary'], ['spells', 'Spells'], ['homebrew', 'Homebrew'], ['loot', 'Loot'], ['items', 'Items'], ['shops', 'Shops'], ['packs', 'Packs']] as const
type Tab = typeof TABS[number][0]
export function DmApp({ table, leave }: { table: ReturnType<typeof useTable>; leave: () => void }) {
  const { code, state, now, act, vault, fight, note, say, away } = table, s = state!, sheet = useSheet(), srd = useLoad(srdItems)
  const [tab, setTab] = useState<Tab>(() => { const h = location.hash.slice(1); return TABS.some(t => t[0] === h) ? h as Tab : s.players.length ? 'fight' : 'party' })
  const drafts = useDrafts(() => go('items'))
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', '#' + t); scrollTo(0, 0) }
  useEffect(() => { if (s.newCode) sheet.show({ title: 'Your new DM code', body: <><p>The old code has stopped working everywhere, and this device is already using the new one. Copy it for your other devices. You can find it again under Campaign.</p><DmCode code={s.newCode} /></> }) }, [s.newCode])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.mapKey) sheet.show({ title: 'Your map key', body: <MapKey code={s.mapKey} /> }) }, [s.mapKey])   // eslint-disable-line react-hooks/exhaustive-deps
  const p: DmProps = { s, now, act, show: sheet.show, close: sheet.close, say: text => say({ text }), srd, drafts, go }
  useEffect(() => { setDice(dmDice()); return () => setDice(null) }, [])
  // Things players do that the DM would otherwise miss while looking at another screen.
  const heard = useRef(s.log[0]?.id ?? 0)
  useEffect(() => { const fresh = s.log.filter(l => l.id > heard.current && (l.kind === 'roll' || l.kind === 'self' || l.kind === 'shop') && l.player); heard.current = Math.max(heard.current, s.log[0]?.id ?? 0); if (fresh.length) setNew(new Set(fresh.map(l => l.id))) }, [s.log])
  const [fresh, setNew] = useState(new Set<number>())
  // A player's own app keeps their numbers right. When theirs is closed, this one does it, but only when something moves, so a number the DM typed in stays.
  const known = useRef(new Map<string, ReturnType<typeof statsOf>>())
  useEffect(() => { for (const x of s.players) {
    const c = sound(x, s.inv.filter(i => i.player === x.id)); if (!c) { known.current.delete(x.id); continue }
    const now = statsOf(c, shieldAC(x.used, s.fighting)), was = known.current.get(x.id), moved = (['line', 'ac', 'max_hp', 'init_bonus', 'pp', 'speed'] as const).filter(k => was && was[k] !== now[k] && x[k] !== now[k])
    known.current.set(x.id, now); if (moved.length) void act('stats', { player: x.id, ...Object.fromEntries(moved.map(k => [k, now[k]])) })
  } }, [s.players, s.inv, s.fighting, act])
  const here = useMemo(() => s.players.filter(x => x.seen_at && +new Date(s.now) - +new Date(x.seen_at) < 90000).length, [s])
  const recap = (l: LogLine) => sheet.show({ title: 'Fight recap', body: <Recap s={s} recap={l.data!.recap!} log={l.id} get={fight} /> })
  const cleared = s.cleared ?? 0, lines = s.log.filter(l => l.id > cleared)
  // A fight that ends while you watch puts its recap in front of you.
  const last = s.log.find(l => l.data?.recap), seenRecap = useRef<number | null>(null)
  useEffect(() => { const id = last?.id ?? 0; if (seenRecap.current !== null && id > seenRecap.current) recap(last!); seenRecap.current = Math.max(seenRecap.current ?? 0, id) }, [last?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="dm">
    <header className="dm-top"><h1>{s.campaign}</h1><nav aria-label="Main">{TABS.map(([id, n]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>{n}{id === 'items' && drafts.list.length > 0 && <i> {drafts.list.length} new</i>}{id === 'fight' && s.fighting && <i> round {s.round}</i>}</button>)}</nav>
      <p>{away ? 'Reconnecting…' : s.players.length ? `${here} of ${present(s.players).length} players here` : ''} <button className="link" onClick={() => sheet.show({ title: s.campaign, body: <><p>Your DM code opens this side on any computer. Keep it to yourself.</p><label className="field">Campaign name<input defaultValue={s.campaign} onBlur={e => e.target.value.trim() && e.target.value !== s.campaign && void act('rename', { name: e.target.value.trim() })} /></label><button className="quiet wide" onClick={() => sheet.show(backupSheet({ s, vault, say, show: sheet.show, close: sheet.close }))}>Backups</button><button className="quiet wide" onClick={() => sheet.show({ title: 'Replace your DM code?', body: <><p>Do this if anyone may have seen it. The old code stops working at once, on every computer. Player codes stay the same.</p><button className="main wide" onClick={() => void act('newdmcode')}>Make a new DM code</button></> })}>Replace my DM code</button><DmCode code={code} /><button className="quiet wide" onClick={() => sheet.show({ title: 'The 3D map', body: <MapLink s={s} act={act} close={sheet.close} /> })}>Connect the 3D map</button><button className="quiet wide" onClick={leave}>Sign out on this computer</button></> })}>Campaign</button></p></header>
    <div className={'dm-body' + (tab === 'fight' ? '' : ' full') + (tab === 'bags' ? ' edge' : '')}><main><FoldScope><Guard key={tab} name="This screen">{tab === 'fight' ? <DmFight {...p} /> : tab === 'party' ? <DmParty {...p} /> : tab === 'bags' ? <DmBags {...p} /> : tab === 'items' ? <DmItems {...p} /> : tab === 'shops' ? <DmShops {...p} /> : tab === 'packs' ? <DmPacks {...p} /> : tab === 'bestiary' ? <DmBestiary {...p} /> : tab === 'spells' ? <DmSpells {...p} /> : tab === 'homebrew' ? <DmHomebrew {...p} /> : <DmLoot {...p} />}</Guard></FoldScope></main>
      {tab === 'fight' && <Section className="dm-log" title="What just happened" keep="dm:log" brief={lines[0] && unmask(lines[0].text, s.library)}><Say act={act} s={s} />{(s.fighting || !!last || lines.length > 0) && <div className="log-tools">{(s.fighting || !!last) && <ExportFight s={s} get={fight} className="quiet" />}{lines.length > 0 && <button className="quiet" onClick={() => void act('clearlog', {}, { text: 'Cleared.', act: 'clearlog', a: { to: cleared } })}>Clear</button>}</div>}<ol>{lines.slice(0, 60).map(l => <li key={l.id} className={`k-${l.kind}${fresh.has(l.id) ? ' fresh' : ''}`}><span>{unmask(l.text, s.library)}{(l.data?.hit || l.data?.miss) && <button className="link fix" onClick={() => sheet.show({ title: 'Change what happened', body: <FixHit s={s} line={l} act={act} close={sheet.close} /> })}>Change</button>}{l.data?.recap && <button className="link fix" onClick={() => recap(l)}>See the recap</button>}</span><time dateTime={l.at}>{new Date(l.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></li>)}</ol>{!lines.length && <p className="help">Damage, purchases, rolls and handouts show up here as they happen.</p>}</Section>}</div>
    {sheet.pop}<Toast note={note} close={() => say(null)} />
  </div>
}
/** The code this device signed in with. The table only keeps a scrambled copy, so it can't be looked up anywhere else. */
function DmCode({ code }: { code: string }) {
  const [ok, setOk] = useState<boolean | null>(null)
  return <><button className="quiet wide dm-code" onClick={() => { try { navigator.clipboard.writeText(code).then(() => setOk(true), () => setOk(false)) } catch { setOk(false) } }}><b>{code}</b><span>{ok ? 'Copied' : 'Tap to copy your DM code'}</span></button>
    <span role="status">{ok === false ? 'This browser would not copy it. Select it here instead.' : ''}</span>{ok === false && <input readOnly aria-label="Your DM code" value={code} onFocus={e => e.target.select()} />}</>
}
/** The map has a key of its own, so the DM code never leaves this screen. */
function MapLink({ s, act, close }: { s: State; act: Act; close: () => void }) {
  const seen = s.map?.seen && +new Date(s.now) - +new Date(s.map.seen) < 120000
  return <><p>The map can follow this fight: the turn order, hit points and conditions. When you lay an area attack on it, whoever is inside is picked on the caster’s phone.</p><p role="status"><b>{!s.map?.on ? 'Not connected.' : seen ? 'Connected.' : s.map.seen ? 'Connected before, but not open now.' : 'Waiting for the map to use its key.'}</b></p>
    <button className="main wide" onClick={() => void act('mapkey')}>{s.map?.on ? 'Make a new key' : 'Make a map key'}</button>{s.map?.on && <><p className="help">A new key stops the old one.</p><button className="quiet danger wide" onClick={() => { close(); void act('mapkey', { off: true }) }}>Disconnect the map</button></>}</>
}
function MapKey({ code }: { code: string }) {
  const [ok, setOk] = useState('')
  return <><p className="code small-code">{code}</p><p>Type it into the 3D map on your computer. It is only shown this once. It can follow the fight, change turns and add monsters, and nothing else.</p><button className="main wide" onClick={() => navigator.clipboard.writeText(code).then(() => setOk('Copied.'), () => setOk('Select the key above and copy it.'))}>Copy the key</button><p role="status">{ok}</p></>
}
function Say({ act, s }: { act: Act; s: State }) {
  const [t, setT] = useState(''), [to, setTo] = useState('')
  return <form className="oneline" onSubmit={async e => { e.preventDefault(); if (t.trim() && await act('say', { text: t.trim(), player: to || undefined })) setT('') }}><input aria-label="Message to players" placeholder="Send a message" value={t} onChange={e => setT(e.target.value)} /><select aria-label="Who gets it" value={to} onChange={e => setTo(e.target.value)}><option value="">Everyone</option>{s.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="quiet" disabled={!t.trim()}>Send</button></form>
}
export const conditionSheet = (title: string, list: string[], set: (l: string[]) => void): Sheet => ({ title, body: <Conditions list={list} set={set} /> })
