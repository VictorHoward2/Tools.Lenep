import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft, ArrowUpRight, Check, ChevronRight, CircleHelp, Clock3, Cloud, Copy, CreditCard, FileSpreadsheet,
  FileText, FolderOpen, Grid2X2, Highlighter, Link2, LoaderCircle, Pencil, Plus, Redo2, Save, Settings2,
  Sparkles, Trash2, Undo2, Unlink,
} from 'lucide-react'
import './style.css'
import type { Block, DocumentPageLayout, DocumentPageText, Occurrence, PreviewRow, Range, Selection } from '../core/docs.ts'
import { DocPaperContent } from './doc-render.tsx'
import { GoogleDocumentPreview } from './google-document-preview.tsx'
import { PageSetupControl, PageSetupSummary } from './page-setup.tsx'
import type { PageSetup } from '../core/page-setup.ts'
import { maxOccurrences } from '../core/docs.ts'
import { defaultField } from '../core/fields.ts'
import type { FieldDraft, FieldInput, FieldOutput, FieldType } from '../core/fields.ts'
import type { Language } from '../core/words.ts'
import { scanMarks } from './auto-mark.ts'
import type { Suggestion } from './auto-mark.ts'
import { AutoMarkPanel } from './auto-mark-panel.tsx'
import type { MarkChoice } from './auto-mark-panel.tsx'
import { BatchPanel } from './batch-panel.tsx'
import { AdminPanel } from './admin-panel.tsx'
import { BillingPanel } from './billing-panel.tsx'
import { api, ApiError, download } from './api.ts'
import { FieldEditor, sourceLabel, typeOptions } from './field-editor.tsx'
import { FieldHelp } from './field-help.tsx'
import { dateInputFormats, parseDateInput } from './date-input-format.ts'
import type { DateInputOrder } from './date-input-format.ts'
import { DateValueInput } from './date-value-input.tsx'
import { googleFileId } from '../core/google-file-id.ts'
import { inspectMark, matchingMarks, overlaps } from './mark-selection.ts'
import { suggestField } from './mark-suggestion.ts'
import { MarkSearch, MatchText, TapMark } from './mark-tools.tsx'
import { pick } from './picker.ts'
import { AccountPanel, AuthPanel, docsUrl, History, JobPanel, Library } from './portal.tsx'
import type { Job, LibraryDoc, Session } from './portal.tsx'
import { PublicPages } from './public-pages.tsx'
import { canonicalPathFor, matchPublicPath, PUBLIC_META } from './public-routes.ts'
import type { PublicPath } from './public-routes.ts'
import { Brand } from './brand-mark.tsx'

type Region = Selection & { id: string; fieldId: string }
type Field = Occurrence & Region
type Tab = {
  id: string; title: string; path: string; page?: DocumentPageLayout; pageBreaks?: number[]; blocks: Block[]
  header?: DocumentPageText; footer?: DocumentPageText
}
type Draft = {
  id: string; today: string; time_zone: string; inputs: [string, FieldInput][]
  mark_data: { revisionId: string; selections: Region[]; fields: FieldDraft[] } | null
}
type Doc = {
  id: string; title: string; displayName?: string; revisionId: string; editable: boolean; copyable: boolean; series: string
  version?: string; tabs: Tab[]; fields: Field[]; definitions: FieldDraft[]; draft: Draft
  missing: { id: string; name: string; fieldId?: string }[]
}
type SaveStatus = { previewId: string; draftId: string; job: Job }
type Preview = { id: string; rows: PreviewRow[]; operationKey: string; today: string; hasBlank: boolean; copyOnly: boolean; outputs: FieldOutput[];
  pages?: Array<PageSetup & { path: string }> }
type Edit = { regions: Region[]; fields: FieldDraft[] }
type View = 'workspace' | 'library' | 'history' | 'account' | 'batches' | 'billing' | 'admin'
type Pane = 'document' | 'fields'
const emptyEdit: Edit = { regions: [], fields: [] }
const lineBreak = /[\r\n\v\f\u0085\u2028\u2029]/

function point(node: Node, offset: number) {
  const element = node instanceof Element ? node : node.parentElement
  const block = element?.closest<HTMLElement>('[data-block]')
  if (!block) return null
  const range = document.createRange()
  range.selectNodeContents(block)
  range.setEnd(node, offset)
  return { index: Number(block.dataset.docStart) + range.toString().length, block }
}

function PageGridBackground() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    const el = ref.current
    if (!el || !media.matches) return
    let raf = 0
    let x = -200
    let y = -200
    const flush = () => {
      raf = 0
      el.style.setProperty('--pg-x', `${x}px`)
      el.style.setProperty('--pg-y', `${y}px`)
      el.style.setProperty('--pg-cell-x', `${Math.floor(x / 32) * 32}px`)
      el.style.setProperty('--pg-cell-y', `${Math.floor(y / 32) * 32}px`)
      el.style.setProperty('--pg-active', '1')
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      x = event.clientX
      y = event.clientY
      if (!raf) raf = window.requestAnimationFrame(flush)
    }
    const onLeave = () => {
      if (raf) { window.cancelAnimationFrame(raf); raf = 0 }
      el.style.setProperty('--pg-active', '0')
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [])
  return <div ref={ref} className="page-bg-grid" aria-hidden="true"/>
}

