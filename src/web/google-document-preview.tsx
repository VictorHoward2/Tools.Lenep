import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, Eye } from 'lucide-react'
import type { Language } from '../core/words.ts'
import { fetchFile } from './api.ts'

type Props = { id: string; title: string; googleUrl: string; lang: Language; tr: (vi: string, en: string) => string }
const PdfPreview = lazy(() => import('./pdf-preview.tsx'))

export function GoogleDocumentPreview(props: Props) {
  const [open, setOpen] = useState(false)
  const label = props.tr('Xem bản Google', 'View Google print layout')
  return <>
    <button type="button" className="button subtle google-preview-trigger" aria-label={label} title={label} onClick={() => setOpen(true)}>
      <Eye size={16}/><span>{label}</span>
    </button>
    {open && <GooglePreviewDialog {...props} close={() => setOpen(false)}/>}
  </>
}

function GooglePreviewDialog({ id, title, googleUrl, lang, tr, close }: Props & { close: () => void }) {
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [result, setResult] = useState<{ url: string } | { error: string }>()

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    const request = new AbortController()
    let url: string | undefined
    async function load() {
      setResult(undefined)
      const response = await fetchFile(`documents/${encodeURIComponent(id)}/pdf`, lang, request.signal)
      const pdf = await response.blob()
      if (request.signal.aborted) return
      if (pdf.type !== 'application/pdf' || !pdf.size) throw new Error()
      url = URL.createObjectURL(pdf)
      setResult({ url })
    }
    void load().catch((failure: unknown) => {
      if (request.signal.aborted) return
      const fallback = lang === 'vi' ? 'Chưa tải được bản in. Cậu có thể mở trực tiếp trên Google Docs.' :
        'The print layout could not be loaded. Open the document in Google Docs.'
      setResult({ error: failure instanceof Error && failure.message ? failure.message : fallback })
    })
    return () => {
      request.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, lang])

  const pdfUrl = result && 'url' in result ? result.url : undefined
  const loading = <p role="status">{tr('Đang tải bản in từ Google…', 'Loading the Google print layout…')}</p>
  return <dialog ref={dialog} onClose={close} className="google-preview-dialog" aria-labelledby={heading}>
    <div className="google-preview-header">
      <div>
        <h2 id={heading}>{tr('Bản in từ Google Docs', 'Google Docs print layout')}</h2>
        <p className="muted">{tr('Google xuất PDF từ tài liệu đang lưu trên Drive.', 'Google exports the saved document from Drive as a PDF.')}</p>
      </div>
      <div className="auth-actions">
        <a className="button subtle" href={googleUrl} target="_blank" rel="noreferrer">
          {tr('Mở trên Google Docs', 'Open in Google Docs')}<ArrowUpRight size={16}/></a>
        <button type="button" className="button subtle" autoFocus onClick={() => dialog.current?.close()}>{tr('Đóng', 'Close')}</button>
      </div>
    </div>
    {!result && loading}
    {result && 'error' in result && <p className="notice error" role="alert">{result.error}</p>}
    {pdfUrl && <Suspense fallback={loading}><PdfPreview key={pdfUrl} url={pdfUrl} tr={tr}/></Suspense>}
    {pdfUrl && <a className="link-button" href={pdfUrl} download={title + '.pdf'}>{tr('Tải bản PDF', 'Download PDF')}</a>}
  </dialog>
}
