import { useEffect, useState } from 'react'
import { Refused, type useTable } from './api'
import { coins } from './items'
import type { Backup, State } from './types'
import type { Sheet } from '../ui/bits'

type P = { s: State; vault: ReturnType<typeof useTable>['vault']; say: ReturnType<typeof useTable>['say']; show: (s: Sheet) => void; close: () => void }
const WHY: Record<Backup['why'], string> = { daily: 'Nightly', fight: 'Before a fight', asked: 'Made by you', restore: 'Before a restore' }
const when = (at: string) => new Date(at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const why = (e: unknown) => e instanceof Refused ? e.message : 'That did not go through. Check your connection, then try again.'
const TITLE = 'Campaign backups'
export const backupSheet = (p: P): Sheet => ({ title: TITLE, body: <Backups {...p} /> })

function Backups(p: P) {
  const { s, vault, show } = p, [list, setList] = useState<Backup[] | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; vault({ do: 'list' }).then(r => on && setList(r.backups ?? []), e => on && setNote(why(e))); return () => { on = false } }, [vault])
  const run = async (go: () => Promise<string>) => { setBusy(true); setNote(''); try { setNote(await go()) } catch (e) { setNote(why(e)) } setBusy(false) }
  const file = (f: File) => run(async () => {
    let data: unknown; try { data = JSON.parse(await f.text()) } catch { return 'That file is not a backup from this app.' }
    const x = data as { app?: string; at?: string; player?: { name: string }[] }
    if (x?.app !== 'player-companion' || !Array.isArray(x.player)) return 'That file is not a backup from this app.'
    show({ title: 'Restore from this file?', body: <Sure {...p} what={{ data }} names={x.player.map(y => String(y.name))} at={String(x.at ?? '')} /> }); return ''
  })
  return <><p>Your campaign is backed up every night that something changed, and right before each fight. The last 14 are kept. Only you can see them.</p>
    <button className="main wide" disabled={busy} onClick={() => void run(async () => { setList((await vault({ do: 'save' })).backups ?? []); return 'Backed up.' })}>Back up now</button>
    <p role="status">{note}</p>
    {list?.length === 0 && <p className="help">No backups yet.</p>}
    {!!list?.length && <><h3>Pick one to restore</h3><ul className="rows">{list.map(b => <li key={b.id}><button onClick={() => show({ title: when(b.at), body: <One {...p} b={b} /> })}><span><b>{when(b.at)}</b><br /><span className="help">{WHY[b.why]}{b.fighting ? ', during a fight' : ''}</span></span></button></li>)}</ul></>}
    <h3>A copy on your computer</h3><p className="help">Backups sit in the same database as the campaign. A file of your own is safe even if that is ever lost. It holds your secrets and everyone’s codes, so keep it to yourself.</p>
    <button className="quiet wide" disabled={busy} onClick={() => void run(async () => { download((await vault({ do: 'get' })).data, s.campaign, s.now); return 'Downloaded. Look in your downloads folder.' })}>Download a copy</button>
    <label className="quiet wide file center">Restore from a file<input type="file" accept=".json,application/json" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void file(f) }} /></label></>
}
function One({ b, ...p }: P & { b: Backup }) {
  const { s, show } = p, back = <button className="link" onClick={() => show(backupSheet(p))}>Back to all backups</button>
  return <>{back}<p>{WHY[b.why]}. It holds {many(b.items, 'library entry').replace('entrys', 'entries')}, {many(b.shops, 'shop')}{b.foes ? ` and ${many(b.foes, 'creature')} on the fight board` : ''}{b.fighting ? ', with the fight under way' : ''}.</p>
    <button className="main wide" onClick={() => show({ title: 'Restore everything?', body: <Sure {...p} what={{ id: b.id }} names={b.players.map(x => x.name)} ids={b.players.map(x => x.id)} at={b.at} /> })}>Restore everything</button>
    {b.players.length > 0 && <><h3>Or only one player</h3><ul className="rows">{b.players.map(x => <li key={x.id}><button onClick={() => show({ title: `Restore ${x.name}?`, body: <Sure {...p} what={{ id: b.id, player: x.id }} names={[x.name]} at={b.at} /> })}><span><b>{x.name}</b>{!s.players.some(y => y.id === x.id) && ' (no longer in the campaign)'}<br /><span className="help">{x.hp} of {x.max_hp} HP, {coins(x.cp)}, {many(x.things, 'thing')} in the bag</span></span></button></li>)}</ul></>}</>
}
/** The last question before a restore. It says what would be lost, and what is about to be replaced is backed up first. */
function Sure({ s, vault, say, show, close, what, names, ids, at }: P & { what: { id?: string; player?: string; data?: unknown }; names: string[]; ids?: string[]; at: string }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(''), one = !!what.player, gone = ids ? s.players.filter(x => !ids.includes(x.id)).map(x => x.name) : s.players.filter(x => !names.includes(x.name)).map(x => x.name)
  const go = async () => {
    setBusy(true); setBad('')
    try {
      const { safe } = await vault({ do: 'restore', ...what }); close()
      say({ text: `${one ? names[0] : 'The campaign'} is back to ${when(at)}.`, undo: () => { say(null); void vault({ do: 'restore', id: safe }).then(() => say({ text: 'Undone. Everything is as it was before the restore.' }), e => say({ bad: true, text: why(e) })) } })
    } catch (e) { setBad(why(e)); setBusy(false) }
  }
  return <>{one ? <><p>{names[0]}’s character sheet, hit points, money and bag go back to {when(at)}. Everyone else stays as they are.</p><p>If {names[0]} has given something away since then, it will exist twice.</p></>
    : <p>Players, bags, money, shops, items, monsters and the fight all go back to {at && !Number.isNaN(+new Date(at)) ? when(at) : 'what is in this file'}. Anything that happened since is replaced.</p>}
    {!one && gone.length > 0 && <p className="reason">{gone.join(' and ')} {gone.length > 1 ? 'are' : 'is'} not in this backup and will be removed.</p>}
    <p>What you have now is backed up first, so you can undo this.</p>{bad && <p className="reason" role="alert">{bad}</p>}
    <button className="main wide" disabled={busy} onClick={() => void go()}>{busy ? 'Restoring…' : one ? `Restore ${names[0]}` : 'Restore everything'}</button><button className="quiet wide" disabled={busy} onClick={() => show(backupSheet({ s, vault, say, show, close }))}>Keep things as they are</button></>
}
function download(data: unknown, name: string, now: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), a = document.createElement('a'), d = new Date(now)
  a.href = url; a.download = `${name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'Campaign'} backup ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000)
}
