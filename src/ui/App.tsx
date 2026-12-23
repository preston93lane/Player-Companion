import { useEffect, useState } from 'react'
import { blank, type Character } from '../rules/character'
import { className, speciesName, subName } from '../rules/engine'
import { CLASS } from '../rules/meta'
import { Pop, type Sheet } from './bits'
import { Builder } from './Builder'
import { LevelUp } from './LevelUp'
import { SheetView } from './SheetView'
import { load, readBackup, store, type Saved } from './store'

export function App({ table }: { table?: () => void }) {
  const [s, setS] = useState<Saved>(load), [sheet, show] = useState<Sheet>(null), [toast, setToast] = useState<{ text: string; undo?: Saved } | null>(null), [kept, setKept] = useState(true)
  useEffect(() => { setKept(store(s)) }, [s])
  useEffect(() => {
    if (!toast) return
    // It goes away with the next tap elsewhere, so it never covers a button and Undo can't take back later changes.
    const away = (e: Event) => { if (!(e.target as Element).closest?.('.toast')) setToast(null) }
    const t = setTimeout(() => setToast(null), 8000), on = setTimeout(() => document.addEventListener('click', away), 0)
    return () => { clearTimeout(t); clearTimeout(on); document.removeEventListener('click', away) }
  }, [toast])
  const v = s.view, put = (c: Character) => setS(o => ({ ...o, chars: o.chars.some(x => x.id === c.id) ? o.chars.map(x => x.id === c.id ? c : x) : [...o.chars, c] }))
  const view = (view: Saved['view']) => { setS(o => ({ ...o, view })); scrollTo(0, 0) }
  const c = v.at === 'sheet' || v.at === 'level' ? s.chars.find(x => x.id === v.id) : undefined
  const say = (text: string, undo?: Saved) => setToast({ text, undo })
  const unfinished = s.chars.filter(x => !x.name)
  return <>
    {v.at === 'build' ? <Builder draft={v.draft} step={v.step} set={(draft, step) => setS(o => o.view.at === 'build' ? { ...o, view: { ...o.view, draft, step: step ?? o.view.step } } : o)}
        quit={() => { if (v.draft.classId) put(v.draft); view({ at: 'home' }) }} done={() => { put(v.draft); view({ at: 'sheet', id: v.draft.id, tab: 'stats' }) }} />
      : v.at === 'level' && c ? <LevelUp was={c} draft={v.draft} step={v.step} seen={v.seen} set={(draft, step, seen) => setS(o => o.view.at === 'level' ? { ...o, view: { ...o.view, draft, step: step ?? o.view.step, seen: seen ?? o.view.seen } } : o)}
        quit={() => view({ at: 'sheet', id: c.id, tab: 'stats' })} done={() => { put(v.draft); view({ at: 'sheet', id: c.id, tab: 'stats' }); say(`${c.name} is now level ${v.draft.level}.`, { ...s, view: { at: 'sheet', id: c.id, tab: 'stats' } }) }} />
      : v.at === 'sheet' && c ? <SheetView c={c} tab={v.tab} setTab={tab => setS({ ...s, view: { ...v, tab } })} set={put} show={show} home={() => view({ at: 'home' })}
        levelUp={() => view({ at: 'level', id: c.id, step: 'gains', seen: [], draft: { ...c, level: c.level + 1, before: JSON.stringify({ ...c, before: undefined }) } })}
        back={c.before ? () => { put(JSON.parse(c.before!)); say(`Back to level ${c.level - 1}.`, s) } : undefined}
        remove={() => { setS({ chars: s.chars.filter(x => x.id !== c.id), view: { at: 'home' } }); say(`${c.name} deleted.`, s) }} backup={() => show({ title: 'Backup', body: <Backup text={JSON.stringify([c])} /> })} />
      : <div className="home"><div className="masthead"><svg className="plan" viewBox="0 0 320 150" aria-hidden><defs><pattern id="g" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#4f0f1b" strokeWidth="1" /></pattern></defs>
          {['M10 30h70v50h-70z', 'M80 50h40v10h-40z', 'M120 20h60v80h-60z', 'M180 40h50v10h-50z', 'M40 80h10v40h-10z', 'M20 110h70v30h-70z', 'M145 100h10v20h-10z', 'M145 120h75v10h-75z', 'M220 95h30v50h-30z', 'M250 115h20v10h-20z'].map(d => <g key={d}><path d={d} fill="#e9d9cf" /><path d={d} fill="url(#g)" /></g>)}
          <circle cx="262" cy="45" r="34" fill="#e9d9cf" /><circle cx="262" cy="45" r="34" fill="url(#g)" /><path d="M270 95h40v50h-40z" fill="#dcb76f" /><path d="M270 95h40v50h-40z" fill="url(#g)" />
          <path d="M132 32h6v6h-6zM162 32h6v6h-6zM132 82h6v6h-6zM162 82h6v6h-6z" fill="#4f0f1b" /><path d="M250 45h24M262 33v24" stroke="#4f0f1b" strokeWidth="3" /><path d="M75 60v-10h10v10zM175 50v-10h10v10z" fill="#e9d9cf" stroke="#4f0f1b" strokeWidth="2" /></svg></div><main className="flow">
        <h1>{s.chars.length ? 'Your characters' : 'Make your first character'}</h1>
        {!s.chars.length && <p className="help">Pick a class, answer a few questions, and get a sheet that explains itself. Every question comes with a suggestion, so you can tap straight through.</p>}
        <ul className="people">{s.chars.filter(x => x.name).map(x => <li key={x.id}><button onClick={() => view({ at: 'sheet', id: x.id, tab: 'stats' })}><b>{x.name}</b><span>Level {x.level} {speciesName(x)} {className(x).toLowerCase()}{subName(x) && `, ${subName(x)}`}</span></button></li>)}
          {unfinished.map(x => <li key={x.id} className="half"><button onClick={() => view({ at: 'build', draft: x, step: 'class', from: 'new' })}><b>Unfinished {CLASS[x.classId] ? className(x).toLowerCase() : 'character'}</b><span>Tap to carry on</span></button><button className="more" aria-label="Delete this unfinished character" onClick={() => { setS({ ...s, chars: s.chars.filter(y => y.id !== x.id) }); say('Unfinished character deleted.', s) }}>Delete</button></li>)}</ul>
        {table && <button className="quiet wide" onClick={table}>Join a table with a code</button>}<div className="stack"><button className="main" onClick={() => view({ at: 'build', draft: blank(), step: 'class', from: 'new' })}>New character</button><button className="quiet" onClick={() => show({ title: 'Restore a backup', body: <Restore done={l => { setS(o => ({ chars: [...o.chars.filter(x => !l.some(y => y.id === x.id)), ...l], view: { at: 'home' } })); show(null); say(`${l.length === 1 ? l[0].name || 'Character' : `${l.length} characters`} restored.`, s) }} /> })}>Restore a backup</button>{s.chars.length > 0 && <button className="quiet" onClick={() => show({ title: 'Backup', body: <Backup text={JSON.stringify(s.chars)} /> })}>Back up everyone</button>}</div>
        <p className="help">{kept ? 'Characters are saved on this device only. Copy a backup to move one to another phone.' : 'This browser is not letting the app save. Copy a backup before you leave.'}</p>
        <p className="credit">This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <a href="https://www.dndbeyond.com/srd">dndbeyond.com/srd</a>. The SRD 5.2.1 is licensed under the <a href="https://creativecommons.org/licenses/by/4.0/legalcode">Creative Commons Attribution 4.0 International License</a>.</p>
      </main></div>}
    {!kept && v.at !== 'home' && <p className="notkept">This browser is not letting the app save.</p>}
    <Pop sheet={sheet} close={() => show(null)} />
    {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.undo && <button onClick={() => { setS(toast.undo!); setToast(null) }}>Undo</button>}</div>}
  </>
}
function Backup({ text }: { text: string }) {
  const [ok, setOk] = useState('')
  return <><p>Copy this text and keep it somewhere safe, such as a note or a message to yourself. Restore it from the first screen.</p><textarea id="backup" readOnly rows={5} value={text} onFocus={e => e.target.select()} /><button className="quiet wide" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk('Copied.') } catch { (document.getElementById('backup') as HTMLTextAreaElement).select(); setOk('Press and hold the text, then choose Copy.') } }}>Copy</button><p role="status">{ok}</p></>
}
function Restore({ done }: { done: (c: Character[]) => void }) {
  const [t, setT] = useState(''), [bad, setBad] = useState(false)
  return <><label className="field">Paste your backup<textarea id="restore" rows={5} value={t} onChange={e => { setT(e.target.value); setBad(false) }} /></label>{bad && <p className="reason">That is not a backup from this app. Copy the whole text, from the first bracket to the last.</p>}<button className="quiet wide" disabled={!t.trim()} onClick={() => { try { done(readBackup(t.trim())) } catch { setBad(true) } }}>Restore</button></>
}
