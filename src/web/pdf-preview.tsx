/// <reference types="vite/client" />

import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export default function PdfPreview({ url, tr }: { url: string; tr: (vi: string, en: string) => string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [page, setPage] = useState(1)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let active = true
    const task = getDocument({ url, useWasm: false })
    void task.promise.then(doc => { if (active) setPdf(doc) }, () => { if (active) setLoadError(true) })
    return () => {
      active = false
      void task.destroy().catch(() => {})
    }
  }, [url])

  const failed = tr('Chưa hiển thị được trang PDF. Cậu có thể tải bản PDF hoặc mở Google Docs.',
    'This PDF page could not be displayed. Download the PDF or open Google Docs.')
  if (loadError) return <p className="notice error" role="alert">{failed}</p>
  if (!pdf) return <p role="status">{tr('Đang đọc bản PDF…', 'Reading PDF…')}</p>

  return <div className="google-pdf-preview">
    <div className="google-pdf-navigation">
      {pdf.numPages > 1 && <button className="button subtle" type="button" disabled={page === 1}
        onClick={() => setPage(current => current - 1)}>{tr('Trang trước', 'Previous page')}</button>}
      <span role="status">{tr(`Trang ${page} / ${pdf.numPages}`, `Page ${page} / ${pdf.numPages}`)}</span>
      {pdf.numPages > 1 && <button className="button subtle" type="button" disabled={page === pdf.numPages}
        onClick={() => setPage(current => current + 1)}>{tr('Trang sau', 'Next page')}</button>}
    </div>
    <PdfPage key={page} pdf={pdf} number={page} label={tr(`Bản in trang ${page}`, `Print layout page ${page}`)}
      loading={tr('Đang hiển thị trang…', 'Rendering page…')} failed={failed}/>
  </div>
}

function PdfPage({ pdf, number, label, loading, failed }: {
  pdf: PDFDocumentProxy; number: number; label: string; loading: string; failed: string
}) {
  const surface = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const canvas = surface.current!
    let active = true
    let task: RenderTask | undefined
    async function render() {
      const page = await pdf.getPage(number)
      if (!active) return
      const natural = page.getViewport({ scale: 1 })
      const scale = Math.min(2, 2200 / Math.max(natural.width, natural.height))
      const viewport = page.getViewport({ scale })
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      task = page.render({ canvas, viewport })
      await task.promise
      if (active) setStatus('ready')
    }
    void render().catch(() => { if (active) setStatus('error') })
    return () => {
      active = false
      task?.cancel()
    }
  }, [pdf, number])

  return <div className="google-pdf-page">
    {status === 'loading' && <p role="status">{loading}</p>}
    {status === 'error' && <p className="notice error" role="alert">{failed}</p>}
    <canvas ref={surface} hidden={status !== 'ready'} role="img" aria-label={label}/>
  </div>
}