function App() {
  const [lang, setLang] = useState<Language>(() => localStorage.getItem('lenep.language') === 'en' ? 'en' : 'vi')
  const tr = (vi: string, en: string) => lang === 'en' ? en : vi
  const [zone, setZone] = useState(() => localStorage.getItem('lenep.zone') ||
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok')
  const [session, setSession] = useState<Session>()
  const billingReturn = new URLSearchParams(location.search).get('billing') ?? ''
  const oauthFailed = new URLSearchParams(location.search).get('oauth') === 'failed'
  const adminRoute = location.pathname === '/admin'
  const [publicPath, setPublicPath] = useState<PublicPath | null>(() => matchPublicPath(location.pathname))
  const [lastPublicPath, setLastPublicPath] = useState<PublicPath>('/')
  const [authIntent, setAuthIntent] = useState<'login' | 'register'>(() =>
    new URLSearchParams(location.search).get('mode') === 'register' ? 'register' : 'login')
  const [view, setView] = useState<View>(() => adminRoute ? 'admin' : billingReturn ? 'billing' : 'workspace')
  const [viewStack, setViewStack] = useState<View[]>([])
  const [doc, setDoc] = useState<Doc>()
  const [library, setLibrary] = useState<LibraryDoc[]>([])
  const [history, setHistory] = useState<Job[]>([])
  const [url, setUrl] = useState('')
  const [batchFile, setBatchFile] = useState('')
  const [autoMarks, setAutoMarks] = useState<Suggestion[]>()
  const [showDocChooser, setShowDocChooser] = useState(false)
  const [pickerExpected, setPickerExpected] = useState('')
  const [importSource, setImportSource] = useState('')
  const [tabId, setTab] = useState('')
  const [pageSetups, setPageSetups] = useState<Partial<Record<string, PageSetup>>>({})
  const [edit, setEdit] = useState<Edit>(emptyEdit)
  const undo = useRef<Edit[]>([])
  const redo = useRef<Edit[]>([])
  const [editing, setEditing] = useState(true)
  const [pane, setPane] = useState<Pane>('document')
  const [selection, setSelection] = useState<{ range: Range; text: string; suggestion: ReturnType<typeof suggestField> }>()
  const [selectionError, setSelectionError] = useState('')
  const [touchMode, setTouchMode] = useState(false)
  const [touchBlock, setTouchBlock] = useState<Block>()
  const [additional, setAdditional] = useState<number[]>([])
  const [visibleMatches, setVisibleMatches] = useState(12)
  const [adding, setAdding] = useState('')
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<FieldType>('string')
  const [adjusting, setAdjusting] = useState('')
  const [active, setActive] = useState('')
  const [inspect, setInspect] = useState('')
  const [inputs, setInputs] = useState<Record<string, FieldInput>>({})
  const [dateInputOrder, setDateInputOrder] = useState<DateInputOrder>(() =>
    localStorage.getItem('lenep.dateInputOrder') === 'mdy' ? 'mdy' : 'dmy')
  const [dateTexts, setDateTexts] = useState<Partial<Record<string, string>>>({})
  const [preview, setPreview] = useState<Preview>()
  const [showUnchanged, setShowUnchanged] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>()
  const [submittingSave, setSubmittingSave] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [libraryResult, setLibraryResult] = useState<Job>()
  const [historyJobId, setHistoryJobId] = useState<string>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState<{ id: string; message: string }>()
  const [notice, setNotice] = useState('')
  const [mode, setMode] = useState<'copy' | 'existing'>('copy')
  const [title, setTitle] = useState('')
  const [folder, setFolder] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const resetRequested = new URLSearchParams(location.hash.slice(1)).has('reset')
  const [dirty, setDirty] = useState(false)
  const [draftSaved, setDraftSaved] = useState(false)
  const drafts = useRef<Promise<unknown>>(Promise.resolve())
  const markingContent = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const workspaceSteps = useRef<HTMLOListElement>(null)
  const previewStatus = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api<Session>('session', lang).then(async current => {
      setSession(current)
      if (current.user && !resetRequested && !billingReturn && !adminRoute && !oauthFailed && publicPath === '/dang-nhap') {
        window.history.replaceState(null, '', '/')
        setPublicPath('/')
      }
      if (current.user && current.account && !resetRequested && !billingReturn && !adminRoute &&
          !oauthFailed && (!publicPath || publicPath === '/' || publicPath === '/dang-nhap')) {
        await openLibrary()
      }
    }).catch((problem: Error) => setError(problem.message))
    if (oauthFailed) {
      setPublicPath('/dang-nhap')
      setError(tr('Chưa hoàn tất OAuth Google. Hãy thử lại.', 'Google OAuth could not be completed. Please try again.'))
      window.history.replaceState(null, '', '/dang-nhap')
    }
  }, [])
  useEffect(() => {
    function onPopState() {
      const nextPublicPath = matchPublicPath(location.pathname)
      const params = new URLSearchParams(location.search)
      setPublicPath(nextPublicPath)
      setAuthIntent(params.get('mode') === 'register' ? 'register' : 'login')
      if (nextPublicPath !== null && !params.get('billing')) {
        setView('workspace')
        setViewStack([])
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])
  useEffect(() => { document.documentElement.lang = lang; localStorage.setItem('lenep.language', lang) }, [lang])
  useEffect(() => { localStorage.setItem('lenep.zone', zone) }, [zone])
  useEffect(() => { localStorage.setItem('lenep.dateInputOrder', dateInputOrder) }, [dateInputOrder])

  const showPublic = !resetRequested && !billingReturn && !adminRoute && !oauthFailed &&
    publicPath !== null && publicPath !== '/dang-nhap' && (publicPath !== '/' || !session?.user)

  useEffect(() => {
    const meta = publicPath && (showPublic || publicPath === '/dang-nhap') ? PUBLIC_META[publicPath] : null
    document.title = meta ? (lang === 'en' ? meta.titleEn : meta.titleVi) :
      (lang === 'en' ? 'LENEP · Open Google Docs' : 'LENEP · Mở Google Docs')
    const desc = document.querySelector('meta[name="description"]')
    if (desc && meta) desc.setAttribute('content', lang === 'en' ? meta.descriptionEn : meta.descriptionVi)
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (canonical && publicPath && showPublic) {
      canonical.href = new URL(canonicalPathFor(publicPath), location.origin).href
    }
  }, [lang, publicPath, showPublic])

  function navigatePublic(target: PublicPath, mode?: 'login' | 'register') {
    if (target === '/dang-nhap' && showPublic && publicPath) {
      setLastPublicPath(publicPath)
    }
    setView('workspace')
    setViewStack([])
    const nextUrl = target === '/dang-nhap' && mode === 'register' ? '/dang-nhap?mode=register' : target
    if (location.pathname + location.search !== nextUrl) {
      window.history.pushState(null, '', nextUrl)
    }
    setPublicPath(target)
    if (mode) setAuthIntent(mode)
    setError('')
    setNotice('')
    window.scrollTo({ top: 0 })
  }

  function enterApp() {
    if (location.pathname !== '/') window.history.pushState(null, '', '/')
    setPublicPath('/')
    if (session?.user && session.account && !doc && view === 'workspace') void openLibrary().catch(problem)
    else window.scrollTo({ top: 0 })
  }

  async function refreshSession() { setSession(await api<Session>('session', lang)) }

  const tab = doc?.tabs.find(item => item.id === tabId)
  const occupied = useMemo(() => edit.regions.filter(region => region.id !== adjusting).map(region => region.range),
    [edit.regions, adjusting])
  const repeated = useMemo(() => tab && selection && !adjusting
    ? matchingMarks(tab.blocks, selection.text, [...occupied, selection.range]) : [],
  [tab, selection, occupied, adjusting])
  const regions = editing ? edit.regions : doc?.fields ?? []
  const activeField = edit.fields.find(field => field.id === inspect) ?? edit.fields[0]
  const stage = preview ? 'preview' : doc ? (editing ? 'mark' : 'fill') : 'choose'
  const invalidInput = Object.entries(inputs).some(([field, item]) => item.intent === 'set' &&
    (lineBreak.test(item.value) || invalidDateInput(field)))

  function invalidDateInput(field: string) {
    const input = inputs[field]
    return !!dateTexts[field]?.trim() && input?.intent === 'set' && !input.value
  }

  function problem(failure: unknown) {
    const err = failure as ApiError
    if (err.fieldId) setFieldError({ id: err.fieldId, message: err.message })
    else setError(err.message)
  }

  function task(label: string, run: () => Promise<void>) {
    setBusy(label); setError(''); setFieldError(undefined)
    void run().catch(problem).finally(() => setBusy(''))
  }

  function saveDraft() {
    if (!doc || !dirty) return drafts.current.catch(() => {})
    const mark = editing && doc.editable ? { revisionId: doc.revisionId, selections: edit.regions, fields: edit.fields } : undefined
    const request = { id: doc.id, draftId: doc.draft.id, version: doc.version ?? null, mark, inputs: Object.entries(inputs) }
    drafts.current = drafts.current.catch(() => {}).then(() => api('draft', lang, request))
    return drafts.current
  }

  useEffect(() => {
    if (!dirty || !doc || busy) return
    let current = true
    const timer = window.setTimeout(() => {
      void saveDraft().then(() => {
        if (current) { setDirty(false); setDraftSaved(true) }
      }).catch(failure => { if (current) problem(failure) })
    }, 500)
    return () => { current = false; window.clearTimeout(timer) }
  }, [busy, dirty, doc, edit, editing, inputs, lang])

  const previewJob = saveStatus?.previewId === preview?.id ? saveStatus?.job : undefined
  const historyJob = history.find(item => item.id === historyJobId)
  const activeSaveId = saveStatus?.job.active ? saveStatus.job.id : undefined
  const activeHistoryId = view === 'history' && historyJob?.active ? historyJob.id : undefined

  function updateJob(updated: Job) {
    setSaveStatus(current => current?.job.id === updated.id ? { ...current, job: updated } : current)
    setHistory(current => current.map(existing => existing.id === updated.id ?
      { ...updated, source: existing.source, series: existing.series } : existing))
  }

  useEffect(() => {
    const ids = [...new Set([activeSaveId, activeHistoryId])].filter(Boolean)
    if (!ids.length) return
    let watching = true
    let polling = false
    const timer = window.setInterval(async () => {
      if (polling) return
      polling = true
      const results = await Promise.allSettled(ids.map(id => api<Job>('save/' + id, lang)))
      if (watching) for (const result of results) {
        if (result.status === 'fulfilled') updateJob(result.value)
      }
      polling = false
    }, 1300)
    return () => { watching = false; window.clearInterval(timer) }
  }, [activeSaveId, activeHistoryId, lang])

  async function showLibraryResult(item: Job) {
    setLibraryResult(item); setDoc(undefined); setDirty(false); setPreview(undefined); setSaveStatus(undefined); setNotice('')
    await openLibrary()
  }

  useEffect(() => {
    if (submittingSave) previewStatus.current?.scrollIntoView({ block: 'nearest' })
  }, [submittingSave])

  const completeSave = useEffectEvent((job: Job) => {
    if (view === 'workspace' && !showDocChooser && saveStatus?.draftId === doc?.draft.id && job.state === 'done') {
      void showLibraryResult(job).catch(problem)
    }
  })
  useEffect(() => {
    if (view !== 'workspace' || showDocChooser || saveStatus?.draftId !== doc?.draft.id || previewJob?.state !== 'done') return
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900
    const timer = window.setTimeout(() => completeSave(previewJob), delay)
    return () => window.clearTimeout(timer)
  }, [doc?.draft.id, previewJob, saveStatus?.draftId, showDocChooser, view])

  async function openLibrary() {
    if (view !== 'library') setViewStack(stack => [...stack.slice(-9), view])
    setView('library')
    window.scrollTo({ top: 0 })
    setLibrary(await api<LibraryDoc[]>('documents', lang))
  }

  function install(item: Doc) {
    if (item.id !== doc?.id) setPageSetups({})
    setDoc(item); setTab(item.tabs[0]?.id ?? ''); setValuesFromDraft(item)
    const savedMark = item.draft.mark_data?.revisionId === item.revisionId ? item.draft.mark_data : null
    const next = savedMark ? { regions: savedMark.selections, fields: savedMark.fields } :
      { regions: item.fields, fields: item.definitions }
    setEdit(next); setInspect(next.fields[0]?.id ?? '')
    const shouldMark = !!savedMark || !item.version || !!item.missing.length
    setEditing(shouldMark); setPane(shouldMark && item.editable ? 'document' : 'fields')
    setAutoMarks(undefined); cancelSelection(); setTouchMode(false); setAdding(''); setActive('')
    setPreview(undefined); setSaveStatus(undefined); setSaveError(''); setLibraryResult(undefined)
    setDirty(false); setDraftSaved(false); setMode('copy'); setTitle('')
    setShowDocChooser(false)
    if (view !== 'workspace') setViewStack(stack => [...stack.slice(-9), view])
    setFolder(''); setUrl(docsUrl(item.id)); setPickerExpected(''); setImportSource(''); setView('workspace')
    undo.current = []; redo.current = []
    window.scrollTo({ top: 0 })
  }
  function setValuesFromDraft(item: Doc) {
    setInputs(Object.fromEntries(item.draft.inputs))
    setDateTexts({})
  }

  async function open(value: string, { promptForAccess, ...options }: {
    picker?: boolean; draftId?: string; newDraft?: boolean; promptForAccess?: boolean
  } = {}) {
    await saveDraft()
    setImportSource('')
    try {
      const item = await api<Doc>('open', lang, { url: value.trim(), timeZone: zone, ...options })
      setNotice('')
      install(item)
    } catch (failure) {
      if (failure instanceof ApiError && failure.reason === 'drive_import_supported') {
        setImportSource(value.trim())
        setPickerExpected('')
        setShowDocChooser(true)
        setView('workspace')
        return
      }
      if (failure instanceof ApiError && failure.reason === 'picker_required') {
        const id = googleFileId(value)
        if (id) {
          setPickerExpected(id)
          setUrl(value)
          setShowDocChooser(true)
          setView('workspace')
          if (promptForAccess) await pickLinkedDocument(value, id)
          return
        }
      }
      throw failure
    }
  }

  function go(target: View, selectedHistoryId?: string, pushHistory = true) {
    if (!session?.user && target !== 'workspace' && target !== 'billing') return
    task(tr('Đang mở', 'Opening'), async () => {
      await saveDraft()
      if (target === 'library') {
        if (!pushHistory) setViewStack(stack => stack.slice(0, -1))
        else if (view !== 'library') setViewStack(stack => [...stack.slice(-9), view])
        setView('library')
        window.scrollTo({ top: 0 })
        setLibrary(await api<LibraryDoc[]>('documents', lang))
        return
      }
      if (target !== view) {
        if (pushHistory) setViewStack(stack => [...stack.slice(-9), view])
        else setViewStack(stack => stack.slice(0, -1))
      }
      setView(target)
      window.scrollTo({ top: 0 })
      if (target === 'history') {
        setHistoryJobId(selectedHistoryId)
        setHistory(await api<Job[]>('history', lang))
      }
      if (target === 'account') await refreshSession()
    })
  }

  function goBack() {
    const previous = viewStack[viewStack.length - 1]
    if (!previous) return
    go(previous, undefined, false)
  }

  function changeEdit(next: Edit) {
    undo.current = [...undo.current.slice(-49), edit]; redo.current = []
    setEdit(next); setDirty(true); setNotice('')
  }

  function moveHistory(direction: 'undo' | 'redo') {
    const from = direction === 'undo' ? undo : redo
    const to = direction === 'undo' ? redo : undo
    const next = from.current.pop()
    if (!next) return
    to.current.push(edit); setEdit(next); setDirty(true); setNotice('')
  }

  const capture = useEffectEvent(() => {
    const chosen = window.getSelection()
    const documentPane = paper.current
    if (!tab || !documentPane || !chosen || chosen.isCollapsed || !chosen.rangeCount) return
    const raw = chosen.getRangeAt(0)
    const startsInDocument = documentPane.contains(raw.startContainer)
    const endsInDocument = documentPane.contains(raw.endContainer)
    if (!startsInDocument && !endsInDocument && !raw.intersectsNode(documentPane)) return
    const start = startsInDocument ? point(raw.startContainer, raw.startOffset) : null
    const end = endsInDocument ? point(raw.endContainer, raw.endOffset) : null
    if (!start?.block || start.block !== end?.block || start.block.dataset.selectable !== 'true') {
      setSelection(undefined)
      setSelectionError(tr('Hãy chọn chữ trong cùng đoạn, mục danh sách hoặc ô đơn giản.', 'Select text in one paragraph, list item or simple cell.'))
      return
    }
    const block = tab.blocks.find(item => item.id === start.block.dataset.block)
    if (!block) return
    const endIndex = start.index + raw.toString().replace(/\n$/, '').length
    proposeRange(block, { tabId: tab.id, startIndex: start.index, endIndex })
  })

  useEffect(() => {
    if (view !== 'workspace' || !editing || !doc?.editable || preview || touchMode) return
    let timer: number | undefined
    let pointer: number | undefined
    let changedWhilePressed = false
    function scheduleCapture() {
      window.clearTimeout(timer)
      timer = window.setTimeout(capture, 110)
    }
    function selectionChanged() {
      if (pointer === undefined) scheduleCapture()
      else changedWhilePressed = true
    }
    function beginSelection(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return
      pointer = event.pointerId
      changedWhilePressed = false
      window.clearTimeout(timer)
      if (event.target instanceof Node && paper.current?.contains(event.target)) setSelectionError('')
    }
    function endSelection(event: PointerEvent) {
      if (event.pointerId !== pointer) return
      pointer = undefined
      if (changedWhilePressed) scheduleCapture()
      changedWhilePressed = false
    }
    function resetPointer() {
      pointer = undefined
      changedWhilePressed = false
      window.clearTimeout(timer)
    }
    document.addEventListener('selectionchange', selectionChanged)
    window.addEventListener('pointerdown', beginSelection, true)
    window.addEventListener('pointerup', endSelection, true)
    window.addEventListener('pointercancel', endSelection, true)
    window.addEventListener('blur', resetPointer)
    return () => {
      document.removeEventListener('selectionchange', selectionChanged)
      window.removeEventListener('pointerdown', beginSelection, true)
      window.removeEventListener('pointerup', endSelection, true)
      window.removeEventListener('pointercancel', endSelection, true)
      window.removeEventListener('blur', resetPointer)
      resetPointer()
    }
  }, [view, editing, doc?.id, doc?.editable, preview, tabId, touchMode])

  useEffect(() => {
    if (!fieldError || editing || view !== 'workspace') return
    setPane('fields')
    const frame = requestAnimationFrame(() => {
      markingContent.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [fieldError, editing, view])

  function typeLabel(type: FieldType) {
    const [, vi, en] = typeOptions.find(([value]) => value === type)!
    return tr(vi, en)
  }

  function scrollMarkingToTop() {
    if (markingContent.current) markingContent.current.scrollTop = 0
  }

  function inspectField(id: string) {
    setInspect(id)
    scrollMarkingToTop()
  }

  function showPane(next: Pane) {
    setPane(next)
    requestAnimationFrame(() => workspaceSteps.current?.scrollIntoView({ block: 'start' }))
  }

  function clearProposal() {
    setSelection(undefined); setSelectionError(''); setAdditional([]); setTouchBlock(undefined)
    window.getSelection()?.removeAllRanges()
  }

  function cancelSelection() {
    clearProposal()
    setAdjusting('')
  }

  function proposeRange(block: Block, range: Range) {
    const candidate = inspectMark(block, range)
    if (!candidate || occupied.some(other => overlaps(range, other))) {
      setSelection(undefined); setAdditional([])
      setSelectionError(candidate
        ? tr('Vùng chọn chồng lên vị trí đã đánh dấu.', 'This selection overlaps a marked occurrence.')
        : tr('Hãy chọn nguyên ký tự trong một vùng văn bản được hỗ trợ.', 'Select complete characters within a supported text range.'))
      return false
    }
    setSelectionError('')
    setAutoMarks(undefined)
    if (selection?.range.tabId === range.tabId && selection.range.startIndex === range.startIndex &&
      selection.range.endIndex === range.endIndex) return true
    const suggestion = suggestField(candidate.text, candidate.before, typeLabel, edit.fields.map(field => field.name))
    setSelection({ range, text: candidate.text, suggestion })
    setAdditional([]); setVisibleMatches(12)
    setAdding(''); setNewName(suggestion.name); setNewType(suggestion.data.type)
    scrollMarkingToTop()
    return true
  }

  function suggestRegions() {
    if (!tab) return
    if (edit.regions.some(region => region.range.tabId !== tab.id)) {
      setSelectionError(tr('Hãy quét tab đang chứa các vùng đã đánh dấu.', 'Scan the tab that contains the marked occurrences.'))
      return
    }
    cancelSelection(); setTouchMode(false); setAutoMarks(scanMarks(tab.blocks, occupied, edit.fields))
    scrollMarkingToTop(); showPane('fields')
  }

  function applyRegions(choices: MarkChoice[]) {
    if (!doc || !tab || edit.regions.length + choices.length > maxOccurrences) return
    if (choices.some(({ suggestion }) => edit.regions.some(region =>
      region.range.tabId !== suggestion.range.tabId || overlaps(region.range, suggestion.range)))) {
      setSelectionError(tr('Các vùng đã thay đổi. Hãy quét lại.', 'Marked regions changed. Scan again.'))
      return
    }
    task(tr('Đang xác minh tài liệu', 'Checking document revision'), async () => {
      await api('premium/mark-check', lang, { id: doc.id, revision: doc.revisionId })
      const fields = [...edit.fields], regions = [...edit.regions]
      const groups = new Map<string, FieldDraft>()
      for (const { suggestion, fieldId, name, type, dateFormat, locale } of choices) {
        const group = fieldId === 'group' ? suggestion.group : undefined
        let field = group ? groups.get(group) : fields.find(item => item.id === fieldId)
        if (!field) {
          let code = suggestion.code
          if (!/^[A-Za-z_]/.test(code)) code = 'field_' + code
          code = code.slice(0, 32)
          const base = code
          let suffix = 2
          while (fields.some(item => item.code === code)) code = base.slice(0, 27) + '_' + suffix++
          field = {
            ...defaultField(crypto.randomUUID(), name.trim() || suggestion.name, code),
            ...(type === suggestion.data.type ? suggestion.data : { type }),
            ...(type === 'date' && dateFormat ? { dateFormat } : {}),
            ...(locale ? { locale } : {}),
          }
          fields.push(field)
          if (group) groups.set(group, field)
        }
        regions.push({ id: crypto.randomUUID(), field: field.name, fieldId: field.id, range: suggestion.range })
      }
      changeEdit({ fields, regions })
      setAutoMarks(undefined)
      inspectField(regions.at(-1)!.fieldId)
    })
  }

  function openBatches(file = '') {
    setBatchFile(file)
    go('batches')
  }

  function nextCode() {
    const taken = new Set(edit.fields.map(field => field.code))
    let index = 1
    while (taken.has('field' + index)) index++
    return 'field' + index
  }

  function addRegion(event: FormEvent) {
    event.preventDefault()
    if (!selection) return
    if (edit.regions.some(region => region.id !== adjusting && region.range.tabId !== selection.range.tabId)) {
      setSelectionError(tr('Các vùng của cùng một mẫu phải nằm trong một tab.', 'All marked text in a template must be in one tab.')); return
    }
    const adjusted = edit.regions.find(region => region.id === adjusting)
    const detected = selection.suggestion.data
    const name = newName.trim() || selection.suggestion.name
    const ranges = [selection.range, ...repeated.filter(match => additional.includes(match.range.startIndex)).map(match => match.range)]
    if (!adjusted && edit.regions.length + ranges.length > maxOccurrences) {
      setSelectionError(tr('Mỗi mẫu chỉ hỗ trợ tối đa 80 vị trí. Bỏ chọn bớt vị trí để tiếp tục.',
        'A template supports up to 80 occurrences. Deselect some locations to continue.'))
      return
    }
    const field = adjusted ? edit.fields.find(item => item.id === adjusted.fieldId) : adding ?
      edit.fields.find(item => item.id === adding) : {
        ...defaultField(crypto.randomUUID(), name, nextCode()),
        ...(newType === detected.type ? detected : { type: newType }),
      }
    if (!field) return
    const added = ranges.map(range => ({ id: adjusted?.id ?? crypto.randomUUID(), fieldId: field.id, field: field.name, range }))
    changeEdit({
      regions: adjusted ? edit.regions.map(old => old.id === adjusted.id ? added[0] : old) : [...edit.regions, ...added],
      fields: edit.fields.some(old => old.id === field.id) ? edit.fields : [...edit.fields, field],
    })
    setActive(added[0].id); inspectField(field.id); setPane('fields'); setAdding(''); setNewName('')
    cancelSelection()
  }

  function focus(region: Region) {
    setTab(region.range.tabId); setActive(region.id); inspectField(region.fieldId); setPane('document')
    requestAnimationFrame(() => {
      paper.current?.querySelector<HTMLElement>('[data-start="' + region.range.startIndex + '"]')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }

  function deleteField(fieldId: string) {
    const fields = edit.fields.filter(field => field.id !== fieldId)
    changeEdit({ fields, regions: edit.regions.filter(region => region.fieldId !== fieldId) })
    if (edit.regions.some(region => region.id === active && region.fieldId === fieldId)) setActive('')
    if (activeField?.id === fieldId) setInspect(fields[0]?.id ?? '')
  }

  function deleteRegion(target: Region) {
    const regions = edit.regions.filter(region => region.id !== target.id)
    if (!regions.some(region => region.fieldId === target.fieldId)) {
      deleteField(target.fieldId)
      return
    }
    changeEdit({ regions, fields: edit.fields })
    if (active === target.id) setActive('')
  }

  function unlink(target: Region) {
    const parent = edit.fields.find(field => field.id === target.fieldId)!
    const child = { ...parent, id: crypto.randomUUID(), code: nextCode(), name: parent.name + tr(' (riêng)', ' (separate)') }
    changeEdit({ regions: edit.regions.map(item => item.id === target.id ? { ...item, fieldId: child.id, field: child.name } : item),
      fields: [...edit.fields, child] })
    inspectField(child.id)
  }

  function fieldEdit(next: FieldDraft) {
    const original = edit.fields.find(field => field.id === next.id)!
    changeEdit({
      regions: edit.regions.map(item => item.fieldId === next.id ? { ...item, field: next.name } : item),
      fields: edit.fields.map(field => {
        const current = field.id === next.id ? next : field
        if (current.source.kind !== 'formula' || original.code === next.code ||
            !/^[A-Za-z_][A-Za-z_0-9]*$/.test(original.code) || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(next.code)) return current
        return { ...current, source: { kind: 'formula', expression: current.source.expression.replace(
          /[A-Za-z_][A-Za-z_0-9]*/g, (token, offset: number, value: string) =>
            token === original.code && !value.slice(offset + token.length).trimStart().startsWith('(') ? next.code : token,
        ) } }
      }),
    })
  }

  function setInput(field: string, value: FieldInput, dateText?: string) {
    setInputs(current => ({ ...current, [field]: value })); setDirty(true); setNotice('')
    setDateTexts(current => {
      if (dateText === undefined && current[field] === undefined) return current
      const next = { ...current }
      if (dateText === undefined) delete next[field]
      else next[field] = dateText
      return next
    })
    if (fieldError?.id === field) setFieldError(undefined)
  }

  function changeDateInputOrder(order: DateInputOrder) {
    // Already valid values keep their ISO date. Unparsed text can be completed in the new order.
    const pending: Partial<Record<string, string>> = {}
    for (const [field, text] of Object.entries(dateTexts)) {
      if (!text || !invalidDateInput(field)) continue
      const value = parseDateInput(text, order)
      if (value) setInput(field, { intent: 'set', value })
      else pending[field] = text
    }
    setDateTexts(pending)
    setDateInputOrder(order)
  }

  function showPreview(copyOnly = false) {
    if (!doc) return
    task(tr('Đang tạo bản xem trước', 'Preparing preview'), async () => {
      await saveDraft()
      const pages = doc.tabs.flatMap(({ id, path }) => pageSetups[id] ? [{ ...pageSetups[id], path }] : [])
      const data = await api<Preview>('preview', lang, {
        id: doc.id, draftId: doc.draft.id, inputs: Object.entries(inputs), copyOnly, pages, revisionId: doc.revisionId,
      })
      setPreview(data); setSaveError(''); setShowUnchanged(false); setShowDocChooser(false); setNotice('')
      setMode(!doc.copyable && doc.editable && !data.hasBlank && !data.copyOnly ? 'existing' : 'copy')
      window.scrollTo({ top: 0 })
    })
  }

  function downloadPdf(path: string, fallback: string) {
    task(tr('Đang xuất PDF', 'Exporting PDF'), () => download(path, lang, fallback))
  }

  function testLogin() {
    task(tr('Đang kết nối tài khoản thử', 'Connecting the test account'), async () => {
      await api('connect/test', lang, {})
      await refreshSession()
      if (publicPath === '/dang-nhap') {
        window.history.replaceState(null, '', '/')
        setPublicPath('/')
      }
      setNotice(tr('Đã kết nối Google Drive thử', 'Test Google Drive connected'))
    })
  }

  function authSubmit(path: string, body: unknown) {
    task(tr('Đang xử lý tài khoản', 'Updating account'), async () => {
      await api(path, lang, body)
      if (path.endsWith('/forgot')) setNotice(tr(
        'Nếu email tồn tại, liên kết khôi phục sẽ được gửi. Hãy kiểm tra thêm mục Thư rác / Spam nếu chưa thấy thư.',
        'If the address exists, a reset link will be sent. Check your Spam / Junk folder if you do not see it.',
      ))
      if (path.endsWith('/reset')) {
        window.history.replaceState(null, '', location.pathname)
        location.reload()
        return
      }
      await refreshSession()
      if (!path.endsWith('/forgot') && publicPath === '/dang-nhap') {
        window.history.replaceState(null, '', '/')
        setPublicPath('/')
      }
    })
  }

  async function pickLinkedDocument(link: string, expected: string) {
    setBusy(tr('Đang mở Google Picker', 'Opening Google Picker'))
    const id = await pick(await api('picker', lang, {}), 'document', lang, expected)
    if (!id) return
    if (id !== expected) throw new Error(tr('Hãy chọn đúng tệp đã dán.', 'Select the same file you pasted.'))
    setBusy(tr('Đang mở tài liệu', 'Opening document'))
    await open(link, { picker: true })
  }

  function openPicker(folderMode: boolean) {
    task(tr('Đang mở Google Picker', 'Opening Google Picker'), async () => {
      if (!folderMode && pickerExpected) return pickLinkedDocument(url, pickerExpected)
      const id = await pick(await api('picker', lang, {}), folderMode ? 'folder' : 'document', lang)
      if (!id) return
      if (folderMode) { setFolder(id); return }
      await open(id, { picker: true })
    })
  }

  function convertDocument() {
    task(tr('Đang chuyển thành Google Docs', 'Converting to Google Docs'), async () => {
      const { id } = await api<{ id: string }>('documents/import', lang, { url: importSource })
      // Retain the converted ID if the subsequent open needs to be retried.
      setUrl(docsUrl(id))
      await open(id)
      setNotice(tr('Đã tạo bản Google Docs. Dùng nút mở trên Google Docs để đối chiếu cùng bản này.',
        'Google Docs copy created. Open it in Google Docs to compare the same file.'))
    })
  }

  function startSampleDocument() {
    task(tr('Đang mở hợp đồng mẫu', 'Opening sample contract'), async () => {
      const { id } = await api<{ id: string }>('documents/sample', lang, {})
      setUrl(docsUrl(id))
      await open(id)
    })
  }

  function reuse(item: Job) {
    if (!item.source) return
    task(tr('Đang nạp dữ liệu tương thích', 'Loading compatible inputs'), async () => {
      const target = doc && doc.series === item.series ? doc.id : item.source!
      const reused = await api<{ draft: Draft; skipped: string[] }>('history/reuse', lang, { id: item.id, target, timeZone: zone })
      await open(target, { draftId: reused.draft.id })
      setNotice(reused.skipped.length ? tr('Đã bỏ qua các trường đổi kiểu, đổi nguồn hoặc bị xóa: ',
        'Skipped fields with a changed type or source, or deleted fields: ') + reused.skipped.join(', ') :
        tr('Đã nạp lại đầu vào thủ công tương thích.', 'Compatible manual inputs loaded.'))
    })
  }

  function adopt(item: Job) {
    task(tr('Đang mở tài liệu kết quả', 'Opening the output document'), async () => {
      const result = await api<{ id: string }>('history/adopt', lang, { id: item.id })
      setDirty(false)
      await open(result.id, { newDraft: true })
      setHistoryJobId(undefined)
    })
  }

  function resolveSave(item: Job, action: 'resume' | 'void', target?: string) {
    task(tr('Đang cập nhật thao tác', 'Updating operation'), async () => {
      updateJob(await api<Job>('save/' + item.id + '/resolve', lang, { action, target }))
    })
  }

  async function submitSave(current: Preview, draftId: string, outputTitle: string) {
    setSubmittingSave(true); setSaveError('')
    try {
      const job = await api<Job>('save', lang, { runId: current.id, key: current.operationKey, mode,
        title: outputTitle, ...(mode === 'copy' && folder.trim() ? { folder: folder.trim() } : {}),
      })
      setSaveStatus({ previewId: current.id, draftId, job })
    } catch (failure) {
      setSaveError((failure as Error).message)
    } finally { setSubmittingSave(false) }
  }

  const pageTitles: Record<View, string> = {
    workspace: tr('Mở Google Docs', 'Open Google Docs'), library: tr('Thư viện mẫu', 'Template library'),
    history: tr('Lịch sử cập nhật', 'Update history'), batches: tr('Xuất hàng loạt', 'Batch export'), billing: tr('Gói LENEP', 'LENEP plans'), admin: tr('Quản trị LENEP', 'LENEP admin'), account: tr('Tài khoản và kết nối', 'Account and connections'),
  }
  const shortTitles: Record<View, string> = {
    workspace: doc ? tr('Mẫu đang mở', 'Active template') : tr('Mở Docs', 'Open Docs'),
    library: tr('Thư viện', 'Templates'),
    history: tr('Lịch sử', 'History'),
    batches: tr('Xuất lô', 'Batches'),
    billing: tr('Gói LENEP', 'Plans'),
    admin: tr('Quản trị', 'Admin'),
    account: tr('Tài khoản', 'Account'),
  }
  const previousView = viewStack.length ? viewStack[viewStack.length - 1] : undefined
  const brand = <div className="brand"><Brand size={38}/></div>

  if (view === 'admin' && session?.user && !resetRequested) return <>
    <PageGridBackground/>
    <AdminPanel lang={lang} tr={tr} role={session.adminRole}
      logout={async () => { await api('auth/logout', lang, {}); await refreshSession() }}/>
  </>

  if (showPublic && publicPath) return <>
    <PageGridBackground/>
    <PublicPages
      path={publicPath}
      lang={lang}
      setLang={setLang}
      tr={tr}
      signedIn={!!session?.user}
      navigate={path => navigatePublic(path)}
      openAuth={mode => navigatePublic('/dang-nhap', mode)}
      enterApp={enterApp}
      refreshSession={refreshSession}
    />
  </>

  return <>
    <PageGridBackground/>
    <div className="app">
    <aside className="sidebar">
      {brand}
      {session?.user && <div className="rail">
        <button className={'nav ' + (view === 'workspace' ? 'active' : '')} onClick={() => go('workspace')}><Grid2X2 size={18}/>{pageTitles.workspace}</button>
        <button className={'nav ' + (view === 'library' ? 'active' : '')} onClick={() => go('library')}><FolderOpen size={18}/>{pageTitles.library}</button>
        <button className={'nav ' + (view === 'batches' ? 'active' : '')} onClick={() => openBatches()}><FileSpreadsheet size={18}/>{pageTitles.batches}</button>
        <button className={'nav ' + (view === 'history' ? 'active' : '')} onClick={() => go('history')}><Clock3 size={18}/>{pageTitles.history}</button>
      </div>}
      <div className="rail foot">
        {session?.user && <button className={'nav ' + (view === 'billing' ? 'active' : '')} onClick={() => go('billing')}><CreditCard size={18}/>{pageTitles.billing}</button>}
        <button className="nav" onClick={() => navigatePublic(session?.user ? '/huong-dan' : '/')}><FileText size={18}/>{session?.user ? tr('Hướng dẫn & Demo', 'Guide & Demo') : tr('Trang giới thiệu', 'Overview')}</button>
        <button className="nav" onClick={() => setShowHelp(!showHelp)}><CircleHelp size={18}/>{tr('Hướng dẫn nhanh', 'Quick help')}</button>
        {session?.user && <button className={'nav ' + (view === 'account' ? 'active' : '')} onClick={() => go('account')}>
          <Settings2 size={18}/>{tr('Tài khoản', 'Account')}</button>}
        {session?.user && <button type="button" className="connection" onClick={() => go('account')}><span className={session.account ? 'dot online' : 'dot'}/><div><strong>Google Drive</strong>
          <small>{session.account || tr('Chưa kết nối', 'Disconnected')}</small></div></button>}
      </div>
    </aside>
    <main id="workspace">
      <header className="top">
        <div className="mobile-brand">{brand}</div>
        <div className="auth-actions">
          {!session?.user && <button className="button subtle" onClick={() => navigatePublic(lastPublicPath)}>
            <ArrowLeft size={16}/>{lastPublicPath === '/' ? tr('Trang chủ', 'Home') : tr('Quay lại', 'Back')}
          </button>}
          {session?.adminRole && <button className="button subtle" onClick={() => task(tr('Đang mở quản trị', 'Opening admin'), async () => {
            await saveDraft(); location.assign('/admin')
          })}>{tr('Quản trị', 'Admin')}</button>}
          <button className="button subtle" onClick={() => session?.user ? go('billing') : navigatePublic('/bang-gia')}>{tr('Bảng giá', 'Plans')}</button>
          <label className="language"><span className="sr-only">{tr('Ngôn ngữ giao diện', 'Interface language')}</span>
            <select value={lang} onChange={event => setLang(event.target.value as Language)}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
          <button className="mobile-help button subtle" type="button" aria-label={tr('Hướng dẫn', 'Help')}
            aria-expanded={showHelp} onClick={() => setShowHelp(!showHelp)}><CircleHelp size={19}/></button>
        </div>
      </header>
      {session?.user && !resetRequested && <nav className="mobile-nav" aria-label={tr('Điều hướng chính', 'Main navigation')}>
        {([
          ['workspace', Grid2X2, tr('Mở Docs', 'Open Docs')], ['library', FolderOpen, tr('Thư viện', 'Templates')],
          ['batches', FileSpreadsheet, tr('Xuất lô', 'Batches')], ['history', Clock3, tr('Lịch sử', 'History')],
          ['account', Settings2, tr('Tài khoản', 'Account')],
        ] as const).map(([target, Icon, label]) => <button key={target} type="button"
          aria-label={pageTitles[target]} aria-current={view === target ? 'page' : undefined}
          onClick={() => target === 'batches' ? openBatches() : go(target)}>
          <Icon size={19} aria-hidden="true"/><span>{label}</span>
        </button>)}
      </nav>}
      <section className="content">
        <div className="masthead">
          <h1>{view === 'billing' ? pageTitles.billing : session?.user ? view === 'workspace' && doc ? tr('Đánh dấu & điền mẫu', 'Mark & fill template') : pageTitles[view] : 'LENEP'}</h1>
          <div className="auth-actions">
            {session?.user && previousView && previousView !== view && (
              <button type="button" className="button subtle" onClick={goBack}>
                <ArrowLeft size={16}/>{tr('Quay lại', 'Back')} · {shortTitles[previousView]}
              </button>
            )}
            {session?.user && view === 'workspace' && doc && !preview && <button className="button subtle"
              aria-expanded={showDocChooser} onClick={() => setShowDocChooser(value => !value)}>
              <FolderOpen size={16}/>{showDocChooser ? tr('Đóng bộ chọn', 'Close chooser') : tr('Đổi tài liệu', 'Switch document')}
            </button>}
          </div>
        </div>
        {showHelp && <div className="notice"><CircleHelp size={18}/>{tr('Mở tài liệu, đánh dấu và đặt quy tắc cho từng trường, lưu cấu hình rồi duyệt thay đổi trước khi ghi.', 'Open a document, mark fields and set their rules, save the template, then review changes before writing.')}</div>}
        {busy && <div className="notice" role="status"><LoaderCircle size={17} className="spin"/>{busy}</div>}
        {!busy && notice && <div className="notice success" role="status"><Check size={17}/>{notice}</div>}
        {error && <div className="notice error" role="alert">{error}</div>}
        {view === 'billing' && !resetRequested && <BillingPanel lang={lang} tr={tr} signedIn={!!session?.user}
          returned={billingReturn} refresh={refreshSession} signIn={() => go('workspace')}/>}
        {session && ((!session.user && view !== 'billing') || resetRequested) &&
          <AuthPanel session={session} tr={tr} busy={!!busy} submit={authSubmit} test={testLogin} initialMode={authIntent}/>}
        {session?.user && !resetRequested && view === 'account' && <AccountPanel session={session} lang={lang} tr={tr} zone={zone} setZone={setZone} test={testLogin}
          openBilling={() => go('billing')}
          changePassword={async (currentPassword, newPassword) => {
            await api('auth/change-password', lang, { currentPassword, newPassword })
            await refreshSession()
            setNotice(tr('Đã đổi mật khẩu. Các phiên đăng nhập khác đã được đăng xuất.',
              'Password updated. Other active sessions have been signed out.'))
          }}
          disconnect={() => task(tr('Đang ngắt Google Drive', 'Disconnecting Google Drive'), async () => {
            await saveDraft(); await api('disconnect', lang, {}); setDoc(undefined); setPreview(undefined); setSaveStatus(undefined)
            setLibraryResult(undefined); await refreshSession()
          })}
          logout={() => task(tr('Đang đăng xuất', 'Signing out'), async () => {
            await saveDraft(); await api('auth/logout', lang, {}); setDoc(undefined); setPreview(undefined); setSaveStatus(undefined)
            setHistoryJobId(undefined); setLibraryResult(undefined); setSaveError('')
            setLibrary([]); setHistory([]); setViewStack([]); setView('workspace'); await refreshSession()
          })}/>}
        {session?.user && !resetRequested && view === 'library' && <>
          {libraryResult && <JobPanel job={libraryResult} tr={tr} adopt={() => adopt(libraryResult)}
            pdf={() => downloadPdf('save/' + libraryResult.id + '/pdf', libraryResult.title + '.pdf')}
            close={() => setLibraryResult(undefined)} closeLabel={tr('Đóng thông báo lưu', 'Dismiss save notification')}
            resolve={(action, target) => resolveSave(libraryResult, action, target)}/>}
          <Library docs={library} tr={tr} lang={lang}
          add={() => task(tr('Đang mở', 'Opening'), async () => {
            await saveDraft(); setDoc(undefined); setPreview(undefined); setView('workspace'); setUrl(''); setDirty(false)
            setPickerExpected(''); setImportSource(''); setSaveStatus(undefined); setLibraryResult(undefined); setNotice('')
          })}
          batch={session.premium ? openBatches : () => go('billing')}
          pdf={item => downloadPdf('documents/' + item.file_id + '/pdf', (item.display_name || item.title) + '.pdf')}
          open={id => task(tr('Đang mở tài liệu', 'Opening document'), () => open(id))}
          rename={(id, name) => task(tr('Đang đổi tên', 'Renaming'), async () => {
            await api('documents/rename', lang, { id, name }); setLibrary(await api<LibraryDoc[]>('documents', lang))
          })} remove={id => task(tr('Đang gỡ khỏi danh sách', 'Removing from the list'), async () => {
            await api('documents/remove', lang, { id }); setLibrary(await api<LibraryDoc[]>('documents', lang))
            if (doc?.id === id) { setDoc(undefined); setDirty(false); setPreview(undefined); setSaveStatus(undefined) }
          })}/>
        </>}
        {session?.user && !resetRequested && view === 'history' && <>
          {historyJob && <JobPanel job={historyJob} tr={tr} adopt={() => adopt(historyJob)}
            pdf={() => downloadPdf('save/' + historyJob.id + '/pdf', historyJob.title + '.pdf')}
            close={() => setHistoryJobId(undefined)} closeLabel={tr('Đóng chi tiết lần lưu', 'Close save details')}
            resolve={(action, target) => resolveSave(historyJob, action, target)}/>}
          <History jobs={history} tr={tr} lang={lang} show={item => setHistoryJobId(item.id)} reuse={reuse}
            pdf={item => downloadPdf('save/' + item.id + '/pdf', item.title + '.pdf')}/>
        </>}
        {session?.user && !resetRequested && view === 'batches' &&
          <BatchPanel file={batchFile} lang={lang} zone={zone} tr={tr} premium={session.premium} upgrade={() => go('billing')}
            openLibrary={() => go('library')} openWorkspace={() => go('workspace')}/>}
        {session?.user && !resetRequested && view === 'workspace' && workspace()}
      </section>
    </main>
  </div>
  </>

  function documentChooser() {
    if (!session?.account) return <section className="card chooser-card stack">
      <h2>{tr('Kết nối Google Drive', 'Connect Google Drive')}</h2>
      <p className="muted">{tr('Kết nối tài khoản có quyền mở tài liệu bạn muốn dùng.', 'Connect an account that can open the document you want to use.')}</p>
      <div className="auth-actions">
        {session?.configured && <a className="button primary" href="/api/oauth/drive"><Link2 size={16}/>{tr('Kết nối Google Drive', 'Connect Google Drive')}</a>}
        {session?.testMode && <button className="button subtle" disabled={!!busy} onClick={testLogin}>{tr('Kết nối tài khoản thử', 'Connect test account')}</button>}
        {!session?.configured && <button className="button subtle" onClick={() => go('account')}>{tr('Mở cài đặt tài khoản', 'Open account settings')}</button>}
      </div>
    </section>
    return <section className="card chooser-card">
      <div className="document-bar">
        <form onSubmit={event => { event.preventDefault(); task(tr('Đang mở tài liệu', 'Opening document'), () => open(url, { promptForAccess: true })) }}>
          <FileText size={20}/><label className="sr-only" htmlFor="doc-link">{tr('Liên kết Google Docs hoặc Drive', 'Google Docs or Drive link')}</label>
          <input id="doc-link" value={url} inputMode="url" autoCapitalize="none" spellCheck={false}
            onChange={event => { setUrl(event.target.value); setPickerExpected(''); setImportSource('') }}
            placeholder={tr('Dán liên kết Google Docs hoặc Drive', 'Paste a Google Docs or Drive link')} disabled={!!busy} required/>
          <button className="button primary" disabled={!!busy || !session?.account}>{tr('Mở tài liệu', 'Open document')}</button>
        </form>
        <button type="button" className="button subtle" disabled={!!busy || !session?.account} onClick={() => openPicker(false)}>
          <FolderOpen size={17}/>{pickerExpected ? tr('Cấp quyền cho tệp', 'Grant file access') : tr('Chọn từ Drive', 'Choose from Drive')}</button>
        {!doc && <button type="button" className="button subtle" disabled={!!busy} onClick={() => go('library')}>
          <FileText size={16}/>{tr('Thư viện mẫu', 'Template library')}</button>}
      </div>
      {!!pickerExpected && <p className="muted document-access-help" role="status">
        {tr('Chọn tệp trong cửa sổ Google để LENEP được phép đọc. Nếu cửa sổ không hiện tệp, hãy kiểm tra tài khoản Drive đang kết nối hoặc nhờ chủ tệp chia sẻ trực tiếp cho tài khoản đó.',
          'Select the file in the Google window to let LENEP read it. If the file is missing, check the connected Drive account or ask the owner to share the file directly with it.')}
      </p>}
      {!pickerExpected && !importSource && <div className="document-chooser-actions">
        <p className="muted">{tr('Thử đánh dấu và điền trên một hợp đồng giả trong Drive của cậu.',
          'Practice marking and filling fields on a sample contract in your Drive.')}</p>
        <button type="button" className="button subtle" disabled={!!busy} onClick={startSampleDocument}>
          <Plus size={16}/>{tr('Tạo hợp đồng mẫu để thử', 'Create a sample contract')}</button>
      </div>}
      {!!importSource && <div className="document-chooser-actions">
        <p className="muted">{tr('LENEP sẽ tạo bản Google Docs trong Drive của cậu để đánh dấu và chỉnh sửa.',
          'LENEP will create a Google Docs copy in your Drive for marking and editing.')}</p>
        <button type="button" className="button primary" disabled={!!busy} onClick={convertDocument}>
          <FileText size={16}/>{tr('Chuyển thành Google Docs', 'Convert to Google Docs')}
        </button>
      </div>}
      {!doc && session.testMode && <button className="link-button" disabled={!!busy} onClick={() =>
        task(tr('Đang mở hồ sơ thử', 'Opening the test fixture'), async () => {
          const fixture = await api<{url: string}>('fixture', lang)
          await open(fixture.url)
        })}>{tr('Mở hồ sơ kiểm chứng', 'Open test fixture')}</button>}
    </section>
  }

  function workspace() {
    if (!doc) return documentChooser()
    const markInProgress = autoMarks || selection || adjusting || touchBlock
    const markedFields = new Set(edit.regions.map(region => region.fieldId))
    const hasUnmarkedFields = edit.fields.some(field => !markedFields.has(field.id))
    const missing = editing ? doc.missing.filter(item => !item.fieldId || edit.fields.some(field => field.id === item.fieldId)) : doc.missing
    const showMarkHistory = editing && doc.editable && !markInProgress &&
      (undo.current.length > 0 || redo.current.length > 0)
    const fieldPanelTitle = autoMarks ? tr('Gợi ý đánh dấu', 'Suggested marks') :
      touchBlock ? tr('Chọn phần cần thay', 'Choose text to replace') :
      adjusting ? tr('Đổi phần đánh dấu', 'Change marked text') :
      selection ? adding ? tr('Thêm vị trí', 'Add a location') : tr('Thêm trường', 'Add a field') :
      tr('Trường cần điền', 'Fields to fill')
    return <>
      <ol className="steps" ref={workspaceSteps}>
        {([['choose', tr('Chọn tài liệu','Choose document')], ['mark', tr('Đánh dấu','Mark fields')], ['fill', tr('Nhập dữ liệu','Enter values')],
          ['preview', tr('Xem trước và lưu','Review and save')]] as const).map(([key, label], index, steps) => {
          const previous = index < steps.findIndex(([step]) => step === stage)
          return <li key={key} aria-current={key === stage ? 'step' : undefined} className={key === stage ? 'current' : previous ? 'complete' : ''}><span>{previous ? <Check size={13}/> : index + 1}</span>{label}</li>
        })}
      </ol>
      {showDocChooser && documentChooser()}
      {missing.length ? <div className="notice error" role="alert">
        {tr('Vị trí cần đánh dấu lại: ', 'Occurrences to mark again: ')}{missing.map(item => item.name).join(', ')}
      </div> : null}
      {preview ? previewPanel() : <>
        <div className="pane-controls">
          <div className="mobile-panes" role="group" aria-label={tr('Khung làm việc', 'Workspace panels')}>
            <button type="button" aria-controls="document-panel" aria-pressed={pane === 'document'}
              onClick={() => showPane('document')}><FileText size={17}/>{tr('Tài liệu', 'Document')}</button>
            <button type="button" aria-controls="marking-panel" aria-pressed={pane === 'fields'}
              className={editing && (selection || touchBlock) && pane === 'document' ? 'pending-selection' : undefined}
              onClick={() => showPane('fields')}><Highlighter size={17}/>{editing ? selection && pane === 'document'
                ? tr('Xem phần đã chọn', 'Review selection') : tr('Trường', 'Fields') : tr('Nhập dữ liệu', 'Enter values')}</button>
          </div>
        </div>
        <div className="selection-feedback" role="status" aria-atomic="true">
          {selectionError && <p className="notice error">{selectionError}</p>}
        </div>
        <div className={'columns' + (editing && doc.editable ? ' marking-columns' : '')} data-active-pane={pane}>
        <section className="card doc-card" id="document-panel" aria-labelledby="document-title">
          <div className="card-head"><div className="doc-icon"><FileText size={20}/></div><div>
            <h2 id="document-title">{doc.displayName || doc.title}</h2>
          </div>
            <div className="document-actions">
              <GoogleDocumentPreview key={doc.id} id={doc.id} title={doc.title} lang={lang} tr={tr}
                googleUrl={docsUrl(doc.id, tabId)}/>
              {tab && !tab.page?.pageless && (doc.editable || doc.copyable) && <PageSetupControl key={doc.id + ':' + tab.id}
                page={tab.page} pending={pageSetups[tab.id]} tr={tr} apply={setup => setPageSetups(current => ({ ...current, [tab.id]: setup }))} />}
              <a className="icon-link" href={docsUrl(doc.id, tabId)} target="_blank" rel="noreferrer" aria-label={tr('Mở trên Google Docs','Open in Google Docs')}><ArrowUpRight size={19}/></a>
            </div>
          </div>
          {doc.tabs.length > 1 && <div className="tabs" role="tablist" aria-label={tr('Các tab tài liệu', 'Document tabs')}>
            {doc.tabs.map(item =>
              <button type="button" key={item.id} role="tab" aria-selected={item.id === tabId} className={item.id === tabId ? 'selected' : ''}
                onClick={() => {
                  setTab(item.id); clearProposal(); setAutoMarks(undefined)
                }}>{item.path.split('/').length > 2 ? '↳ ' : ''}{item.title}</button>)}
          </div>}
          {editing && doc.editable && tab && <div className="mark-tools">
            <button className="button subtle" disabled={!!busy} onClick={session?.premium ? suggestRegions : () => go('billing')}>
              <Sparkles size={16}/>{session?.premium ? tr('Gợi ý đánh dấu', 'Suggest marks') : tr('Gợi ý Premium', 'Premium suggestions')}</button>
            <button className="button subtle" type="button" aria-pressed={touchMode} onClick={() => {
              clearProposal(); setAutoMarks(undefined); setTouchMode(!touchMode)
            }}>{tr('Chạm để chọn', 'Tap to select')}</button>
            <MarkSearch key={doc.id + ':' + tab.id} blocks={tab.blocks} occupied={occupied} tr={tr} choose={match => {
              setTouchBlock(undefined)
              if (!proposeRange(match.block, match.range)) return false
              showPane('fields')
              return true
            }}/>
            {touchMode && <p className="muted">{tr('Chạm vào đoạn có phần chữ cần thay.', 'Tap the paragraph with the text to replace.')}</p>}
            {adjusting && <button className="button subtle mobile-mark-hint" type="button" onClick={cancelSelection}>
              {tr('Hủy đổi phần đánh dấu', 'Cancel changing marked text')}
            </button>}
          </div>}
          <div className="paper-wrap">
            <div className="paper-viewport" tabIndex={0}>
              <div ref={paper}>
                {tab && <DocPaperContent
                  blocks={tab.blocks}
                  page={pageSetups[tabId] ?? tab.page}
                  pageBreaks={tab.pageBreaks}
                  header={tab.header}
                  footer={tab.footer}
                  pageLabel={number => tr(`Trang ${number}`, `Page ${number}`)}
                  regions={regions.filter(item => item.range.tabId === tabId)}
                  active={active}
                  editing={editing}
                  editable={doc.editable}
                  touchMode={touchMode}
                  onSelectRegion={region => { setActive(region.id); inspectField(region.fieldId) }}
                  onTapBlock={block => { clearProposal(); setTouchBlock(block); showPane('fields'); scrollMarkingToTop() }}
                />}
              </div>
            </div>
          </div>
          {doc.editable && !doc.version && !edit.regions.length && Object.values(pageSetups).some(Boolean) &&
            <div className="card-foot"><button className="button primary" disabled={!!busy} onClick={() => showPreview()}>
              {tr('Xem trước thiết lập trang', 'Review page setup')}
            </button></div>}
        </section>
        <section className={'card fields-card' + (editing ? ' marking-card' : '')} id="marking-panel" aria-labelledby="fields-title">
          <div className="card-head">{!editing && <div className="doc-icon purple"><Highlighter size={19}/></div>}<div>
            <div className={editing ? 'mark-heading' : undefined}>
              <h2 id="fields-title">{editing ? fieldPanelTitle : tr('Giá trị trường', 'Field values')}</h2>
              {editing && <small className="mark-field-count" role="status">{tr(`${edit.fields.length} trường`,
                edit.fields.length === 1 ? '1 field' : `${edit.fields.length} fields`)}</small>}
            </div>
            <small className="mobile-doc-name">{doc.displayName || doc.title}</small>
            {!editing && <small>{doc.definitions.length} {tr('trường', 'fields')}</small>}
          </div>
          {showMarkHistory && <div className="mark-history" role="group" aria-label={tr('Lịch sử chỉnh sửa', 'Edit history')}>
            <button className="button subtle" type="button" disabled={!undo.current.length} onClick={() => moveHistory('undo')}
              aria-label={tr('Hoàn tác', 'Undo')} title={tr('Hoàn tác', 'Undo')}><Undo2 size={17}/></button>
            <button className="button subtle" type="button" disabled={!redo.current.length} onClick={() => moveHistory('redo')}
              aria-label={tr('Làm lại', 'Redo')} title={tr('Làm lại', 'Redo')}><Redo2 size={17}/></button>
          </div>}
          </div>
          {editing && doc.editable && activeField && edit.fields.length > 1 && !markInProgress && <div className="mark-field-picker">
            <label>{tr('Chọn trường', 'Choose field')}
              <select value={activeField.id} onChange={event => inspectField(event.target.value)}>
                {edit.fields.map(field => <option key={field.id} value={field.id}>
                  {field.name || tr('Chưa đặt tên', 'Unnamed field')}
                </option>)}
              </select>
            </label>
          </div>}
          <div className="fields-content" ref={markingContent}>
            {editing && autoMarks && tab ? <AutoMarkPanel suggestions={autoMarks} fields={edit.fields}
            remaining={maxOccurrences - edit.regions.length} busy={!!busy} tr={tr} apply={applyRegions}
            close={() => setAutoMarks(undefined)}
            locate={item => {
              const block = tab.blocks.find(block => block.start <= item.range.startIndex && block.end >= item.range.endIndex)
              if (block) {
                showPane('document')
                requestAnimationFrame(() => paper.current?.querySelector('[data-doc-start="' + block.start + '"]')?.scrollIntoView({ block: 'center' }))
              }
            }}
            adjust={item => {
              const block = tab.blocks.find(block => block.start <= item.range.startIndex && block.end >= item.range.endIndex)
              setAutoMarks(undefined)
              if (block) proposeRange(block, item.range)
              showPane('document')
              setSelectionError(tr('Bạn có thể bôi đen lại để đổi phần đã chọn.', 'Select different text to change the highlighted selection.'))
            }}/> : editing ? markPanel() : fillPanel()}
          </div>
          {(!editing || doc.editable && !markInProgress) && <div className="card-foot">
            <span className="draft-status" role="status">{dirty ? tr('Đang lưu nháp…', 'Saving draft…') :
              draftSaved ? tr('Đã lưu nháp', 'Draft saved') : ''}</span>
            {editing ? <>
            {doc.version && !doc.missing.length && <button className="button subtle" onClick={() => task(tr('Đang lưu nháp', 'Saving draft'), async () => {
              await saveDraft(); setEditing(false); setPane('fields'); cancelSelection(); setDirty(false)
            })}>{tr('Dùng mẫu đã lưu', 'Use saved template')}</button>}
            {doc.editable && <button className="button primary" disabled={!!busy || hasUnmarkedFields} onClick={() => task(tr('Đang lưu mẫu', 'Saving template'), async () => {
              await saveDraft()
              const item = await api<Doc>('mark', lang, {
                id: doc.id, draftId: doc.draft.id, revisionId: doc.revisionId, selections: edit.regions, fields: edit.fields,
              })
              install(item)
              setNotice(tr('Đã lưu mẫu', 'Template saved'))
              await openLibrary()
            })}><Save size={16}/>{tr('Lưu mẫu', 'Save template')}</button>}
          </> : <>
            <details className="disclosure fill-actions">
              <summary>{tr('Tùy chọn', 'Options')}</summary>
              <div className="auth-actions">
            <button className="button subtle" disabled={!!busy} onClick={() => task(tr('Đang tạo lần cập nhật', 'Starting an update'), () =>
              open(doc.id, { newDraft: true }))}><Plus size={16}/>{tr('Lần mới', 'New update')}</button>
              </div>
            </details>
            {doc.editable && <button type="button" className="button subtle" disabled={!!busy} onClick={() => task(tr('Đang lưu nháp', 'Saving draft'), async () => {
              await saveDraft(); setDirty(false); setEditing(true); setPane('document')
              window.scrollTo({ top: 0 })
            })}><Highlighter size={16}/>{tr('Đánh dấu lại', 'Edit marks')}</button>}
            <button className="button primary" disabled={!!busy || invalidInput} onClick={() => showPreview()}>
              {tr('Xem trước', 'Preview')}<ChevronRight size={16}/></button>
          </>}</div>}
        </section>
      </div></>}
    </>
  }

  function markPanel() {
    if (!doc) return null
    if (!doc.editable) return <>
      <p className="muted">{tr('Tài liệu chỉ đọc. Tạo bản sao có quyền sửa để đánh dấu.', 'This document is read-only. Make an editable copy before marking fields.')}</p>
      {doc.copyable && !doc.version && <button className="button subtle" onClick={() => showPreview(true)}>{tr('Tạo bản sao để đánh dấu','Create editable copy')}</button>}
    </>
    if (touchBlock) return <TapMark key={touchBlock.id} block={touchBlock} tr={tr}
      back={() => { clearProposal(); showPane('document') }}
      choose={range => { if (proposeRange(touchBlock, range)) setTouchBlock(undefined) }}/>
    const fieldRegions = !selection && !adjusting && activeField ? edit.regions.filter(region => region.fieldId === activeField.id).map(region => {
      const block = doc.tabs.find(item => item.id === region.range.tabId)?.blocks.find(item =>
        item.start <= region.range.startIndex && item.end >= region.range.endIndex)
      return { region, excerpt: block && inspectMark(block, region.range) }
    }) : []
    const fieldValues = [...new Set(fieldRegions.flatMap(({ excerpt }) => excerpt ? [excerpt.text] : []))]
    return <>
      {!selection && !activeField && !adjusting && <p className="muted">
        {tr('Bôi đen phần chữ cần thay trong tài liệu để thêm trường đầu tiên.',
          'Select text in the document to add your first field.')}
      </p>}
      {adjusting && !selection && <div className="stack">
        <p className="muted">{tr('Bôi đen phần chữ mới trong tài liệu.', 'Select the new text in the document.')}</p>
        <button className="button subtle" type="button" onClick={cancelSelection}>{tr('Hủy đổi phần đánh dấu', 'Cancel changing marked text')}</button>
      </div>}
      {selection && <form className="add-field mark-add-field" onSubmit={addRegion}>
        <div className="selection-summary">
          <small>{tr('Phần chữ đã chọn', 'Selected text')}</small>
          <strong>{selection.text}</strong>
        </div>
        {!adjusting && <>
          {!!edit.fields.length && <label>{tr('Dùng trường', 'Use field')}
            <select value={adding} onChange={event => setAdding(event.target.value)}>
              <option value="">{tr('Tạo trường mới', 'Create a new field')}</option>
              {edit.fields.map(field => <option key={field.id} value={field.id}>{field.name}</option>)}
            </select>
          </label>}
          {!adding &&
            <div className="settings-grid mark-basics">
              <label>{tr('Tên trường', 'Field name')}<input value={newName} placeholder={selection.suggestion.name}
                onChange={event => setNewName(event.target.value)} maxLength={80}/></label>
              <label>{tr('Loại dữ liệu', 'Data type')}<select value={newType}
                  onChange={event => setNewType(event.target.value as FieldType)}>
                  {typeOptions.map(([type, vi, en]) => <option key={type} value={type}>{tr(vi, en)}</option>)}
                </select></label>
            </div>}
          {!!repeated.length && <details className="disclosure mark-disclosure repeated-marks">
            <summary>{tr('Chỗ có cùng nội dung', 'Other matching text')} · {repeated.length}</summary>
            <div className="disclosure-body">
              <p className="muted">{tr('Chọn thêm những chỗ sẽ dùng chung giá trị.', 'Choose other places that should use the same value.')}</p>
              <div className="auth-actions">
                <button type="button" className="button subtle" disabled={edit.regions.length + repeated.length + 1 > maxOccurrences}
                  onClick={() => { setAdditional(repeated.map(match => match.range.startIndex)); setSelectionError('') }}>
                  {tr('Chọn tất cả', 'Select all')}</button>
                {!!additional.length && <button type="button" className="button subtle"
                  onClick={() => { setAdditional([]); setSelectionError('') }}>{tr('Bỏ chọn thêm', 'Deselect extras')}</button>}
              </div>
              <ul className="mark-matches">
                {repeated.slice(0, visibleMatches).map(match => <li key={match.range.startIndex}>
                  <label className="match-choice">
                    <input type="checkbox" checked={additional.includes(match.range.startIndex)} onChange={event => {
                      const start = match.range.startIndex
                      setAdditional(event.target.checked ? [...additional, start] : additional.filter(index => index !== start))
                      setSelectionError('')
                    }}/>
                    <MatchText match={match}/>
                  </label>
                </li>)}
              </ul>
              {visibleMatches < repeated.length && <button className="button subtle" type="button"
                onClick={() => setVisibleMatches(visibleMatches + 12)}>{tr('Hiện thêm kết quả', 'Show more matches')}</button>}
            </div>
          </details>}
        </>}
        <div className="auth-actions selection-actions">
          <button className="button primary">{adjusting ? tr('Lưu phần đánh dấu', 'Save marked text') :
            additional.length ? tr(`Thêm ${additional.length + 1} vị trí`, `Add ${additional.length + 1} locations`) :
            adding ? tr('Thêm vị trí', 'Add location') : tr('Thêm trường', 'Add field')}</button>
          <button className="button subtle" type="button" onClick={cancelSelection}>{tr('Hủy', 'Cancel')}</button>
        </div>
      </form>}
      {!selection && !adjusting && activeField && <Fragment key={activeField.id}>
        <div className="mark-current-value">
          <small>{tr('Nội dung hiện tại', 'Current document content')}</small>
          {fieldValues.length > 1 ? <ul>{fieldValues.map(value => <li key={value}>{value}</li>)}</ul> :
            <p>{fieldValues[0] ?? tr('Chưa có nội dung đã đánh dấu.', 'No marked content yet.')}</p>}
        </div>
        <FieldEditor field={activeField} fields={edit.fields} onChange={fieldEdit} tr={tr}/>
        <div className="mark-field-actions">
          <button className="button subtle" type="button" disabled={!!busy} onClick={() => deleteField(activeField.id)}>
            <Trash2 size={16}/>{tr('Xóa trường', 'Delete field')}
          </button>
        </div>
        {!!fieldRegions.length && <details className="disclosure mark-disclosure">
          <summary>{tr('Vị trí của trường này', 'Locations for this field')} · {fieldRegions.length}</summary>
          <div className="disclosure-body">
            {fieldRegions.map(({ region, excerpt }, index) =>
              <div key={region.id} className={'field-row ' + (region.id === active ? 'focus' : '')}>
                <button onClick={() => focus(region)}>{excerpt ? <MatchText match={excerpt} limit={28}/> :
                  tr(`Vị trí ${index + 1}`, `Location ${index + 1}`)}</button>
                <div className="auth-actions">
                  <button aria-label={tr('Đổi phần đánh dấu', 'Change marked text')} title={tr('Đổi phần đánh dấu', 'Change marked text')}
                    onClick={() => { cancelSelection(); setTouchMode(false); focus(region); setAdjusting(region.id) }}><Pencil size={15}/></button>
                  {fieldRegions.length > 1 && <button aria-label={tr('Tách thành trường riêng', 'Make a separate field')}
                    title={tr('Tách thành trường riêng', 'Make a separate field')} onClick={() => unlink(region)}><Unlink size={15}/></button>}
                  <button aria-label={tr('Xóa vị trí', 'Remove location')} title={tr('Xóa vị trí', 'Remove location')}
                    onClick={() => deleteRegion(region)}><Trash2 size={15}/></button>
                </div>
              </div>)}
          </div>
        </details>}
      </Fragment>}
    </>
  }

  function fillPanel() {
    if (!doc) return null
    const fields = doc.definitions
    const occurrences = doc.fields
    const required = fields.filter(field => field.source.kind === 'manual' && field.required)
    const optional = fields.filter(field => field.source.kind === 'manual' && !field.required)
    const calculated = fields.filter(field => field.source.kind !== 'manual')
    const hasError = (group: FieldDraft[]) => group.some(field => {
      const input = inputs[field.id]
      return fieldError?.id === field.id || (input?.intent === 'set' && lineBreak.test(input.value))
    })
    function renderValue(field: FieldDraft) {
      const positions = occurrences.filter(item => item.fieldId === field.id)
      const old = [...new Set(positions.map(item => item.text))].join(' / ')
      const current = inputs[field.id]
      const intent = current?.intent ?? (field.source.kind === 'manual' && !field.required ? 'keep' : 'set')
      const input = current?.intent === 'set' ? current.value : ''
      const invalid = lineBreak.test(input)
      return <div className="value" key={field.id}>
        <button className="value-label" onClick={() => {
          if (positions.length) focus(positions[(positions.findIndex(item => item.id === active) + 1) % positions.length])
        }}>{field.name}<small>{positions.length} {tr('vị trí','occurrences')}</small></button>
        {(old || field.source.kind !== 'manual') && <small className="old-value">
          {field.source.kind !== 'manual' && sourceLabel(field, tr)}
          {old && (field.source.kind !== 'manual' ? ' · ' : '') + tr('Cũ: ', 'Before: ') + old}
        </small>}
        {!field.required && <FieldHelp label={tr('Cách cập nhật', 'Update intent')}
          help={tr('Giữ nội dung cũ, gán giá trị mới hoặc để trống vị trí khi xuất bản sao.',
            'Keep the existing content, set a new value or leave the occurrence blank when saving a copy.')}><select
          aria-label={field.name + ' · ' + tr('Cách cập nhật', 'Update intent')} value={intent}
          onChange={event => setInput(field.id, event.target.value === 'set' ? { intent: 'set', value: '' } : {
            intent: event.target.value === 'blank' ? 'blank' : 'keep',
          })}><option value="keep">{tr('Giữ nội dung hiện tại','Keep existing content')}</option>
          <option value="set">{tr('Gán giá trị','Set value')}</option><option value="blank">{tr('Xuất giá trị trống','Export blank')}</option></select></FieldHelp>}
        {intent === 'set' && field.source.kind === 'manual' && <FieldHelp label={tr('Giá trị mới', 'New value')}
          help={tr('Giá trị này sẽ được dùng cho tất cả vị trí liên kết với trường.',
            'This value will be used for every occurrence linked to the field.')}>{field.type === 'date' ?
          <DateValueInput name={field.name} calendarLabel={tr('Chọn ngày cho', 'Choose a date for') + ` ${field.name}`}
            value={input} text={dateTexts[field.id]} order={dateInputOrder} invalid={invalidDateInput(field.id) || fieldError?.id === field.id}
            error={invalidDateInput(field.id) ? tr(`Nhập ngày hợp lệ theo ${dateInputFormats[dateInputOrder]}.`,
              `Enter a valid date in ${dateInputFormats[dateInputOrder]} format.`) : undefined}
            onText={text => setInput(field.id, { intent: 'set', value: parseDateInput(text, dateInputOrder) }, text)}
            onDate={value => setInput(field.id, { intent: 'set', value: parseDateInput(value, dateInputOrder) })}/> :
          <textarea rows={1} aria-label={field.name} value={input} aria-invalid={invalid || fieldError?.id === field.id}
            autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={event => setInput(field.id, { intent: 'set', value: event.target.value })}/>}</FieldHelp>}
        {invalid && <span className="field-error">{tr('Chỉ hỗ trợ văn bản một dòng. Nội dung đã nhập vẫn được giữ.', 'Only one line is supported. Your input has been kept.')}</span>}
        {fieldError?.id === field.id && <span className="field-error" role="alert">{fieldError.message}</span>}
      </div>
    }
    return <>
      {fields.some(field => field.type === 'date' && field.source.kind === 'manual') &&
        <FieldHelp label={tr('Định dạng nhập ngày', 'Date input format')}
          help={tr('Áp dụng cho các ô nhập ngày trong trình duyệt này. Định dạng ghi vào tài liệu theo cấu hình từng trường.',
            'Applies to manual date entry in this browser. Each field’s settings determine how the date is written to the document.')}>
          <select value={dateInputOrder} onChange={event => changeDateInputOrder(event.target.value === 'mdy' ? 'mdy' : 'dmy')}>
            <option value="dmy">dd/mm/yyyy</option>
            <option value="mdy">mm/dd/yyyy</option>
          </select>
        </FieldHelp>}
      {required.map(renderValue)}
      {!required.length && <p className="muted">{tr('Bạn có thể xem trước ngay. Mẫu này không có trường bắt buộc nhập tay.',
        'You can preview now. This template has no required manual inputs.')}</p>}
      {!!optional.length && <details className="disclosure" open={hasError(optional) || undefined}>
        <summary>{tr('Trường tùy chọn', 'Optional fields')} · {optional.length}
          {optional.some(field => invalidDateInput(field.id)) && <span className="field-error"> · {tr('Có ngày chưa hợp lệ', 'Contains an invalid date')}</span>}
        </summary>
        <div className="disclosure-body">{optional.map(renderValue)}</div>
      </details>}
      {!!calculated.length && <details className="disclosure" open={hasError(calculated) || undefined}>
        <summary>{tr('Trường tự động', 'Automatic fields')} · {calculated.length}</summary>
        <div className="disclosure-body">{calculated.map(renderValue)}</div>
      </details>}
    </>
  }

  function previewPanel() {
    if (!preview || !doc) return null
    const current = preview
    const outputDoc = doc
    const copySuffix = tr(' · Bản sao', ' · Copy')
    const suggestedTitle = doc.title.slice(0, 200 - copySuffix.length).replace(/[\uD800-\uDBFF]$/, '') + copySuffix
    const copyTitle = title.trim() || suggestedTitle
    const changedRows = current.rows.filter(item => item.before !== item.after)
    const unchanged = current.rows.length - changedRows.length
    const visibleRows = showUnchanged ? current.rows : changedRows
    return <section className="card preview-card">
      <div className="card-head"><div className="doc-icon purple"><Sparkles size={19}/></div><div>
        <h2>{tr('Xem trước thay đổi', 'Review changes')}</h2><small>{doc.title}</small></div>
        {(!previewJob || ['conflict', 'void'].includes(previewJob.state)) && (
          <button type="button" className="button subtle" style={{ marginInlineStart: 'auto' }} disabled={submittingSave} onClick={() => {
            setPreview(undefined); setSaveStatus(undefined); setSaveError(''); window.scrollTo({ top: 0 })
          }}><ArrowLeft size={16}/>{current.copyOnly ? tr('Quay lại', 'Back') : tr('Sửa dữ liệu', 'Edit data')}</button>
        )}
      </div>
      {(submittingSave || previewJob || saveError) && <div className="preview-save-status" ref={previewStatus}>
        {submittingSave && <p className="notice" role="status"><LoaderCircle size={17} className="spin"/>
          {tr('Đang gửi yêu cầu lưu', 'Submitting save')}</p>}
        {saveError && <p className="notice error" role="alert">{saveError}</p>}
        {previewJob && <JobPanel job={previewJob} tr={tr}
          pdf={() => downloadPdf('save/' + previewJob.id + '/pdf', previewJob.title + '.pdf')}
          adopt={() => adopt(previewJob)} resolve={(action, target) => resolveSave(previewJob, action, target)}/>}
        {previewJob && <button className="link-button" onClick={() => go('history', previewJob.id)}>
          {tr('Xem trong lịch sử cập nhật', 'View in update history')}</button>}
      </div>}
      <div className="review-summary">
        <p>{changedRows.length} {tr('vị trí thay đổi', 'changed occurrences')}</p>
        {unchanged > 0 && <label><input type="checkbox" checked={showUnchanged}
          onChange={event => setShowUnchanged(event.target.checked)}/>{tr('Hiện vị trí giữ nguyên', 'Show unchanged occurrences')} ({unchanged})</label>}
      </div>
      {!!current.pages?.length && <section className="review-page-setup" aria-label={tr('Thiết lập trang', 'Page setup')}>
        <h3>{tr('Thiết lập trang khi lưu', 'Page setup on save')}</h3>
        {current.pages.map(page => <p key={page.path}>
          {doc.tabs.length > 1 && <strong>{doc.tabs.find(tab => tab.path === page.path)?.title} · </strong>}
          <PageSetupSummary page={page} tr={tr} />
        </p>)}
      </section>}
      {visibleRows.length ? <div className="table-wrap"><table className="review-table" role="table">
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">{tr('Trường','Field')}</th>
          <th scope="col" role="columnheader">{tr('Trước','Before')}</th><th scope="col" role="columnheader">{tr('Sau','After')}</th></tr></thead>
        <tbody role="rowgroup">{visibleRows.map(item => <tr key={item.name} role="row">
          <th scope="row" role="rowheader">{item.field}</th>
          <td role="cell"><small className="review-value-label" aria-hidden="true">{tr('Trước','Before')}</small>{item.before}</td>
          <td role="cell"><small className="review-value-label" aria-hidden="true">{tr('Sau','After')}</small>
            <span className={item.before === item.after ? 'muted' : 'new-value'}>{item.after || tr('(trống)','(blank)')}</span>
            {item.mixedStyle && item.before !== item.after && <small>{tr('Dùng kiểu chữ của ký tự đầu vùng.', 'Uses the style of the first character.')}</small>}</td>
        </tr>)}</tbody>
      </table></div> : <p className="portal-empty">{tr('Không có thay đổi nội dung.', 'There are no content changes.')}</p>}
      {!previewJob && <fieldset className="save-options-group" disabled={submittingSave}><div className="save-options">
        <FieldHelp label={tr('Hình thức lưu','Save mode')}
          help={tr('Tạo bản sao để giữ nguyên tệp nguồn hoặc ghi trực tiếp vào tài liệu đang mở.',
            'Create a copy to preserve the source file or write directly to the open document.')}><select value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
          <option value="copy" disabled={!doc.copyable}>{tr('Lưu thành tài liệu mới', 'Save as a new document')}</option>
          <option value="existing" disabled={current.hasBlank || !doc.editable || current.copyOnly}>{tr('Ghi vào tài liệu hiện có', 'Write to the existing document')}</option>
        </select></FieldHelp>
        {mode === 'copy' ? <>
          <FieldHelp label={tr('Tên bản sao','Copy name')} help={tr('Nhập tên riêng hoặc để trống để dùng tên gợi ý.',
            'Type your own name or leave it blank to use the suggestion.')}><input value={title} placeholder={suggestedTitle}
            onChange={event => setTitle(event.target.value)} maxLength={200}/></FieldHelp>
          <details className="disclosure save-folder-options" open={folder ? true : undefined}>
            <summary>{folder ? tr('Đổi thư mục đích', 'Change destination folder') : tr('Chọn thư mục khác', 'Choose another folder')}</summary>
            <div className="save-folder">
              <FieldHelp label={tr('Thư mục đích','Destination folder')}
                help={tr('Chọn thư mục để lưu bản sao. Nếu để trống, LENEP lưu vào Drive của tôi.',
                  'Choose a folder for the copy. Leave empty to save it in My Drive.')}><input value={folder} onChange={event => setFolder(event.target.value)}
                  placeholder={tr('Drive của tôi','My Drive')}/></FieldHelp>
              <button className="button subtle" type="button" onClick={() => openPicker(true)}><FolderOpen size={16}/>{tr('Chọn','Choose')}</button>
            </div>
          </details>
        </> : <p className="muted">{tr('Ghi trực tiếp vào','Write directly to')} <strong>{doc.title}</strong>.</p>}
      </div></fieldset>}
      {current.hasBlank && <p className="review-warning">{tr('Xuất trống chỉ dùng được trên bản sao và vị trí sẽ cần đánh dấu lại.',
        'Blank values require a copy and the occurrences must be marked again.')}</p>}
      <div className="card-foot">
        <details className="disclosure preview-limits">
          <summary>{tr('Phạm vi xem trước', 'Preview scope')}</summary>
          <small>{tr('Ngày đã chốt', 'Pinned date')} {preview.today}. {tr('Google Docs quyết định phân trang. Nội dung ảnh và phần API không trả về chưa được đối chiếu.',
            'Google Docs controls pagination. Image bytes and content omitted by the API are outside verification.')}
            {!doc.editable && <span>{tr(' Chế độ chỉ đọc dùng bản xem không có đề xuất sửa.', ' Read-only previews omit suggested edits.')}</span>}</small>
        </details>
        {(!previewJob || ['conflict', 'void'].includes(previewJob.state)) &&
          <button className="button subtle" disabled={submittingSave} onClick={() => {
            setPreview(undefined); setSaveStatus(undefined); setSaveError(''); window.scrollTo({ top: 0 })
          }}>{current.copyOnly ? tr('Quay lại', 'Back') : tr('Sửa dữ liệu','Edit data')}</button>}
        {(() => {
          const isSaving = submittingSave || !!previewJob?.active
          const isDone = previewJob?.state === 'done'
          const isManual = previewJob?.state === 'verify_manual'
          const isConflict = previewJob?.state === 'conflict' || previewJob?.state === 'void'
          const canClick = !isSaving && !isDone && !isManual && !isConflict &&
            !(!!busy || (mode === 'copy' && !doc.copyable))
          const btnClass = isDone ? 'button is-done' : isManual ? 'button is-warn' : (isConflict || !!saveError) ? 'button is-error' : 'button primary'
          const icon = isSaving ? <LoaderCircle size={16} className="spin" aria-hidden="true"/> :
            isDone ? <Check size={16} aria-hidden="true"/> :
            mode === 'copy' ? <Copy size={16} aria-hidden="true"/> : <Save size={16} aria-hidden="true"/>
          const label = submittingSave ? tr('Đang gửi…', 'Submitting…') :
            previewJob?.state === 'copy_sent' || previewJob?.state === 'write_sent' ? tr('Đang xác minh…', 'Verifying…') :
            previewJob?.active ? (mode === 'copy' ? tr('Đang tạo bản sao…', 'Creating copy…') : tr('Đang ghi tài liệu…', 'Saving document…')) :
            isDone ? (mode === 'copy' ? tr('Đã tạo bản sao', 'Copy created') : tr('Đã ghi tài liệu', 'Saved')) :
            isManual ? tr('Cần đối soát thủ công', 'Manual review needed') :
            previewJob?.state === 'conflict' ? tr('Dừng vì xung đột', 'Stopped on conflict') :
            previewJob?.state === 'void' ? tr('Đã hủy', 'Cancelled') :
            saveError ? (mode === 'copy' ? tr('Thử tạo bản sao lại', 'Retry copy') : tr('Thử ghi lại', 'Retry save')) :
            mode === 'copy' ? tr('Tạo bản sao', 'Create copy') : tr('Ghi vào tài liệu này', 'Write to this document')
          return <button type="button" className={btnClass} disabled={!canClick} aria-live="polite"
            onClick={() => void submitSave(current, outputDoc.draft.id, mode === 'copy' ? copyTitle : outputDoc.title)}>
            {icon}<span>{label}</span>
          </button>
        })()}
        {previewJob?.state === 'done' && <button className="button primary" onClick={() => void showLibraryResult(previewJob).catch(problem)}>
          {tr('Về Thư viện mẫu', 'Back to Template library')}</button>}
      </div>
    </section>
  }
}

createRoot(document.getElementById('root')!).render(<App/>)
