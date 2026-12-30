import type { ReactNode } from 'react'
import type { DmProps } from './Dm'
import { editItem, Form } from './DmItems'
import { copyOf, rowsOf, type Row } from './items'
import { says } from './magic'
import { ItemFacts } from './parts'
import type { DmNotes, Held, Item, State, Stock } from './types'

const FACTS = [['value', 'Value'], ['where', 'Where it is found'], ['holder', 'Holder'], ['quest', 'Quest'], ['section', 'Section'], ['source', 'Source']] as const
/** Everything about an item that players never receive. */
export function Notes({ dm, real }: { dm: DmNotes; real?: boolean }) {
  const { fx, curse } = dm, facts = FACTS.filter(([k]) => dm[k]), told = fx ? says(fx) : []
  return <div className="secret"><b>Only you see this</b>{real && dm.real && <p>Its real name is <strong>{dm.real}</strong>.</p>}{dm.hidden && <p>{dm.hidden}</p>}{dm.rules && <p>{dm.rules}</p>}
    {told.map(t => <p key={t}>{t}</p>)}{curse && <p><b>Cursed.</b> {curse.text}</p>}
    {facts.length > 0 && <dl className="facts">{facts.map(([k, n]) => <div key={k}><dt>{n}</dt><dd>{dm[k]}</dd></div>)}</dl>}
    {!(real && dm.real) && !dm.hidden && !dm.rules && !told.length && !curse && !facts.length && <p className="help">No hidden notes.</p>}</div>
}
/** The DM's own item behind something in a bag, a shop or a pack. */
export const rowOf = (s: State, item?: string | null) => item ? rowsOf(s.library).find(r => r.lib!.id === item) : undefined
/** Puts a freshly made item where the rulebook one was. False means it could not. */
type Place = (id: string) => Promise<boolean>
/** Rulebook items can't change, so editing one makes the DM's own item and swaps it in where it was opened. */
const editBook = ({ act, show, close, say, now }: DmProps, i: Item, place?: Place) => show({ title: `Edit ${i.name}`, body: <><p className="help">This one isn’t in your items yet. Saving adds your version to them{place ? ' and puts it here. Copies anywhere else stay as they are' : ', and leaves the original alone'}.</p>
  <Form i={i} save={async (data, dm) => {
    close(); const had = new Set(now().library?.map(l => l.id)); if (!await act('saveitem', { data, dm })) return
    const id = now().library?.find(l => !had.has(l.id))?.id, name = dm.real ?? data.name
    if (!place) say(`${name} saved to your items.`); else if (id && await place(id)) say(`${name} saved.`); else say(`${name} is in your items, but it could not be swapped in here.`)
  }} /></> })
/** What the DM gets from clicking an item anywhere: what it does, the hidden notes and a way to change it. children are what can be done with it there. */
export function ItemPage({ i, place, children, ...p }: DmProps & { i: Item; place?: Place; children?: ReactNode }) {
  const { lib, as } = i as Row
  return <>{as && <p className="asname">Players see: {as}</p>}<ItemFacts i={i} />{!i.text && !i.revealed && <p className="help">No description.</p>}{lib && <Notes dm={lib.dm} />}
    <button className="quiet wide" onClick={() => lib ? editItem(p, i as Row) : editBook(p, copyOf(i), place)}>{lib || place ? 'Edit this item' : 'Copy and change it'}</button>{children}</>
}
/** Swaps a shelf's rulebook item for the DM's version, keeping its price, how many are left and whether it shows. */
export const onShelf = ({ act, now }: DmProps, shop: string, was: Stock): Place => async id => {
  const shelf = () => now().shops.find(x => x.id === shop)?.stock ?? [], k = shelf().find(x => x.id === was.id); if (!k) return false
  const put = (what: object) => act('stock', { shop, items: [{ ...what, price: k.price, qty: k.qty, hidden: k.hidden }] })
  if (!await act('delstock', { id: k.id })) return false
  if (await put({ item: id }) && shelf().some(x => x.item === id)) return true      // a shelf never holds two things with one name
  await put({ data: k.data }); return false
}
/** The same for a bag. The new one goes in before the old one leaves, then gets its place, attunement and note back. */
export const inBag = ({ act, now }: DmProps, was: Held): Place => async id => {
  const h = now().inv.find(x => x.id === was.id); if (!h) return false
  if (!await act('add', { player: h.player ?? undefined, item: id, qty: h.qty })) return false
  const next = now().inv.find(x => x.item === id && x.player === h.player); if (!next || !await act('drop', { inv: h.id, qty: h.qty })) return false
  return !(h.worn || h.attuned || h.note) || act('item', { inv: next.id, worn: h.worn, attuned: h.attuned, note: h.note })
}
