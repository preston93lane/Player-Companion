import { place, VIEW_NAME, VIEWS, type Layout } from './views'
const PLACES = { 2: ['Left', 'Right'], 3: ['Left', 'Middle', 'Right'] }
/** Picks how many tabs show at once, and which goes where. */
export function ViewPick({ layout: { n, order }, fits, choose }: { layout: Layout; fits: number; choose: (l: Layout) => void }) {
  const k = Math.min(n, fits) as Layout['n']
  return <><div className={'seg' + (fits < 3 ? ' two' : '')} role="group" aria-label="How many at once">{([1, 2, 3] as const).filter(x => x <= fits).map(x => <button key={x} aria-pressed={k === x} onClick={() => choose({ n: x, order })}>{['One', 'Two', 'Three'][x - 1]}</button>)}</div>
    {k > 1 && PLACES[k as 2 | 3].map((name, i) => <div key={name} className="place"><b>{name}</b><div className="seg four" role="group" aria-label={name}>{VIEWS.map(v => <button key={v} aria-pressed={order[i] === v} onClick={() => choose({ n: k, order: place(order, i, v) })}>{VIEW_NAME[v]}</button>)}</div></div>)}
    {k > 1 && <p className="help">Actions is a table of just your actions and bonus actions.</p>}
    {fits < 3 && <p className="help">Three fit on a wider screen, such as an iPad held sideways.</p>}</>
}
