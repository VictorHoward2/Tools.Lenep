import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Settings2 } from 'lucide-react'
import type { DocumentPageLayout } from '../core/docs.ts'
import { marginKeys, pageSetupOf, paperSizes, ptPerCm, samePageDimension, validPageSetup } from '../core/page-setup.ts'
import type { PageSetup } from '../core/page-setup.ts'

type Translate = (vi: string, en: string) => string
type Paper = keyof typeof paperSizes
const labels = { marginTopPt: ['Trên', 'Top'], marginBottomPt: ['Dưới', 'Bottom'],
  marginLeftPt: ['Trái', 'Left'], marginRightPt: ['Phải', 'Right'] } as const
const cm = (pt: number) => String(Number((pt / ptPerCm).toFixed(2)))

function paperName(page: PageSetup) {
  const short = Math.min(page.widthPt, page.heightPt)
  const long = Math.max(page.widthPt, page.heightPt)
  return (Object.keys(paperSizes) as Paper[]).find(name =>
    samePageDimension(paperSizes[name][0], short) && samePageDimension(paperSizes[name][1], long))
}

export function PageSetupSummary({ page, tr }: { page: PageSetup; tr: Translate }) {
  return <>
    <span>{paperName(page) ?? `${cm(page.widthPt)} × ${cm(page.heightPt)} cm`} · {page.widthPt > page.heightPt
      ? tr('Ngang', 'Landscape') : tr('Dọc', 'Portrait')}</span>
    {' · '}{marginKeys.map(key => `${tr(labels[key][0], labels[key][1])} ${cm(page[key])} cm`).join(' · ')}
    <span className="page-color" style={{ backgroundColor: page.backgroundColor }} aria-hidden="true" />
    <span className="sr-only">{tr('Màu trang', 'Page color')} {page.backgroundColor}</span>
  </>
}

export function PageSetupControl({ page, pending, tr, apply }: {
  page?: DocumentPageLayout; pending?: PageSetup; tr: Translate; apply: (setup?: PageSetup) => void
}) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="button subtle page-setup-trigger" type="button" onClick={() => setOpen(true)}>
      <Settings2 size={16} />{tr('Thiết lập trang', 'Page setup')}{pending && <span aria-label={tr('Chờ lưu', 'Pending save')}>•</span>}
    </button>
    {open && <PageSetupDialog source={pageSetupOf(page)} initial={pending ?? pageSetupOf(page)} tr={tr} close={() => setOpen(false)}
      apply={apply} />}
  </>
}

function PageSetupDialog({ source, initial, tr, close, apply }: {
  source: PageSetup; initial: PageSetup; tr: Translate; close: () => void; apply: (setup?: PageSetup) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [paper, setPaper] = useState<Paper | ''>(paperName(initial) ?? '')
  const [landscape, setLandscape] = useState(initial.widthPt > initial.heightPt)
  const [margins, setMargins] = useState(() => marginKeys.map(key => ({ text: cm(initial[key]), pt: initial[key] })))
  const [backgroundColor, setColor] = useState(initial.backgroundColor)
  const [error, setError] = useState(false)
  const [short, long] = paper ? paperSizes[paper] : [Math.min(source.widthPt, source.heightPt), Math.max(source.widthPt, source.heightPt)]

  useEffect(() => { dialog.current?.showModal() }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const setup = {
      widthPt: landscape ? long : short, heightPt: landscape ? short : long, backgroundColor,
      marginTopPt: margins[0].pt, marginBottomPt: margins[1].pt,
      marginLeftPt: margins[2].pt, marginRightPt: margins[3].pt,
    }
    if (!validPageSetup(setup)) { setError(true); return }
    const changed = setup.backgroundColor !== source.backgroundColor ||
      !samePageDimension(setup.widthPt, source.widthPt) || !samePageDimension(setup.heightPt, source.heightPt) ||
      marginKeys.some(key => Math.abs(setup[key] - source[key]) > 0.001)
    apply(changed ? setup : undefined)
    dialog.current?.close()
  }

  return <dialog className="page-setup-dialog" ref={dialog} onClose={close} aria-labelledby="page-setup-title">
    <form onSubmit={submit}>
      <h2 id="page-setup-title">{tr('Thiết lập trang', 'Page setup')}</h2>
      <p className="muted">{tr('Áp dụng cho tab này khi lưu vào Google Docs.', 'Applies to this tab when you save to Google Docs.')}</p>
      <button className="button subtle" type="button" onClick={() => {
        setPaper('A4'); setLandscape(false); setMargins([2, 2, 3, 2].map(value => ({ text: String(value), pt: value * ptPerCm }))); setError(false)
      }}>{tr('A4 · Lề trái 3 cm, còn lại 2 cm', 'A4 · Left 3 cm, other margins 2 cm')}</button>
      <div className="page-setup-options">
        <label>{tr('Khổ giấy', 'Paper size')}<select value={paper} onChange={event => setPaper(event.target.value as Paper | '')}>
          {!paperName(source) && <option value="">{tr('Khổ hiện tại', 'Current size')} ({cm(source.widthPt)} × {cm(source.heightPt)} cm)</option>}
          {Object.entries(paperSizes).map(([name, [w, h]]) => <option key={name} value={name}>{name} ({cm(w)} × {cm(h)} cm)</option>)}
        </select></label>
        <label>{tr('Hướng giấy', 'Orientation')}<select value={String(landscape)} onChange={event => setLandscape(event.target.value === 'true')}>
          <option value="false">{tr('Dọc', 'Portrait')}</option><option value="true">{tr('Ngang', 'Landscape')}</option>
        </select></label>
        <label>{tr('Màu trang', 'Page color')}<input type="color" value={backgroundColor} onChange={event => setColor(event.target.value)} /></label>
      </div>
      <fieldset><legend>{tr('Lề trang (cm)', 'Page margins (cm)')}</legend>
        <div className="page-setup-margins">{marginKeys.map((key, index) => <label key={key}>{tr(labels[key][0], labels[key][1])}
          <input type="number" min="0" step="any" required value={margins[index].text} onChange={event => {
            const value = event.target.value
            setMargins(current => current.map((margin, i) => i === index ? { text: value, pt: Number(value) * ptPerCm } : margin)); setError(false)
          }} />
        </label>)}</div>
      </fieldset>
      {error && <p role="alert" className="field-error">{tr('Các lề phải chừa phần giấy để hiển thị nội dung.', 'The margins must leave space for content.')}</p>}
      <div className="auth-actions">
        <button type="button" className="button subtle" onClick={() => { apply(); dialog.current?.close() }}>{tr('Dùng thiết lập gốc', 'Use original setup')}</button>
        <button type="button" className="button subtle" onClick={() => dialog.current?.close()}>{tr('Hủy', 'Cancel')}</button>
        <button className="button primary">{tr('Áp dụng', 'Apply')}</button>
      </div>
    </form>
  </dialog>
}
