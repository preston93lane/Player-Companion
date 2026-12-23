import { useState } from 'react'
import { SpellCard } from '../ui/SpellCard'
import { blank } from '../rules/character'
import { spellLine } from '../rules/choices'
import { D } from '../rules/data'
import type { DmProps } from './Dm'
import { CRS, findMonsters, useMonsters } from './DmFight'
import { crText } from './monsters'
import { CONDITIONS } from './parts'
import { StatBlock } from './StatBlock'

const NOBODY = { ...blank(), classId: 'fighter' }   // a spell card without anyone's own bonuses
/** Spells, monsters and conditions in one search. */
export function DmLook(p: DmProps) {
  const [what, setWhat] = useState('spells'), [q, setQ] = useState(''), [sel, setSel] = useState(''), [lv, setLv] = useState(''), [cr, setCr] = useState(''), mon = useMonsters(p), t = q.trim().toLowerCase()
  const spells = D.spells.filter(x => (!t || x.name.toLowerCase().includes(t)) && (!lv || x.lv === +lv)), beasts = findMonsters(mon.list, q, cr), conds = Object.entries(CONDITIONS).filter(([, [n]]) => n.toLowerCase().includes(t))
  const rows: [string, string, string][] = what === 'spells' ? spells.map(x => [x.id, x.name, `${x.lv ? `Level ${x.lv}` : 'Cantrip'}, ${spellLine(x)}`]) : what === 'monsters' ? beasts.slice(0, 200).map(x => [x.src + x.id, x.name, `${x.src}, CR ${crText(x.cr)}, ${x.type}`]) : conds.map(([id, [n]]) => [id, n, ''])
  const id = rows.some(r => r[0] === sel) ? sel : rows[0]?.[0], sp = what === 'spells' && D.spells.find(x => x.id === id), be = what === 'monsters' && mon.list.find(x => x.src + x.id === id), co = what === 'conditions' && CONDITIONS[id ?? '']
  return <><div className="dm-bar"><div className="seg">{[['spells', 'Spells'], ['monsters', 'Monsters'], ['conditions', 'Conditions']].map(([v, n]) => <button key={v} aria-pressed={what === v} onClick={() => { setWhat(v); setSel('') }}>{n}</button>)}</div><input type="search" aria-label="Search" placeholder={`Search ${what}`} value={q} onChange={e => setQ(e.target.value)} />
    {what === 'spells' && <select aria-label="Spell level" value={lv} onChange={e => setLv(e.target.value)}><option value="">Any level</option>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{i ? `Level ${i}` : 'Cantrip'}</option>)}</select>}{what === 'monsters' && <select aria-label="Challenge rating" value={cr} onChange={e => setCr(e.target.value)}>{CRS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</div>
    <div className="split"><section className="panel"><h2>{rows.length} found</h2><ul className="rows pick panel-body">{rows.map(([i, n, l]) => <li key={i} className={i === id ? 'sel' : ''}><button aria-current={i === id ? 'true' : undefined} onClick={() => setSel(i)}><span><b>{n}</b>{l && <small>{l}</small>}</span></button></li>)}</ul>{what === 'monsters' && mon.more && <div className="panel-body"><button className="quiet wide" disabled={mon.busy} onClick={mon.more}>{mon.busy ? 'Loading your big list…' : 'Also search my DM Screen monster list'}</button></div>}</section>
      <div className="side"><section className="panel"><h2>{(sp && sp.name) || (be && be.name) || (co && co[0]) || 'Nothing found'}</h2><div className="panel-body">
        {sp && <><p className="help">{sp.cls.map(c => D.classes[c]?.name).filter(Boolean).join(', ')}</p><SpellCard c={NOBODY} id={sp.id} /></>}
        {be && <><button className="main" onClick={() => void p.act('foes', { list: [{ name: be.name, ac: be.ac, max_hp: be.hp, init_bonus: be.init, ref: be.src === '5.5e' ? 'srd:' + be.id : be.id, ...(be.src === '5.5e' ? {} : { data: be }) }] }).then(ok => ok && p.say(`${be.name} is on the board.`))}>Add to the fight</button><StatBlock m={be} /></>}{co && <p>{co[1]}</p>}</div></section></div></div></>
}
