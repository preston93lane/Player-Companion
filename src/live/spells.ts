import { useEffect, useState } from 'react'
import { D, type Spell } from '../rules/data'
/** Spells the rules data does not have come from the DM Screen's own list, fetched only when a player knows one. */
const MORE = 'https://raw.githubusercontent.com/preston93lane/dnd-tracker/main/srd-5.2-spells.json'
export type OldSpell = { name: string; level: number; school: string; actionType?: string; castingTime?: string; range?: string; components?: string[]; material?: string; duration?: string; concentration?: boolean; description?: string; higherLevelSlot?: string; cantripUpgrade?: string }
export type Known = { key: string; name: string; lv: number; time: string; conc: boolean; spell?: Spell; old?: OldSpell }
const flat = (s: string) => s.toLowerCase().replace(/[’']/g, "'").trim(), BY = new Map(D.spells.map(s => [flat(s.name), s])), nice = (t: string) => t.replace('bonus-action', 'bonus action').replace(/^(\d+)([a-z]+)$/, '$1 $2').replace(/^./, c => c.toUpperCase())
let more: Promise<Map<string, OldSpell>> | undefined
const load = () => more ??= fetch(MORE).then(r => r.json()).then((l: OldSpell[]) => new Map(l.map(s => [flat(s.name), s]))).catch(() => { more = undefined; return new Map() })
export const findSpell = (t: string) => { const q = flat(t); return q ? BY.get(q) ?? D.spells.find(s => flat(s.name).includes(q)) : undefined }
export const spellKey = (s: { name: string }) => flat(s.name)
/** Everything known about a list of spell names, lowest level first. A name nobody recognizes still shows. */
export function useKnown(names: string[]): Known[] {
  const [old, setOld] = useState<Map<string, OldSpell>>(), gap = names.some(n => !BY.has(flat(n)))
  useEffect(() => { let on = true; if (gap && !old) void load().then(m => on && setOld(m)); return () => { on = false } }, [gap, old])
  return names.map((key): Known => { const s = BY.get(flat(key)), o = s ? undefined : old?.get(flat(key)); return s ? { key, name: s.name, lv: s.lv, time: nice(s.time), conc: s.conc, spell: s } : o ? { key, name: o.name, lv: o.level, time: nice(o.castingTime ?? o.actionType ?? ''), conc: !!o.concentration, old: o } : { key, name: key.replace(/(^|\s)\S/g, c => c.toUpperCase()), lv: 0, time: '', conc: false } })
    .sort((a, b) => a.lv - b.lv || a.name.localeCompare(b.name))
}
