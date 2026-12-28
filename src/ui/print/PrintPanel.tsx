import { useEffect, useState } from 'react'
import type { Character } from '../../rules/character'
import { sharesFiles } from './share'
import { printSheet, type Detail } from './sheet'

type Saver = { save: (f: { filename: string; data: Blob }) => Promise<unknown> }
const claude = () => (window as unknown as { claude?: { use: (n: string) => Promise<Saver | null> } }).claude
const KINDS: [Detail, string, string][] = [['full', 'Full rules', 'Every power and spell with all of its text.'], ['short', 'Shorter', 'A line or two for each. Good with the book at hand.']]
type Made = Record<Detail, { file: Blob; pages: number }>

/** Makes the character's sheet as a PDF, ready for any printer. */
export function PrintPanel({ c }: { c: Character }) {
  const [kind, setKind] = useState<Detail>('full'), [made, setMade] = useState<Made | null>(null), [saver, setSaver] = useState<Saver | null>(null), [said, say] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { claude()?.use('downloads').then(setSaver, () => {}) }, [])
  // Made ahead of the tap: browsers only allow a save that starts straight from one.
  useEffect(() => {
    const t = setTimeout(() => { try { setMade(Object.fromEntries(KINDS.map(([k]) => { const p = printSheet(c, k); return [k, { file: p.doc.output('blob'), pages: p.doc.getNumberOfPages() }] })) as Made) } catch (e) { console.error(e); say('The sheet could not be made. Check that every choice is filled in, then try again.') } }, 30)
    return () => clearTimeout(t)
  }, [c])
  const save = async () => {
    const filename = `${(c.name || 'Character').replace(/[^\p{L}\p{N} '-]/gu, '').trim() || 'Character'} level ${c.level}.pdf`, data = made![kind].file, pdf = new File([data], filename, { type: 'application/pdf' })
    setBusy(true); say('')
    try {
      if (claude()) {
        if (!saver) { say('This page can’t save files here. Open the app in a browser on a computer to save the sheet.'); return }
        await saver.save({ filename, data })
      } else if (sharesFiles(pdf)) {
        await navigator.share({ files: [pdf] }); return     // the share sheet says for itself how it went
      } else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
      say('Saved. Open the PDF and print it at 100% size on letter paper.')
    } catch (e) { if ((e as Error)?.name === 'AbortError') return; say((e as { code?: string })?.code === 'declined' ? 'Not saved.' : 'The PDF was not saved. Try again, or open the app in a browser on a computer.') } finally { setBusy(false) }
  }
  const shares = !claude() && !!made && sharesFiles(new File([made[kind].file], 'sheet.pdf', { type: 'application/pdf' }))
  return <><p>Letter-size pages. Boxes grow to fit your text, so the type never shrinks.</p>
    <div className="opts" role="radiogroup" aria-label="How much to print">{KINDS.map(([k, n, line]) => <div key={k} className={'opt ' + (kind === k ? 'on' : '')}><button className="opt-main" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); say('') }}><span className="opt-text"><span className="opt-name">{n}</span><span>{line}{made && ` ${made[k].pages} pages.`}</span></span></button></div>)}</div>
    <button className="quiet wide" disabled={!made || busy} onClick={save}>{made || said ? shares ? 'Print or save PDF' : 'Save PDF' : 'Making your sheet'}</button><p role="status">{said}</p></>
}
