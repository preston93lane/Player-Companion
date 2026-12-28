import type { Character } from '../rules/character'
import { ARMOR, WEAPON } from '../rules/data'
import { Section } from './folds'
import { equipped, freeHands, gearIds, swapGear } from '../rules/engine'

/** One tap puts gear on or away. Armor Class and attacks follow straight from it. */
export function Equip({ c, set }: { c: Character; set: (c: Character) => void }) {
  const on = equipped(c), own = gearIds(c), free = freeHands(c)
  const suits = own.filter(i => ARMOR.has(i) && ARMOR.get(i)!.kind !== 'shield'), held = own.filter(i => WEAPON.has(i) || ARMOR.get(i)?.kind === 'shield')
  const Toggle = ({ id }: { id: string }) => <button className="filter" aria-pressed={on.some(w => w.id === id)} onClick={() => set(swapGear(c, id))}>{ARMOR.get(id)?.name ?? WEAPON.get(id)?.name}</button>
  if (!own.length) return null
  return <Section title="Equipped" keep="c:equipped" brief={on.map(w => ARMOR.get(w.id!)?.name ?? WEAPON.get(w.id!)?.name).join(', ') || 'Nothing'} help="Tap to swap. Your Armor Class and attacks change with it.">
    {suits.length > 0 && <><h3>Wearing</h3><div className="filters">{suits.map(i => <Toggle key={i} id={i} />)}</div></>}
    {held.length > 0 && <><h3>Holding</h3><div className="filters">{held.map(i => <Toggle key={i} id={i} />)}</div><p className="help" role="status">{free === 2 ? 'Both hands are free.' : free ? 'One hand is free.' : 'Both hands are full.'}</p></>}
  </Section>
}
