import { useEffect, useRef, useState } from 'react'
import { blank, type Character } from '../rules/character'
import { className, resources, slots } from '../rules/engine'
import { type Sheet } from '../ui/bits'
import { FoldAll } from '../ui/folds'
import { Builder } from '../ui/Builder'
import { LevelUp } from '../ui/LevelUp'
import { Choices, Stats, Vitals } from '../ui/SheetView'
import { load, readBackup } from '../ui/store'
import { toTop } from '../ui/top'
import { YourDice } from './DicePick'
import { Edit, Section } from './parts'
import { SLOT } from './PcSheet'
import { dressed, statsOf } from './Player'
import type { Act, Held, Player } from './types'

type Props = { me: Player; c: Character | null; bag: Held[]; act: Act; show: (s: Sheet) => void; leave: () => void; campaign: string }
const DRAFT = 'player-companion.table-draft'
/** What is equipped comes from the bag every time, so it is never saved with the character. */
const bare = (c: Character): Character => { const { equipped: _, ...gear } = c.gear; return { ...c, gear } }
const plain = (t: string) => t.toLowerCase().replace(/ \(.*/, '')
/** Trackers the DM set up from a paper sheet hand over to the full sheet, spent uses and all, so nothing is counted twice. */
export function takeOver(c: Character, me: Player): object | null {
  const own = me.used?.own ?? [], set: Record<string, unknown> = {}
  const left = own.filter(o => { const lv = !o.free && o.n.match(SLOT)?.[1], s = lv && slots(c).find(x => x.lv === +lv), r = !lv && resources(c).find(x => plain(x.name) === plain(o.free ? `Free ${o.n}` : o.n)); if (s) set[`slot:${lv}`] = Math.min(s.n, o.u) || null; if (r) set['res:' + r.name] = Math.min(r.max, o.u) || null; return !s && !r })
  return left.length < own.length ? { ...set, own: left } : null
}
export function Mine({ me, c: worn, bag, act, show, leave, campaign }: Props) {
  // Edits show at once here, and save a moment after the last one.
  const [local, setLocal] = useState<Character | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), raw = local ?? me.sheet ?? null, c = raw && (local ? dressed(raw, bag) : worn)
  const wait = useRef<Character | null>(null)
  const save = (n: Character) => { const x = bare(n); setLocal(x); wait.current = x; clearTimeout(timer.current); timer.current = setTimeout(() => { wait.current = null; void act('sheet', { sheet: x }).then(() => { if (!wait.current) setLocal(null) }) }, 700) }
  useEffect(() => () => { if (wait.current) { clearTimeout(timer.current); void act('sheet', { sheet: wait.current }) } }, [act])
  const [tab, setTab] = useState('stats'), [up, setUp] = useState<{ draft: Character; step: string; seen: string[] } | null>(null)
  const [build, setBuild] = useState<{ draft: Character; step: string } | null>(() => { try { return me.sheet ? null : JSON.parse(localStorage.getItem(DRAFT) ?? 'null') } catch { return null } }), [paste, setPaste] = useState(''), [bad, setBad] = useState(false)
  const keep = (b: typeof build) => { setBuild(b); try { b ? localStorage.setItem(DRAFT, JSON.stringify(b)) : localStorage.removeItem(DRAFT) } catch { /* only the draft is lost */ } }
  const sit = async (x: Character) => { const b = bare(x); if (await act('sheet', { sheet: b })) { await act('stats', statsOf(dressed(b, bag))); const set = takeOver(dressed(b, bag), me); if (set) await act('used', { set }); keep(null); toTop() } }
  if (build) return <div className="wizard"><Builder draft={build.draft} step={build.step} set={(draft, step) => keep({ draft, step: step ?? build.step })} quit={() => keep(null)} done={() => void sit(build.draft)} /></div>
  if (up && raw) return <div className="wizard"><LevelUp was={raw} draft={up.draft} step={up.step} seen={up.seen} set={(draft, step, seen) => setUp({ draft, step: step ?? up.step, seen: seen ?? up.seen })} quit={() => setUp(null)} done={() => { void act('sheet', { sheet: bare(up.draft) }); setUp(null); toTop() }} /></div>
  const here = load().chars.filter(x => x.name && x.classId)
  if (!raw || !c) return <>
    <section className="hero"><div className="who"><h1>{me.name}</h1><p>{me.line || campaign}</p></div></section>
    <Section title="Add your character"><p>With your character here, every attack, spell and power is one tap away with the bonuses already added. It takes about five minutes from a paper sheet.</p>
      <div className="stack"><button className="main" onClick={() => keep({ draft: { ...blank(), name: me.name }, step: 'class' })}>Build it, step by step</button>{here.map(x => <button key={x.id} className="quiet" onClick={() => void sit(x)}>Use {x.name}, level {x.level} {className(x).toLowerCase()}, from this device</button>)}</div>
      <details><summary>I have a backup from another device</summary><label className="field">Paste it here<textarea rows={4} value={paste} onChange={e => { setPaste(e.target.value); setBad(false) }} /></label>{bad && <p className="reason">That is not a backup from this app. Copy the whole text, from the first bracket to the last.</p>}<button className="quiet wide" disabled={!paste.trim()} onClick={() => { try { void sit(readBackup(paste.trim())[0]) } catch { setBad(true) } }}>Use this backup</button></details></Section>
    <Section title="Or keep your paper sheet"><p className="help">Fill these in and your DM’s screen, your hit points, your bag and the shops all work.</p><Quick me={me} save={a => void act('stats', a)} /></Section>
    <YourDice me={me} act={act} show={show} />
    <Leave campaign={campaign} leave={leave} /></>
  const props = { c, tab, setTab, set: save, show, home: () => undefined, levelUp: () => undefined, live: true }
  return <>
    <div className="hero"><header className="bar"><span>{campaign}</span>{raw.level < 20 && <button className="main small" onClick={() => { setUp({ step: 'gains', seen: [], draft: { ...raw, level: raw.level + 1, before: JSON.stringify({ ...raw, before: undefined }) } }); toTop() }}>Level up</button>}</header>
      <div className="who"><h1>{raw.name}</h1><p>{statsOf(c).line}</p></div><Vitals {...props} remove={() => undefined} backup={() => undefined} /></div>
    <div className="seg two">{[['stats', 'Abilities and skills'], ['choices', 'Choices']].map(([id, n]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{n}</button>)}</div>
    {tab === 'stats' && <FoldAll />}{tab === 'stats' ? <div className="cols"><Stats {...props} remove={() => undefined} backup={() => undefined} /></div> : <Choices {...props} c={raw} back={raw.before ? () => save(JSON.parse(raw.before!)) : undefined}
      remove={() => { clearTimeout(timer.current); wait.current = null; setLocal(null); void act('sheet', { sheet: null }, { text: `${raw.name}’s sheet is off the table.`, act: 'sheet', a: { sheet: bare(raw) } }) }}
      backup={() => show({ title: 'Backup', body: <><p>Copy this text and keep it somewhere safe.</p><textarea readOnly rows={6} value={JSON.stringify([bare(raw)])} onFocus={e => e.target.select()} /></> })} />}
    <YourDice me={me} act={act} show={show} />
    <Leave campaign={campaign} leave={leave} /></>
}
export function Quick({ me, save }: { me: Player; save: (a: object) => void }) {
  return <div className="quick"><label className="wide">Name<Edit label="Name" value={me.name} save={name => name && save({ name })} /></label><label className="wide">Level and class<Edit label="Level and class" value={me.line} placeholder="Level 5 halfling bard" save={line => save({ line })} /></label>
    {([['max_hp', 'Maximum HP'], ['ac', 'Armor Class'], ['init_bonus', 'Initiative bonus'], ['pp', 'Passive Perception'], ['speed', 'Speed']] as const).map(([k, n]) => <label key={k}>{n}<Edit type="number" label={n} value={me[k] ?? 0} save={v => v !== '' && save({ [k]: Math.round(+v) })} /></label>)}</div>
}
const Leave = ({ campaign, leave }: { campaign: string; leave: () => void }) => <Section title="This device" keep="device" tucked brief="Sign out"><p className="help">Signed in to {campaign}. Your code gets you back in here or on another phone or iPad.</p><button className="quiet wide" onClick={leave}>Sign out on this device</button></Section>
