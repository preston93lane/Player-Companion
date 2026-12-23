import type { Find, LootScene, LootTier } from './types'
/** The four values of loot. The DM picks one from how well the player searched. */
export const TIERS: [LootTier, string][] = [['pocket', 'Pocket Trash'], ['salvage', 'Salvage'], ['minor', 'Minor Cache'], ['major', 'Major Hoard']]
/** Finds saved before tiers existed are sorted by the value written in them. Potions and scrolls are never junk. */
export function worth(t: string): LootTier { const m = t.match(/([\d,]+)\s*(gp|sp)\b/), g = m ? +m[1].replace(/,/g, '') / (m[2] === 'sp' ? 10 : 1) : /\b(potion|scroll) of\b/i.test(t) ? 51 : 0; return g < 1 ? 'pocket' : g <= 50 ? 'salvage' : g <= 500 ? 'minor' : 'major' }
export function readScene(name: string, d: Record<string, any>): LootScene {
  const items = (Array.isArray(d?.items) ? d.items : []).map((x: any): Find => { const t = String(x?.t ?? x?.item ?? (typeof x === 'string' ? x : '')).trim(); return { v: TIERS.some(([v]) => v === x?.v) ? x.v : worth(t), t, n: String(x?.n ?? x?.note ?? '').trim(), keep: !!x?.keep, used: !!x?.used } }).filter((x: Find) => x.t)
  return { name: String(d?.name || name).slice(0, 80), scene: String(d?.scene ?? ''), kind: String(d?.kind ?? 'mixed'), tier: String(d?.tier ?? '1-4'), items }
}
