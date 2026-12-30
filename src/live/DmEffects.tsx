import { abName } from '../rules/meta'
import { DiceBoxes } from './DiceBoxes'
import type { Coat, DmNotes, Item, ItemFx } from './types'

const ABILITY = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
const TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder']
const number = (v: string) => Math.min(99, +v.replace(/\D/g, '') || 0)
/** What an item does by itself. Players either know about it, or it stays with the DM until revealed. */
export function Effects({ v, n, put, setN }: { v: Item; n: DmNotes; put: (x: Partial<Item>) => void; setN: (n: DmNotes) => void }) {
  const known = !!v.fx, fx: ItemFx = v.fx ?? n.fx ?? {}, curse = n.curse
  const save = (next: ItemFx, shown = known) => { const clean = Object.fromEntries(Object.entries(next).filter(([, x]) => x && (!Array.isArray(x) || x.length))) as ItemFx, any = Object.keys(clean).length ? clean : undefined; put({ fx: shown ? any : undefined }); setN({ ...n, fx: shown ? undefined : any }) }
  const hit = fx.hit ?? [], row = (i: number, x: Partial<NonNullable<ItemFx['hit']>[number]>) => save({ ...fx, hit: hit.map((h, j) => j === i ? { ...h, ...x } : h) })
  const coat = fx.coat, wet = (x: Partial<Coat>) => save({ ...fx, coat: { ...coat!, ...x } })
  const cursed = (x: Partial<NonNullable<DmNotes['curse']>> | null) => setN({ ...n, curse: x === null ? undefined : { ...curse, ...x } })
  return <details className="effects" open={!!(v.fx || n.fx || curse)}><summary>Effects and curse</summary>
    <h3>Extra damage on a hit</h3>
    {hit.map((h, i) => <div key={i} className="quick fxrow"><DiceBoxes label="Dice" value={h.dice} set={dice => row(i, { dice })} /><label>Type<select value={h.type} onChange={e => row(i, { type: e.target.value })}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>When<select value={h.save ? 'save' : h.beat ? 'beat' : ''} onChange={e => row(i, { save: e.target.value === 'save' ? { ab: 'con', dc: 10 } : undefined, beat: e.target.value === 'beat' ? 6 : undefined })}><option value="">Every hit</option><option value="save">Target fails a save</option><option value="beat">Roll beats their AC by</option></select></label>
      {h.beat !== undefined && <label>By at least<input inputMode="numeric" value={h.beat || ''} onChange={e => row(i, { beat: number(e.target.value) || 1 })} /></label>}
      {h.save && <><label>Save<select value={h.save.ab} onChange={e => row(i, { save: { ...h.save!, ab: e.target.value } })}>{ABILITY.map(a => <option key={a} value={a}>{abName(a)}</option>)}</select></label><label>DC<input inputMode="numeric" value={h.save.dc || ''} onChange={e => row(i, { save: { ...h.save!, dc: number(e.target.value) } })} /></label></>}
      <button type="button" className="link" onClick={() => save({ ...fx, hit: hit.filter((_, j) => j !== i) })}>Remove</button></div>)}
    <button type="button" className="filter" onClick={() => save({ ...fx, hit: [...hit, { dice: '1d6', type: 'fire' }] })}>Add extra damage</button>
    <h3>Goes on a weapon</h3>
    <label className="check"><input type="checkbox" checked={!!coat} onChange={e => save({ ...fx, coat: e.target.checked ? { dice: '1d4', type: 'poison' } : undefined })} /> A poison or oil that players put on a weapon. Its damage is added to the hit, then it is used up.</label>
    {coat && <div className="quick fxrow"><DiceBoxes label="Extra damage" value={coat.dice} set={dice => wet({ dice: dice || '1d4' })} /><label>Type<select value={coat.type} onChange={e => wet({ type: e.target.value })}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
      <label>Good for<select value={coat.lasts ? 'rest' : String(coat.hits ?? 1)} onChange={e => wet({ lasts: e.target.value === 'rest' || undefined, hits: +e.target.value > 1 ? +e.target.value : undefined })}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n === 1 ? '1 hit' : `${n} hits`}</option>)}<option value="rest">Every hit until a rest</option></select></label>
      <label>Uses in each one<input inputMode="numeric" value={coat.doses ?? ''} placeholder="1" onChange={e => { const n = number(e.target.value); wet({ doses: n > 1 ? n : undefined }) }} /></label>
      <label>When<select value={coat.save ? 'save' : ''} onChange={e => wet({ save: e.target.value ? { ab: 'con', dc: 10 } : undefined })}><option value="">Every hit</option><option value="save">Target fails a save</option></select></label>
      {coat.save && <><label>Save<select value={coat.save.ab} onChange={e => wet({ save: { ...coat.save!, ab: e.target.value } })}>{ABILITY.map(a => <option key={a} value={a}>{abName(a)}</option>)}</select></label><label>DC<input inputMode="numeric" value={coat.save.dc || ''} onChange={e => wet({ save: { ...coat.save!, dc: number(e.target.value) } })} /></label></>}</div>}
    <h3>Uses</h3><div className="quick"><label>How many (0 for none)<input inputMode="numeric" value={fx.uses?.n ?? ''} onChange={e => { const n_ = number(e.target.value); save({ ...fx, uses: n_ ? { rest: 'long', ...fx.uses, n: n_ } : undefined }) }} /></label>
      {fx.uses && <><label>Come back on a<select value={fx.uses.rest} onChange={e => save({ ...fx, uses: { ...fx.uses!, rest: e.target.value as 'short' | 'long' } })}><option value="long">Long rest</option><option value="short">Short rest</option></select></label><label>Button says<input value={fx.uses.label ?? ''} placeholder="Cast Detect Magic" onChange={e => save({ ...fx, uses: { ...fx.uses!, label: e.target.value || undefined } })} /></label></>}</div>
    {fx.uses?.acts?.map((a, i) => (a.dmg || a.hurt) && <div key={a.name} className="quick"><DiceBoxes label={`${a.name}${a.hurt ? ' (damage to the holder)' : ''}`} value={a.dmg || a.hurt} set={d => save({ ...fx, uses: { ...fx.uses!, acts: fx.uses!.acts!.map((x, j) => j === i ? { ...x, [x.dmg ? 'dmg' : 'hurt']: d || (x.dmg ?? x.hurt) } : x) } })} /></div>)}
    <label className="field">Reminder shown while it works<input value={fx.note ?? ''} maxLength={200} placeholder="Thunder damage to you is halved." onChange={e => save({ ...fx, note: e.target.value || undefined })} /></label>
    <label className="check"><input type="checkbox" checked={known} disabled={!v.fx && !n.fx} onChange={e => save(fx, e.target.checked)} /> Players know what it does</label>
    <h3>Curse</h3>
    <label className="check"><input type="checkbox" checked={!!curse} onChange={e => cursed(e.target.checked ? { text: '' } : null)} /> It is cursed. Players see nothing until it strikes or you reveal it.</label>
    {curse && <><label className="field">What they read when it is revealed<textarea rows={2} value={curse.text ?? ''} onChange={e => cursed({ text: e.target.value })} /></label>
      <div className="quick"><DiceBoxes label="Damage on a natural 1 to attack" value={curse.nat1?.dice} set={dice => cursed({ nat1: dice || curse.nat1?.unattune ? { type: 'poison', ...curse.nat1, dice } : undefined })} />
        {curse.nat1 && <label>Damage type<select value={curse.nat1.type} onChange={e => cursed({ nat1: { ...curse.nat1!, type: e.target.value } })}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>}</div>
      <label className="check"><input type="checkbox" checked={!!curse.nat1?.unattune} onChange={e => cursed({ nat1: e.target.checked || curse.nat1?.dice ? { type: 'poison', dice: '', ...curse.nat1, unattune: e.target.checked } : undefined })} /> A natural 1 also ends their attunement</label>
      <label className="check"><input type="checkbox" checked={!!curse.stuck} onChange={e => cursed({ stuck: e.target.checked || undefined })} /> They can’t end attunement themselves</label></>}
  </details>
}
