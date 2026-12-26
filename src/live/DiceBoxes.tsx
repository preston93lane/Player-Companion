const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 30, 100]
/** Dice as two boxes: how many, and what size. Anything written after them, such as a damage type, is kept. */
export function DiceBoxes({ label, value, set }: { label: string; value?: string; set: (v: string) => void }) {
  const m = value?.match(/^\s*(\d*)d(\d+)(.*)$/), n = m ? +m[1] || 1 : 0, size = m ? +m[2] : 6, rest = m?.[3] ?? ''
  const put = (count: number, die: number) => set(count ? `${count}d${die}${rest}` : '')
  return <div className="dicebox" role="group" aria-label={label}><span>{label}</span><div>
    <input inputMode="numeric" aria-label={`${label}: number of dice`} value={n || ''} placeholder="0" onChange={e => put(Math.min(40, +e.target.value.replace(/\D/g, '').slice(-2) || 0), size)} />
    <select aria-label={`${label}: die size`} value={size} onChange={e => put(n || 1, +e.target.value)}>{SIZES.map(s => <option key={s} value={s}>d{s}</option>)}</select></div></div>
}
