import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeftRight, ArrowRight, Check, FileSpreadsheet, FileText, Menu, Printer } from 'lucide-react'
import { NumberValue } from '../core/formula.ts'
import { words } from '../core/words.ts'
import type { Language } from '../core/words.ts'
import { api } from './api.ts'
import { BillingPanel } from './billing-panel.tsx'
import { Brand } from './brand-mark.tsx'
import type { Translate } from './field-editor.tsx'
import type { PublicPath } from './public-routes.ts'
import './public.css'

type PublicPlans = {
  premium: { amount: number; days: number; quota: number; currency: 'VND' } | null
  pilot: boolean
  checkout: boolean
  policies: { terms: string; privacy: string; refund: string; seller: string; support: string }
}

type DemoBatchRow = {
  id: string
  contractNo: string
  customer: string
  amount: string
}

const initialBatchRows: DemoBatchRow[] = [
  { id: 'r1', contractNo: '126', customer: 'Công ty TNHH Minh An', amount: '15000000' },
  { id: 'r2', contractNo: '127', customer: '', amount: '24500000' },
  { id: 'r3', contractNo: '128', customer: 'Công ty Cổ phần Thành Công', amount: '9800000' },
]

function Link({
  href,
  navigate,
  current,
  className,
  onClick,
  children,
}: {
  href: PublicPath
  navigate: (path: PublicPath) => void
  current?: PublicPath
  className?: string
  onClick?: () => void
  children: ReactNode
}) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    onClick?.()
    navigate(href)
  }
  return (
    <a href={href} className={className} aria-current={current === href ? 'page' : undefined} onClick={handleClick}>
      {children}
    </a>
  )
}

function PublicHeader({
  path,
  lang,
  setLang,
  tr,
  signedIn,
  navigate,
  openAuth,
  enterApp,
}: {
  path: PublicPath
  lang: Language
  setLang: (value: Language) => void
  tr: Translate
  signedIn: boolean
  navigate: (target: PublicPath) => void
  openAuth: (mode: 'login' | 'register') => void
  enterApp: () => void
}) {
  const menuId = useId()
  const menuRef = useRef<HTMLUListElement>(null)
  const navTarget: PublicPath = path === '/gioi-thieu' ? '/gioi-thieu' : '/'

  useEffect(() => {
    const media = window.matchMedia('(max-width: 820px)')
    function syncPopover() {
      const el = menuRef.current
      if (!el) return
      if (media.matches) el.setAttribute('popover', 'auto')
      else el.removeAttribute('popover')
    }
    syncPopover()
    media.addEventListener('change', syncPopover)
    return () => media.removeEventListener('change', syncPopover)
  }, [])

  function closeMenu() {
    const el = menuRef.current as (HTMLUListElement & { hidePopover?: () => void }) | null
    if (el && el.hasAttribute('popover')) {
      try { el.hidePopover?.() } catch { /* Ignore if already closed. */ }
    }
  }

  const navLinks: Array<[PublicPath, string]> = [
    [navTarget, tr('Giới thiệu', 'Overview')],
    ['/bang-gia', tr('Bảng giá', 'Pricing')],
    ['/huong-dan', tr('Hướng dẫn & Demo', 'Guide & Demo')],
    ['/ho-tro', tr('Hỗ trợ', 'Support')],
  ]

  return (
    <header className="public-header">
      <a className="skip-link" href="#public-main">
        {tr('Chuyển tới nội dung chính', 'Skip to main content')}
      </a>
      <div className="public-header-inner">
        <Link href="/" navigate={navigate} className="brand public-brand">
          <Brand size={38} />
        </Link>

        <nav className="public-nav" aria-label={tr('Điều hướng chính', 'Primary')}>
          <button
            type="button"
            className="button subtle public-menu-trigger"
            aria-controls={menuId}
            {...({ popovertarget: menuId, popovertargetaction: 'toggle' } as Record<string, string>)}
          >
            <Menu size={18} aria-hidden="true" />
            <span>{tr('Menu', 'Menu')}</span>
          </button>
          <ul id={menuId} ref={menuRef} className="public-nav-list">
            {navLinks.map(([href, label]) => (
              <li key={href}>
                <Link href={href} current={path} navigate={navigate} onClick={closeMenu}>
                  {label}
                </Link>
              </li>
            ))}
            <li className="public-nav-lang">
              <label className="language public-menu-lang">
                <span>{tr('Ngôn ngữ', 'Language')}</span>
                <select value={lang} onChange={event => { setLang(event.target.value as Language); closeMenu() }}>
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </label>
            </li>
          </ul>
        </nav>

        <div className="public-header-actions">
          <label className="language public-header-lang">
            <span className="sr-only">{tr('Ngôn ngữ giao diện', 'Interface language')}</span>
            <select value={lang} onChange={event => setLang(event.target.value as Language)}>
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </label>
          {signedIn ? (
            <button type="button" className="button primary" onClick={enterApp}>
              {tr('Vào ứng dụng', 'Open workspace')}
            </button>
          ) : (
            <>
              <button type="button" className="button subtle" onClick={() => openAuth('login')}>
                {tr('Đăng nhập', 'Sign in')}
              </button>
              <button type="button" className="button primary public-try-cta" onClick={() => openAuth('register')}>
                {tr('Dùng thử', 'Try free')}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function ContractComparisonSheet({
  blank,
  tr,
  contractNo,
  customerName,
  formattedDate,
  formattedTotal,
}: {
  blank: boolean
  tr: Translate
  contractNo: string
  customerName: string
  formattedDate: string
  formattedTotal: string
}) {
  const token = (label: string, value: string, fallback: string) => blank
    ? <span className="compare-blank-token">{label}</span>
    : <span className="demo-mark compare-doc-val">{value || fallback}</span>

  return (
    <div className={'compare-doc' + (blank ? ' compare-doc-overlay' : '')} aria-hidden={blank || undefined}>
      <div className="compare-doc-title">
        <strong>{tr('HỢP ĐỒNG DỊCH VỤ', 'SERVICE CONTRACT')}</strong>
      </div>
      <div className="compare-doc-row">
        <strong>{tr('Số hợp đồng:', 'Contract no.:')}</strong>
        <div>{token(tr('[Số hợp đồng]', '[Contract no.]'), contractNo, '126')}</div>
      </div>
      <div className="compare-doc-row">
        <strong>{tr('Ngày ký:', 'Signing date:')}</strong>
        <div>{token(tr('[Ngày ký]', '[Signing date]'), formattedDate, '02/12/2026')}</div>
      </div>
      <div className="compare-doc-row">
        <strong>{tr('Khách hàng:', 'Client:')}</strong>
        <div>{token(tr('[Tên khách hàng]', '[Client name]'), customerName, tr('Công ty TNHH An Khang', 'An Khang Co.'))}</div>
      </div>
      <div className="compare-doc-row">
        <strong>{tr('Giá trị:', 'Total value:')}</strong>
        <div>{token(tr('[Thành tiền]', '[Total amount]'), formattedTotal + ' VND', '3.750.000 VND')}</div>
      </div>
      <div className="compare-doc-sign">
        <span>{tr('Bên A:', 'Client:')} {blank ? <span className="compare-blank-token">{tr('[Khách hàng]', '[Client]')}</span> : <strong>{customerName || '—'}</strong>}</span>
        <span>{tr('Bên B · Đã ký', 'Provider · Signed')}</span>
      </div>
    </div>
  )
}

function DemoSection({ lang, tr, signedIn, openAuth, enterApp, serviceContract = false }: {
  lang: Language
  tr: Translate
  signedIn: boolean
  openAuth: (mode: 'login' | 'register') => void
  enterApp: () => void
  serviceContract?: boolean
}) {
  const [demoTab, setDemoTab] = useState<'docs' | 'sheets'>(() => {
    const demo = new URLSearchParams(window.location.search).get('demo')
    return !serviceContract && demo === 'csv' ? 'sheets' : 'docs'
  })
  const [contractNo, setContractNo] = useState('126')
  const [customerName, setCustomerName] = useState('Công ty TNHH An Khang')
  const [unitPrice, setUnitPrice] = useState('1250000')
  const [quantity, setQuantity] = useState('3')
  const [signDate, setSignDate] = useState('2026-12-02')
  const [wordsLang, setWordsLang] = useState<Language>(lang)
  const [batchRows, setBatchRows] = useState<DemoBatchRow[]>(initialBatchRows)
  const [sweepField, setSweepField] = useState<'contract' | 'customer' | 'amount' | 'date' | null>(null)
  const [sweepTick, setSweepTick] = useState(0)
  const sweepTimer = useRef<number | undefined>(undefined)
  const [comparePos, setComparePos] = useState(50)
  const compareFrameRef = useRef<HTMLDivElement>(null)
  const compareRangeId = useId()

  useEffect(() => () => window.clearTimeout(sweepTimer.current), [])

  function scheduleSweep(field: 'contract' | 'customer' | 'amount' | 'date') {
    window.clearTimeout(sweepTimer.current)
    sweepTimer.current = window.setTimeout(() => {
      setSweepField(field)
      setSweepTick(tick => tick + 1)
    }, 260)
  }

  function markClass(field: 'contract' | 'customer' | 'amount' | 'date') {
    if (sweepField !== field) return 'demo-mark'
    return sweepTick % 2 === 0 ? 'demo-mark is-sweeping-a' : 'demo-mark is-sweeping-b'
  }

  function startCompareDrag(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    const frame = compareFrameRef.current
    if (!frame) return
    const updateFromClientX = (clientX: number) => {
      const rect = frame.getBoundingClientRect()
      if (!rect.width) return
      const pct = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)))
      setComparePos(pct)
    }
    updateFromClientX(event.clientX)
    const onMove = (moveEvent: globalThis.PointerEvent) => updateFromClientX(moveEvent.clientX)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const parsedCalculation = (() => {
    try {
      const price = new NumberValue(unitPrice.trim() || '0')
      const qty = new NumberValue(quantity.trim() || '0')
      const total = price.times(qty)
      const formattedTotal = new Intl.NumberFormat(wordsLang === 'vi' ? 'vi-VN' : 'en-US').format(Number(total.toFixed(0)))
      const spelled = words(total, { language: wordsLang, currency: 'VND', capitalize: true, exact: true })
      return { ok: true as const, total: total.toFixed(0), formattedTotal, spelled }
    } catch {
      return {
        ok: false as const,
        total: '0',
        formattedTotal: '0',
        spelled: tr('Nhập số hợp lệ để tính tổng và đọc thành chữ.', 'Enter valid numbers to calculate and spell out.'),
      }
    }
  })()

  const formattedDate = (() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(signDate)
    if (!match) return signDate
    return wordsLang === 'vi' ? `${match[3]}/${match[2]}/${match[1]}` : `${match[1]}-${match[2]}-${match[3]}`
  })()

  const validRows = batchRows.filter(row => row.contractNo.trim() && row.customer.trim() && /^\d+(\.\d+)?$/.test(row.amount.trim()))
  const invalidCount = batchRows.length - validRows.length
  const contractPreview = <>
    <p>
      <strong>{tr('HỢP ĐỒNG DỊCH VỤ SỐ', 'SERVICE CONTRACT NO.')}</strong>{' '}
      <span className={markClass('contract')}>{contractNo || '125'}</span>
    </p>
    <p>
      {tr('Ngày ký:', 'Date:')} <span className={markClass('date')}>{formattedDate}</span>
    </p>
    <p>
      {tr('Bên A (Khách hàng):', 'Client:')} <span className={markClass('customer')}>{customerName || tr('(trống)', '(blank)')}</span>
    </p>
    <p>
      {tr('Giá trị hợp đồng:', 'Contract total:')}{' '}
      <span className={markClass('amount')}>{parsedCalculation.formattedTotal} VND</span>{' '}
      ({tr('Bằng chữ:', 'In words:')} <span className={markClass('amount')}>{parsedCalculation.spelled}</span>)
    </p>
    <p>
      {tr('Đại diện Bên A:', 'Client representative:')}{' '}
      <span className={markClass('customer')}>{customerName || tr('(trống)', '(blank)')}</span>
    </p>
    <p className="muted">
      {tr('Ghi chú tĩnh (không đánh dấu nên giữ nguyên):', 'Unmarked text (preserved untouched):')}{' '}
      <span className="demo-static-note">{tr('125 · Phụ lục tiêu chuẩn', '125 · Standard appendix')}</span>
    </p>
  </>

  return (
    <section className="stack" aria-labelledby="demo-heading">
      <div className="public-page-head">
        <h2 id="demo-heading">{serviceContract ? tr('Thử điền hợp đồng', 'Try filling the contract') :
          tr('Demo tương tác bằng Docs và Sheets giả', 'Interactive demo with sample Docs & Sheets')}</h2>
        <p className="muted">
          {tr(
            'Dữ liệu mẫu dưới đây chạy trực tiếp bằng bộ tính Decimal và đọc tiền VI/EN của LENEP trên trình duyệt, không cần kết nối tài khoản Google.',
            'This sample runs directly in your browser using LENEP’s Decimal and VI/EN number-to-words engine without connecting a Google account.',
          )}
        </p>
      </div>

      {!serviceContract && <div className="demo-tabs" role="tablist" aria-label={tr('Chế độ demo', 'Demo mode')}>
        <button type="button" role="tab" aria-selected={demoTab === 'docs'} onClick={() => setDemoTab('docs')}>
          <FileText size={16} style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} aria-hidden="true" />
          {tr('Demo Google Docs giả (1 tài liệu)', 'Sample Google Docs (single copy)')}
        </button>
        <button type="button" role="tab" aria-selected={demoTab === 'sheets'} onClick={() => setDemoTab('sheets')}>
          <FileSpreadsheet size={16} style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} aria-hidden="true" />
          {tr('Demo Sheets / CSV giả (Xuất hàng loạt)', 'Sample Sheets / CSV (batch export)')}
        </button>
      </div>}

      {demoTab === 'docs' ? (
        <div className="stack">
        <div className="demo-grid">
          <div className="card public-card">
            <h3>{tr('1. Nhập dữ liệu cho các trường đã đánh dấu', '1. Enter values for marked fields')}</h3>
            <div className="stack">
              <label>
                {tr('Số hợp đồng', 'Contract number')}
                <input value={contractNo} onChange={event => { setContractNo(event.target.value); scheduleSweep('contract') }} maxLength={40} />
              </label>
              <label>
                {tr('Tên khách hàng (dùng chung 2 vị trí)', 'Customer name (linked to 2 locations)')}
                <input value={customerName} onChange={event => { setCustomerName(event.target.value); scheduleSweep('customer') }} maxLength={120} />
              </label>
              <div className="settings-grid">
                <label>
                  {tr('Đơn giá (VND)', 'Unit price (VND)')}
                  <input value={unitPrice} inputMode="decimal" onChange={event => { setUnitPrice(event.target.value); scheduleSweep('amount') }} />
                </label>
                <label>
                  {tr('Số lượng', 'Quantity')}
                  <input value={quantity} inputMode="decimal" onChange={event => { setQuantity(event.target.value); scheduleSweep('amount') }} />
                </label>
              </div>
              <div className="settings-grid">
                <label>
                  {tr('Ngày ký', 'Signing date')}
                  <input type="date" value={signDate} onChange={event => { setSignDate(event.target.value); scheduleSweep('date') }} />
                </label>
                <label>
                  {tr('Ngôn ngữ đọc tiền', 'Amount words language')}
                  <select value={wordsLang} onChange={event => { setWordsLang(event.target.value as Language); scheduleSweep('amount') }}>
                    <option value="vi">Tiếng Việt</option>
                    <option value="en">English</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          <div className="card public-card">
            <h3>{tr('2. Bản xem trước Google Docs giả', '2. Sample Google Docs preview')}</h3>
            <div className="demo-doc-preview">{contractPreview}</div>
            {serviceContract && <div className="auth-actions">
              <button type="button" className="button subtle" disabled={!parsedCalculation.ok} onClick={() => window.print()}>
                <Printer size={16} aria-hidden="true" />{tr('In hoặc lưu PDF bản thử', 'Print or save sample as PDF')}
              </button>
            </div>}
            {serviceContract && parsedCalculation.ok && createPortal(
              <article className="service-contract-print">
                <p className="service-contract-print-label">{tr('Bản dùng thử', 'Sample copy')}</p>
                {contractPreview}
              </article>,
              document.body,
            )}
            <div className="table-wrap">
              <table className="review-table">
                <thead>
                  <tr>
                    <th scope="col">{tr('Trường', 'Field')}</th>
                    <th scope="col">{tr('Giá trị gốc giả', 'Sample before')}</th>
                    <th scope="col">{tr('Kết quả dự kiến', 'Expected after')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{tr('Số hợp đồng', 'Contract no.')}</th>
                    <td>125</td>
                    <td><span className="new-value">{contractNo || tr('(trống)', '(blank)')}</span></td>
                  </tr>
                  <tr>
                    <th scope="row">{tr('Thành tiền (Đơn giá × SL)', 'Total (Price × Qty)')}</th>
                    <td>3,000,000 VND</td>
                    <td><span className="new-value">{parsedCalculation.formattedTotal} VND</span></td>
                  </tr>
                  <tr>
                    <th scope="row">{tr('Tiền bằng chữ', 'Amount in words')}</th>
                    <td>Ba triệu đồng chẵn</td>
                    <td><span className="new-value">{parsedCalculation.spelled}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <section className="card public-card compare-section" aria-labelledby="compare-heading">
          <div className="compare-head">
            <div>
              <h3 id="compare-heading">{tr('3. So sánh Mẫu trống và Bản đã điền', '3. Compare Blank Template vs. Filled Copy')}</h3>
              <small className="muted">
                {tr('Kéo thanh phân cách hoặc dùng phím mũi tên để đối chiếu lề, tiêu đề và chữ ký giữ nguyên vị trí.',
                  'Drag the divider or use arrow keys to verify margins, headings, and signatures stay aligned.')}
              </small>
            </div>
            <div className="compare-legend" aria-hidden="true">
              <span className="compare-pill">{tr('Mẫu trống', 'Blank template')} ({comparePos}%)</span>
              <span className="compare-pill is-filled">{tr('Bản đã điền', 'Filled copy')} ({100 - comparePos}%)</span>
            </div>
          </div>

          <div
            ref={compareFrameRef}
            className="compare-frame"
            style={{ '--pos': `${comparePos}%` } as CSSProperties}
          >
            <ContractComparisonSheet
              blank={false}
              tr={tr}
              contractNo={contractNo}
              customerName={customerName}
              formattedDate={formattedDate}
              formattedTotal={parsedCalculation.formattedTotal}
            />
            <ContractComparisonSheet
              blank={true}
              tr={tr}
              contractNo={contractNo}
              customerName={customerName}
              formattedDate={formattedDate}
              formattedTotal={parsedCalculation.formattedTotal}
            />
            <div className="compare-divider" aria-hidden="true">
              <button
                type="button"
                className="compare-handle"
                tabIndex={-1}
                aria-hidden="true"
                onPointerDown={startCompareDrag}
              >
                <ArrowLeftRight size={18} />
              </button>
            </div>
          </div>

          <div className="compare-control">
            <label htmlFor={compareRangeId} className="sr-only">
              {tr('So sánh mẫu trống và bản đã điền', 'Compare blank template and filled document')}
            </label>
            <input
              id={compareRangeId}
              type="range"
              className="compare-range"
              min={0}
              max={100}
              step={1}
              value={comparePos}
              aria-valuetext={tr(
                `Hiển thị ${comparePos}% mẫu trống và ${100 - comparePos}% bản đã điền`,
                `Showing ${comparePos}% blank template and ${100 - comparePos}% filled copy`,
              )}
              style={{ '--attr-min': 0, '--attr-max': 100, '--control-value': comparePos } as CSSProperties}
              onChange={event => setComparePos(Number(event.target.value))}
            />
            <div className="compare-control-labels" aria-hidden="true">
              <span>{tr('← Sang trái để xem Bản đã điền', '← Drag left for Filled copy')}</span>
              <span>{tr('Sang phải để xem Mẫu trống →', 'Drag right for Blank template →')}</span>
            </div>
          </div>
        </section>
        </div>
      ) : (
        <div className="card public-card">
          <h3>{tr('Bảng nguồn Google Sheets / CSV giả (3 dòng)', 'Sample Google Sheets / CSV source (3 rows)')}</h3>
          <p className="muted">
            {tr(
              'Thử điền tên khách hàng còn trống ở dòng #2 để thấy LENEP tự động kiểm tra và cập nhật số lượng bản sao sẽ tạo.',
              'Fill in the blank customer name on row #2 to see LENEP validate rows and update the export count.',
            )}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr('Dòng', 'Row')}</th>
                  <th scope="col">{tr('Số hợp đồng', 'Contract no.')}</th>
                  <th scope="col">{tr('Khách hàng (bắt buộc)', 'Customer (required)')}</th>
                  <th scope="col">{tr('Tổng tiền (VND)', 'Total (VND)')}</th>
                  <th scope="col">{tr('Trạng thái kiểm tra', 'Validation status')}</th>
                </tr>
              </thead>
              <tbody>
                {batchRows.map((row, index) => {
                  const missingCustomer = !row.customer.trim()
                  const validAmount = /^\d+(\.\d+)?$/.test(row.amount.trim())
                  const rowOk = !!row.contractNo.trim() && !missingCustomer && validAmount
                  return (
                    <tr key={row.id}>
                      <th scope="row">#{index + 1}</th>
                      <td>
                        <input
                          aria-label={tr(`Số hợp đồng dòng ${index + 1}`, `Contract no. row ${index + 1}`)}
                          value={row.contractNo}
                          onChange={event => setBatchRows(rows => rows.map(item => item.id === row.id ? { ...item, contractNo: event.target.value } : item))}
                        />
                      </td>
                      <td>
                        <input
                          className={missingCustomer ? 'demo-sheet-cell-error' : undefined}
                          aria-label={tr(`Khách hàng dòng ${index + 1}`, `Customer row ${index + 1}`)}
                          placeholder={tr('Nhập tên khách hàng…', 'Enter customer name…')}
                          value={row.customer}
                          onChange={event => setBatchRows(rows => rows.map(item => item.id === row.id ? { ...item, customer: event.target.value } : item))}
                        />
                      </td>
                      <td>
                        <input
                          className={!validAmount ? 'demo-sheet-cell-error' : undefined}
                          aria-label={tr(`Tổng tiền dòng ${index + 1}`, `Total row ${index + 1}`)}
                          value={row.amount}
                          onChange={event => setBatchRows(rows => rows.map(item => item.id === row.id ? { ...item, amount: event.target.value } : item))}
                        />
                      </td>
                      <td>
                        {rowOk ? (
                          <span className="new-value">{tr('Hợp lệ · Tạo bản sao', 'Ready · Will copy')}</span>
                        ) : (
                          <span className="field-error">{tr('Thiếu trường bắt buộc', 'Missing required field')}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className={invalidCount > 0 ? 'notice' : 'notice success'} role="status">
            {invalidCount > 0 ? (
              <span>
                {tr(
                  `Tìm thấy ${validRows.length} dòng hợp lệ và ${invalidCount} dòng cần sửa. Khi xuất thật, LENEP tạo ${validRows.length} bản sao và giữ lại dòng lỗi để chuyển sang nháp mới.`,
                  `Found ${validRows.length} valid rows and ${invalidCount} row(s) needing fixes. During a real export, LENEP creates ${validRows.length} copies and keeps error rows to move into a new draft.`,
                )}
              </span>
            ) : (
              <span>
                <Check size={16} aria-hidden="true" style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} />
                {tr(
                  `Tất cả ${validRows.length} dòng hợp lệ — sẵn sàng tạo ${validRows.length} bản sao Google Docs độc lập.`,
                  `All ${validRows.length} rows are valid — ready to create ${validRows.length} separate Google Docs copies.`,
                )}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="auth-actions">
        {signedIn ? (
          <button type="button" className="button primary" onClick={enterApp}>
            {tr('Mở không gian làm việc của tôi', 'Open my workspace')}<ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <>
            <button type="button" className="button primary" onClick={() => openAuth('register')}>
              {tr('Tạo tài khoản và dùng thử ngay', 'Create an account & try now')}<ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="button subtle" onClick={() => openAuth('login')}>
              {tr('Đã có tài khoản? Đăng nhập', 'Already have an account? Sign in')}
            </button>
          </>
        )}
      </div>
    </section>
  )
}

export function PublicPages({
  path,
  lang,
  setLang,
  tr,
  signedIn,
  navigate,
  openAuth,
  enterApp,
  refreshSession,
}: {
  path: PublicPath
  lang: Language
  setLang: (value: Language) => void
  tr: Translate
  signedIn: boolean
  navigate: (target: PublicPath) => void
  openAuth: (mode: 'login' | 'register') => void
  enterApp: () => void
  refreshSession: () => Promise<void>
}) {
  const [plans, setPlans] = useState<PublicPlans>()
  const [heroFilled, setHeroFilled] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const heroCardRef = useRef<HTMLDivElement>(null)
  const sheetsCardRef = useRef<HTMLElement>(null)

  useEffect(() => {
    api<PublicPlans>('billing/plans', lang).then(setPlans).catch(() => {})
  }, [lang])

  useEffect(() => {
    if (heroFilled) return
    const timer = window.setTimeout(() => setHeroFilled(true), 650)
    return () => window.clearTimeout(timer)
  }, [heroFilled])

  function handleHeroPointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = heroCardRef.current
    if (!el || event.pointerType === 'touch') return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
    el.style.setProperty('--my', `${event.clientY - rect.top}px`)
    el.style.setProperty('--spot-opacity', '1')
  }

  function handleHeroPointerLeave() {
    heroCardRef.current?.style.setProperty('--spot-opacity', '0')
  }

  function handleSheetsPointerMove(event: PointerEvent<HTMLElement>) {
    const el = sheetsCardRef.current
    if (!el || event.pointerType === 'touch') return
    const rect = el.getBoundingClientRect()
    const cellX = Math.floor((event.clientX - rect.left) / 26) * 26
    const cellY = Math.floor((event.clientY - rect.top) / 26) * 26
    el.style.setProperty('--cell-x', `${cellX}px`)
    el.style.setProperty('--cell-y', `${cellY}px`)
    el.style.setProperty('--grid-hover', '1')
  }

  function handleSheetsPointerLeave() {
    sheetsCardRef.current?.style.setProperty('--grid-hover', '0')
  }

  const sellerName = plans?.policies.seller || 'LENEP'
  const supportEmail = plans?.policies.support || ''

  function renderHome() {
    return (
      <>
        <section className="public-hero">
          <div className="public-hero-dots" aria-hidden="true" />
          <div className="public-hero-copy">
            <h1>
              {tr(
                'Điền mẫu Google Docs nhanh, giữ nguyên định dạng.',
                'Fill Google Docs templates without breaking layout.',
              )}
            </h1>
            <p className="public-lead">
              {tr(
                'Chọn vùng cần thay ngay trên Docs, xem trước rõ ràng rồi xuất bản sao hoặc hàng loạt từ Sheets và CSV.',
                'Mark regions on Docs, preview every change, and export single copies or batches from Sheets and CSV.',
              )}
            </p>
            <div className="auth-actions">
              {signedIn ? (
                <button type="button" className="button primary cta-interactive" onClick={enterApp}>
                  <span>{tr('Vào khu làm việc', 'Open workspace')}</span><ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="button primary cta-interactive" onClick={() => openAuth('register')}>
                  <span>{tr('Dùng thử miễn phí', 'Try for free')}</span><ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
              <Link href="/huong-dan" navigate={navigate} className="button subtle cta-secondary">
                {tr('Xem demo', 'Try demo')}
              </Link>
              {!signedIn && (
                <button type="button" className="link-button" onClick={() => openAuth('login')}>
                  {tr('Đăng nhập', 'Sign in')}
                </button>
              )}
            </div>
          </div>

          <div className="hero-paper-stage">
            <div className="hero-paper-back hero-paper-back-1" aria-hidden="true" />
            <div className="hero-paper-back hero-paper-back-2" aria-hidden="true" />
            <div
              ref={heroCardRef}
              className="public-hero-card"
              aria-label={tr('Ví dụ điền mẫu hợp đồng', 'Sample contract fill')}
              onPointerMove={handleHeroPointerMove}
              onPointerLeave={handleHeroPointerLeave}
            >
              <div className="hero-card-glow" aria-hidden="true" />
              <small>{tr('Bản sao #126 · Tự động giữ kiểu chữ gốc', 'Copy #126 · Original styling preserved')}</small>
              <div className="public-doc-sample">
                <p><strong>{tr('HỢP ĐỒNG DỊCH VỤ SỐ', 'SERVICE CONTRACT NO.')}</strong> <span className="demo-mark">126</span></p>
                <p className="hero-contract-line">
                  <span>{tr('Tên khách hàng:', 'Client name:')}</span>
                  <span className="hero-client-slot">
                    {heroFilled
                      ? <span className="demo-mark hero-mark-filled">{tr('Công ty Minh An', 'Minh An Co.')}</span>
                      : <span className="hero-placeholder">{tr('Tên khách hàng', 'Client name')}</span>}
                  </span>
                </p>
                <p>{tr('Ngày ký:', 'Signing date:')} <strong>02/12/2026</strong></p>
                <p>{tr('Tổng cộng:', 'Total:')} <span className="demo-mark">{tr('3.750.000 đ', '3,750,000 VND')}</span></p>
                <div className="hero-doc-sign">
                  <span>{tr('Đại diện Bên A', 'Client')}</span>
                  <span>{tr('Chữ ký & đóng dấu', 'Signature & stamp')}</span>
                </div>
              </div>
              <Link href="/bang-gia" navigate={navigate} className="link-button">
                {plans?.pilot
                  ? tr('Đang mở dùng thử Premium miễn phí →', 'Premium is free during testing →')
                  : tr('Xem bảng giá →', 'View pricing →')}
              </Link>
            </div>
          </div>
        </section>

        <section className="stack" aria-labelledby="how-it-works">
          <h2 id="how-it-works">{tr('3 bước tạo tài liệu đầu tiên', '3 steps to your first document')}</h2>
          <div className="public-grid">
            {[
              [
                tr('Chọn & đánh dấu trên Docs', 'Select & mark on Docs'),
                tr('Bôi đen đoạn chữ cần thay ngay trên tài liệu. LENEP chỉ truy cập tệp bạn chọn.', 'Highlight text to replace directly in your document. LENEP only accesses files you pick.'),
              ],
              [
                tr('Nhập dữ liệu & xem trước', 'Fill & preview changes'),
                tr('Tự tính công thức, đọc tiền thành chữ và đối chiếu Trước / Sau trước khi ghi.', 'Auto-calculate formulas, spell amounts in words, and verify Before / After values.'),
              ],
              [
                tr('Xuất bản sao hoặc hàng loạt từ Sheets', 'Export copies or batches from Sheets'),
                tr('Lưu thành bản sao mới giữ nguyên mẫu gốc, hoặc xuất nhiều tệp từ Google Sheets và CSV.', 'Save clean copies without altering the template, or batch export from Google Sheets and CSV.'),
              ],
            ].map(([heading, body], index) => {
              const isSheetsFeature = index === 2
              return (
                <article
                  key={heading}
                  ref={isSheetsFeature ? sheetsCardRef : undefined}
                  className={'card public-card' + (isSheetsFeature ? ' interactive-sheets-card' : '')}
                  onPointerMove={isSheetsFeature ? handleSheetsPointerMove : undefined}
                  onPointerLeave={isSheetsFeature ? handleSheetsPointerLeave : undefined}
                >
                  {isSheetsFeature && (
                    <div className="sheets-grid-bg" aria-hidden="true">
                      <div className="sheets-grid-cell" />
                    </div>
                  )}
                  <div className="public-step-badge" aria-hidden="true">{index + 1}</div>
                  <h3>{heading}</h3>
                  <p>{body}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section className="card public-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div className="stack" style={{ gap: 4 }}>
            <h2>{tr('Miễn phí cho từng tài liệu · Premium cho xuất hàng loạt', 'Free for single docs · Premium for batch exports')}</h2>
            <p className="muted">
              {tr('Xem hướng dẫn chi tiết, thử với Docs/Sheets giả hoặc kiểm tra bảng giá hiện hành.', 'See the step-by-step guide, try the sample Docs/Sheets demo, or check current pricing.')}
            </p>
          </div>
          <div className="auth-actions">
            <Link href="/huong-dan" navigate={navigate} className="button subtle">{tr('Hướng dẫn & Demo', 'Guide & Demo')}</Link>
            <Link href="/bang-gia" navigate={navigate} className="button primary">{tr('Xem bảng giá', 'View pricing')}</Link>
          </div>
        </section>
      </>
    )
  }

  function renderPricing() {
    return (
      <>
        <div className="public-page-head">
          <h1>{tr('Bảng giá LENEP', 'LENEP Pricing')}</h1>
          <p className="muted">
            {tr(
              'Miễn phí cho cập nhật từng tài liệu. Chọn gói Premium trả trước theo kỳ khi cần Gợi ý đánh dấu và Xuất hàng loạt — không tự động gia hạn.',
              'Free for single-document updates. Choose a prepaid Premium term for mark suggestions and batch exports — no auto-renewal.',
            )}
          </p>
        </div>

        <BillingPanel
          lang={lang}
          tr={tr}
          signedIn={signedIn}
          returned="plans"
          refresh={refreshSession}
          signIn={() => openAuth('login')}
        />

        <section className="card public-card">
          <h2>{tr('Quy tắc tính lượt và gia hạn', 'How quota and renewals work')}</h2>
          <ul>
            <li>
              <strong>{tr('Tính lượt trên tổng thời gian gói:', 'Quota covers the full term:')}</strong>{' '}
              {tr(
                '1 lượt = 1 tài liệu tạo thành công từ lô xuất. Định mức (100 / 600 / 1.500 lượt) dùng linh hoạt trong suốt kỳ hạn của gói, không giới hạn số lượt theo ngày.',
                '1 export = 1 document successfully created from a batch. Your quota applies across the entire term with no daily cap.',
              )}
            </li>
            <li>
              <strong>{tr('Gia hạn chủ động:', 'Manual renewal:')}</strong>{' '}
              {tr(
                'Không tự động trừ tiền. Nếu mua gia hạn trước khi hết hạn, ngày hiệu lực mới được cộng nối tiếp vào cuối kỳ hiện tại.',
                'No automatic recurring charges. Renewing early extends from the end of your active term.',
              )}
            </li>
            <li>
              <strong>{tr('Hoàn tiền trong 7 ngày:', '7-day refund:')}</strong>{' '}
              {tr(
                'Hoàn 100% nếu phát sinh lỗi kỹ thuật hoặc thanh toán nhầm và chưa dùng lượt xuất nào.',
                '100% refund within 7 days for technical issues or mistaken payments with zero exports used.',
              )}
            </li>
          </ul>
          <div className="auth-actions">
            <Link href="/huong-dan" navigate={navigate} className="button subtle">
              {tr('Xem demo Docs / Sheets giả', 'Try interactive demo')}
            </Link>
            <Link href="/hoan-tien" navigate={navigate} className="link-button">
              {tr('Xem chính sách hoàn tiền →', 'Read refund policy →')}
            </Link>
          </div>
        </section>
      </>
    )
  }

  function renderGuide() {
    return (
      <>
        <div className="public-page-head">
          <h1>{tr('Hướng dẫn sử dụng và Demo LENEP', 'LENEP User Guide & Interactive Demo')}</h1>
          <p className="muted">
            {tr(
              'Từ lúc kết nối Google Drive đến khi tạo xong bản sao đầu tiên chỉ mất vài phút. Bạn có thể thử ngay với tài liệu và bảng dữ liệu giả ở bên dưới.',
              'Go from connecting Google Drive to creating your first document copy in minutes. Try the sample document and batch table below right away.',
            )}
          </p>
        </div>

        <section className="card public-card">
          <h2>{tr('Hướng dẫn nhanh cho tài liệu đầu tiên', 'Quick guide for your first template')}</h2>
          <ol>
            <li>
              <strong>{tr('Đăng nhập và kết nối Drive:', 'Sign in and connect Drive:')}</strong>{' '}
              {tr('Tạo tài khoản hoặc đăng nhập Google, sau đó vào Tài khoản → Kết nối Google Drive.', 'Create an account or sign in with Google, then connect Google Drive under Account.')}
            </li>
            <li>
              <strong>{tr('Mở Google Docs qua Picker:', 'Open Google Docs via Picker:')}</strong>{' '}
              {tr('Chọn tệp mẫu từ Drive của bạn. Với tệp chỉ đọc, bạn vẫn xem trước được hoặc tạo bản sao để đánh dấu.', 'Select your template from Drive. Read-only docs can still be previewed or copied to edit.')}
            </li>
            <li>
              <strong>{tr('Đánh dấu vị trí và lưu mẫu:', 'Mark regions and save template:')}</strong>{' '}
              {tr('Bôi đen đoạn chữ cần thay (hoặc dùng Chạm để chọn trên điện thoại / Tìm chữ), chọn kiểu dữ liệu và bấm Lưu mẫu.', 'Highlight text (or use Tap to select on mobile / Find text), set field types, and click Save template.')}
            </li>
            <li>
              <strong>{tr('Nhập dữ liệu, xem trước và lưu:', 'Enter values, preview, and save:')}</strong>{' '}
              {tr('Mở bảng Xem trước để đối chiếu Trước/Sau rồi chọn Lưu thành tài liệu mới hoặc Ghi vào tài liệu hiện có.', 'Open Preview to verify Before/After values, then save as a new document or update in place.')}
            </li>
          </ol>
        </section>

        <Link href="/mau-hop-dong-dich-vu" navigate={navigate} className="link-button">
          {tr('Thử riêng mẫu hợp đồng dịch vụ', 'Try the service contract template')}
        </Link>
        <DemoSection lang={lang} tr={tr} signedIn={signedIn} openAuth={openAuth} enterApp={enterApp} />
      </>
    )
  }

  function renderServiceContract() {
    return <>
      <div className="public-page-head">
        <h1>{tr('Mẫu hợp đồng dịch vụ Google Docs', 'Google Docs service contract template')}</h1>
        <p className="muted">{tr(
          'Đổi tên khách hàng một lần, xem cả hai vị trí trong hợp đồng cập nhật. Thử thêm số hợp đồng, ngày ký, đơn giá và số lượng bằng dữ liệu mẫu.',
          'Change a client name once and see both occurrences update. Try a contract number, signing date, rate, and quantity using sample data.',
        )}</p>
      </div>
      <DemoSection key="service-contract" lang={lang} tr={tr} signedIn={signedIn} openAuth={openAuth} enterApp={enterApp} serviceContract />
      <section className="card public-card">
        <h2>{tr('Dùng với tài liệu Google Docs của bạn', 'Use the same workflow with your Google Doc')}</h2>
        <ol>
          <li>{tr('Kết nối Drive rồi mở tài liệu có sẵn hoặc chọn Tạo hợp đồng mẫu để thử.', 'Connect Drive, open an existing document, or choose Create a sample contract.')}</li>
          <li>{tr('Đánh dấu các chỗ cần điền rồi lưu mẫu để dùng cho khách hàng tiếp theo.', 'Mark the fields to fill and save the template for the next client.')}</li>
          <li>{tr('Nhập giá trị, kiểm tra trước và sau, rồi tạo bản sao để giữ nguyên nội dung mẫu nguồn.', 'Enter values, check the before and after, and save a copy to preserve the source text.')}</li>
        </ol>
        <Link href="/bang-gia" navigate={navigate} className="link-button">{tr('Xem bảng giá nếu cần xuất hàng loạt', 'See pricing for batch export')}</Link>
      </section>
    </>
  }

  function renderSupport() {
    return (
      <>
        <div className="public-page-head">
          <h1>{tr('Hỗ trợ và Câu hỏi thường gặp', 'Support & Frequently Asked Questions')}</h1>
          <p className="muted">
            {tr(
              'Giải đáp về quyền truy cập Google Drive, quy trình xuất tài liệu, gói Premium và cách liên hệ khi cần đối soát.',
              'Answers about Google Drive permissions, document exports, Premium plans, and how to reach support.',
            )}
          </p>
        </div>

        <section className="card public-card" style={{ maxWidth: 820 }}>
          <h2>{tr('Kênh hỗ trợ kỹ thuật & đơn hàng', 'Technical & billing support')}</h2>
          <p>
            {supportEmail ? (
              <>
                {tr('Liên hệ qua email:', 'Contact email:')}{' '}
                <a href={'mailto:' + supportEmail}>{supportEmail}</a>
              </>
            ) : (
              tr(
                'Kênh email hỗ trợ chính thức sẽ được hiển thị tại đây khi mở bán thương mại chính thức.',
                'The official support email address will appear here once commercial checkout is enabled.',
              )
            )}
          </p>
          <p className="muted">
            {tr(
              'Thời gian phản hồi dự kiến: trong vòng 24 giờ làm việc. Khi gửi yêu cầu hỗ trợ về lô tài liệu hoặc đơn thanh toán, vui lòng kèm theo mã đơn hàng (#code) hoặc mã lô.',
              'Expected response time: within 24 business hours. When requesting help with a batch or payment order, please include your order code or batch ID.',
            )}
          </p>
        </section>

        <section className="public-faq" aria-label={tr('Câu hỏi thường gặp', 'Frequently asked questions')}>
          <details className="disclosure">
            <summary>{tr('LENEP có đọc toàn bộ Google Drive của tôi không?', 'Can LENEP read my entire Google Drive?')}</summary>
            <p>
              {tr(
                'Không. LENEP chỉ xin phạm vi quyền drive.file, nghĩa là ứng dụng chỉ truy cập được những tệp Google Docs / Google Sheets bạn chủ động chọn qua Google Picker hoặc các bản sao do chính LENEP tạo ra.',
                'No. LENEP requests only the per-file drive.file scope, so it can only access Google Docs or Google Sheets you explicitly select via Google Picker or copies created by LENEP.',
              )}
            </p>
          </details>
          <details className="disclosure">
            <summary>{tr('Khi ghi dữ liệu có làm mất chữ đậm, bảng biểu hay Phụ lục không?', 'Does writing replace bold styling, tables, or appendices?')}</summary>
            <p>
              {tr(
                'LENEP chỉ thay đúng tọa độ UTF-16 của vùng đã đánh dấu và giữ nguyên kiểu chữ, bảng, đầu trang, chân trang, ảnh nội tuyến và các tab khác. Trước khi ghi, hệ thống kiểm tra lại revision và dấu vân tay tài liệu.',
                'LENEP updates only the exact UTF-16 ranges you marked, preserving styles, tables, headers, footers, inline images, and other tabs while verifying document revisions before writing.',
              )}
            </p>
          </details>
          <details className="disclosure">
            <summary>{tr('Nếu kết nối bị gián đoạn giữa lúc đang tạo bản sao thì sao?', 'What happens if the connection drops while creating a copy?')}</summary>
            <p>
              {tr(
                'Mỗi lần lưu có mã idempotency riêng. Worker đối soát trong PostgreSQL sẽ tự kiểm tra lại kết quả trên Drive để tránh tạo trùng hoặc mất lượt, và thông báo trạng thái rõ ràng trong Lịch sử cập nhật.',
                'Every save uses a unique idempotency key. LENEP’s PostgreSQL reconciliation worker verifies Drive state to avoid duplicates and shows clear status in Update history.',
              )}
            </p>
          </details>
          <details className="disclosure">
            <summary>{tr('Gói Premium khác gì gói Miễn phí và tính hạn mức thế nào?', 'How does Premium differ from Free and how is quota counted?')}</summary>
            <p>
              {tr(
                'Gói Miễn phí cho phép đánh dấu và cập nhật từng tài liệu không giới hạn lượt cơ bản. Premium mở khóa Gợi ý đánh dấu tự động và Xuất hàng loạt từ bảng LENEP, CSV hoặc Google Sheets; mỗi dòng xuất thành công tính 1 lượt.',
                'Free covers single-document templates and updates. Premium adds automatic mark suggestions and batch exports from LENEP tables, CSV, or Google Sheets; each successfully exported row uses one quota unit.',
              )}
            </p>
          </details>
        </section>
      </>
    )
  }

  function renderTerms() {
    return (
      <article className="card public-article">
        <h1>{tr('Điều khoản sử dụng LENEP', 'LENEP Terms of Service')}</h1>
        <p className="muted">
          {tr('Đơn vị cung cấp và vận hành:', 'Provider & Operator:')} {sellerName} ·{' '}
          {tr('Địa chỉ: Yên Phong, Bắc Ninh', 'Address: Yen Phong, Bac Ninh')}
          {supportEmail ? (
            <> · {tr('Hỗ trợ:', 'Support:')} <a href={'mailto:' + supportEmail}>{supportEmail}</a></>
          ) : (
            <> · <Link href="/ho-tro" navigate={navigate}>{tr('Trang Hỗ trợ', 'Support page')}</Link></>
          )}
        </p>
        <p>
          {tr(
            'LENEP là công cụ web giúp bạn đánh dấu các vị trí biến trên Google Docs, kiểm tra quy tắc dữ liệu, xem trước kết quả và tạo bản sao mới hoặc xuất hàng loạt từ bảng LENEP, tệp CSV và Google Sheets. Khi cần hỗ trợ về tài khoản, vận hành hoặc đơn hàng, bạn có thể liên hệ qua trang ',
            'LENEP is a web tool that helps you mark variable ranges in Google Docs, validate data rules, review previews, and save single copies or batch exports from LENEP tables, CSV files, and Google Sheets. For account, technical, or order help, contact us via ',
          )}
          <Link href="/ho-tro" navigate={navigate}>{tr('Hỗ trợ', 'Support')}</Link>
          {supportEmail ? (
            <>
              {tr(' hoặc email ', ' or email ')}
              <a href={'mailto:' + supportEmail}>{supportEmail}</a>.
            </>
          ) : '.'}
        </p>

        <h2>{tr('1. Tài khoản và quyền sử dụng tài liệu', '1. Accounts and document authorization')}</h2>
        <ul>
          <li>
            {tr(
              'Bạn có trách nhiệm giữ bí mật mật khẩu tài khoản LENEP (tối thiểu 12 ký tự đối với tài khoản email/mật khẩu) và quản lý phiên đăng nhập trên thiết bị của mình. Nếu nghi ngờ lộ thông tin đăng nhập, hãy dùng Đổi mật khẩu trong Tài khoản và kết nối hoặc Quên mật khẩu ở màn hình đăng nhập.',
              'You are responsible for keeping your LENEP password confidential (12 to 256 characters for local accounts) and managing signed-in devices. If you suspect unauthorized access, use Change password under Account and connections or Forgot password on the sign-in screen.',
            )}
          </li>
          <li>
            {tr(
              'Bạn bảo đảm mình có đầy đủ quyền hợp pháp để mở, chỉnh sửa, sao chép và xuất các tệp Google Docs, Google Sheets hoặc tệp CSV đưa vào LENEP, kể cả khi tài liệu hoặc bảng dữ liệu có chứa thông tin cá nhân của khách hàng, nhân sự hay đối tác khác.',
              'You must ensure you have lawful authority to open, edit, copy, and export the Google Docs, Google Sheets, or CSV files you process with LENEP, including when those documents or tables contain personal data of clients, staff, or third parties.',
            )}
          </li>
          <li>
            {tr(
              'Không sử dụng LENEP cho nội dung vi phạm pháp luật, giả mạo danh tính hoặc tìm cách vượt qua giới hạn kỹ thuật của hệ thống và các API Google.',
              'Do not use LENEP to process unlawful content, impersonate others, or bypass technical safeguards and service limits of LENEP or Google APIs.',
            )}
          </li>
        </ul>

        <h2>{tr('2. Từ mẫu đến bản xuất', '2. From template to exported document')}</h2>
        <ul>
          <li>
            {tr(
              'Đánh dấu và Lưu cấu hình mẫu: Khi bạn lưu mẫu, LENEP ghi thêm các vùng đánh dấu có tên (NamedRange) vào đúng tệp Google Docs đang mở để định vị từng trường, đồng thời giữ nguyên văn bản hiển thị, kiểu chữ, bảng biểu, đầu trang, chân trang và các tab khác. Nếu tệp chỉ có quyền đọc, bạn có thể dùng Tạo bản sao để đánh dấu trên bản sao có quyền sửa.',
              'Marking & Saving template: Saving a template writes NamedRange markers directly into the open Google Doc so LENEP remembers exact field positions while keeping visible text, styles, tables, headers, footers, and other tabs intact. For read-only Docs, use Create editable copy first.',
            )}
          </li>
          <li>
            {tr(
              'Nhập dữ liệu và Xem trước: Hệ thống tính toán công thức, định dạng số, đọc tiền bằng chữ và ngày tháng, rồi khóa bản xem trước theo phiên bản (revision) và dấu vân tay của tài liệu. Trước khi ghi, LENEP kiểm tra lại để tránh ghi đè nếu tài liệu gốc vừa bị sửa bên ngoài.',
              'Entering values & Preview: LENEP evaluates formulas, number formats, spelled amounts, and dates, then pins the preview to the document revision and structural fingerprint so external edits are caught before writing.',
            )}
          </li>
          <li>
            {tr(
              'Tạo bản sao hay ghi trực tiếp: Chọn Lưu thành tài liệu mới (Tạo bản sao) hoặc chạy Xuất hàng loạt để tạo tệp Google Docs mới trên Drive — nội dung mẫu gốc được giữ nguyên. Chỉ khi bạn chọn Ghi vào tài liệu hiện có (Ghi vào tài liệu này) ở chế độ đơn lẻ, LENEP mới thay giá trị trực tiếp vào tệp đang mở; tùy chọn này không áp dụng khi có trường xuất trống.',
              'Copy vs. in-place write: Choosing Save as a new document (Create copy) or running Batch export creates new Google Docs files in Drive and leaves your source template content unchanged. Only Write to the existing document (Write to this document) in single-doc mode modifies the open file directly, and is unavailable when any field is set to export blank.',
            )}
          </li>
          <li>
            {tr(
              'Những điểm cần tự rà trước khi phát hành hợp đồng: Google Docs tự quyết định việc ngắt trang, và bản xem trước chỉ đối chiếu các vùng chữ đã đánh dấu (không đối chiếu ảnh nhúng hoặc thành phần API không trả về). Trước khi gửi hợp đồng hoặc tải PDF/ZIP cho khách hàng, bạn nên tự kiểm tra lại tên đối tác, số hợp đồng, số tiền bằng số và bằng chữ, ngày ký, các trường tùy chọn, cũng như từng dòng dữ liệu và tên tệp đích khi xuất hàng loạt (tối đa 100 dòng/lô).',
              'What to check before issuing a contract: Google Docs controls final page breaks, and preview verification covers marked text ranges rather than embedded images or elements omitted by the API. Before sending an output Doc, PDF, or batch ZIP, verify client names, contract numbers, amounts in figures and words, signing dates, optional fields, and each batch row and destination title/folder (up to 100 rows/batch).',
            )}
          </li>
        </ul>

        <h2>{tr('3. Gói dịch vụ và hạn mức', '3. Plans and export quota')}</h2>
        <ul>
          <li>
            {tr(
              'Gói Miễn phí hỗ trợ kết nối Google Drive, đánh dấu mẫu, xem trước, cập nhật từng tài liệu (tạo bản sao hoặc ghi trực tiếp) và tải PDF từng bản đã lưu.',
              'The Free plan lets you connect Google Drive, mark templates, preview changes, save single-document copies or updates, and export individual saved Docs as PDF.',
            )}
          </li>
          <li>
            {tr(
              'Gói LENEP Premium (trả trước theo kỳ) mở khóa Gợi ý đánh dấu tự động, Xuất hàng loạt từ bảng LENEP, tệp CSV hoặc Google Sheets (tối đa 100 dòng mỗi lô) và tải gói ZIP PDF của lô.',
              'Prepaid LENEP Premium unlocks automatic mark suggestions, batch exports from LENEP tables, CSV files, or Google Sheets (up to 100 rows per batch), and batch PDF ZIP downloads.',
            )}
          </li>
          <li>
            {tr(
              'Cách tính lượt và gia hạn: 1 lượt được tính cho 1 tài liệu tạo thành công từ lô xuất, sử dụng linh hoạt trong suốt kỳ hạn của gói mà không giới hạn theo ngày. Các thao tác chưa hoàn tất sẽ được đối soát trạng thái trước khi chốt trừ lượt. Gói không tự động trừ tiền gia hạn; khi mua gia hạn trước lúc hết hạn, thời hạn mới được cộng nối tiếp vào cuối kỳ hiện tại.',
              'Quota & renewals: 1 credit equals 1 document successfully created by a batch export, usable across the entire term with no daily cap. Unfinished jobs are reconciled before finalizing credit usage. Plans never auto-renew; renewing early extends from the end of your current active term.',
            )}
          </li>
          <li>
            {tr(
              'Giá, số ngày hiệu lực và hạn mức hiện hành được niêm yết tại trang ',
              'Current prices, term lengths, and export quotas are published on the ',
            )}
            <Link href="/bang-gia" navigate={navigate}>{tr('Bảng giá', 'Pricing page')}</Link>
            {tr(
              '. Khi bạn xác nhận tạo đơn hàng, đơn giá (VND), kỳ hạn và hạn mức của đơn đó được chốt cố định cho đơn hàng tương ứng.',
              '. When you confirm an order, its VND price, duration, and export quota are locked for that order.',
            )}
          </li>
        </ul>

        <h2>{tr('4. Thanh toán, chứng từ và hỗ trợ khi đã chuyển tiền', '4. Payment, receipts, and missing activation')}</h2>
        <p>
          {tr(
            'Các gói cá nhân được niêm yết trọn gói bằng VND tại trang Bảng giá và thanh toán qua cổng payOS. Sau khi thanh toán thành công, hệ thống kích hoạt gói và gửi email xác nhận gắn với mã đơn (#order_code). Hiện tại LENEP chưa hỗ trợ xuất hóa đơn GTGT doanh nghiệp cho các gói cá nhân này.',
            'Personal plans are listed as all-inclusive VND prices on the Pricing page and processed via payOS. Once payment settles, LENEP activates your plan and sends a confirmation email linked to your order code (#order_code). Corporate VAT invoices are not currently issued for these personal plans.',
          )}
        </p>
        <p>
          <strong>{tr('Nếu bạn đã chuyển tiền nhưng gói Premium chưa kích hoạt:', 'If you have paid but Premium is not active yet:')}</strong>{' '}
          {tr(
            'hãy mở mục Lịch sử đơn hàng trong trang ',
            'open Order history on the ',
          )}
          <Link href="/bang-gia" navigate={navigate}>{tr('Bảng giá', 'Pricing')}</Link>
          {tr(
            ' (hoặc Gói LENEP khi đã đăng nhập) và bấm Kiểm tra trạng thái để hệ thống đối chiếu trực tiếp với payOS. Nếu đơn chuyển sang trạng thái Cần đối soát hoặc vẫn chưa kích hoạt (do chuyển sau khi đơn hết hạn 30 phút, khác số tiền hoặc thông báo cổng thanh toán chậm), hãy liên hệ ',
            ' page (or LENEP plans while signed in) and click Check status to verify directly with payOS. If the order enters Needs review or stays pending (for example, transferred after the 30-minute window, with a different amount, or delayed gateway notice), contact ',
          )}
          <Link href="/ho-tro" navigate={navigate}>{tr('Hỗ trợ', 'Support')}</Link>
          {supportEmail ? (
            <>
              {' ('}
              <a href={'mailto:' + supportEmail}>{supportEmail}</a>
              {')'}
            </>
          ) : null}
          {tr(
            ' kèm mã đơn hàng (#code) để được đối soát thủ công. Điều kiện cộng nối tiếp và hoàn tiền 100% trong 7 ngày được quy định tại ',
            ' with your order code (#code) for manual reconciliation. Renewal stacking and 7-day 100% refund rules are detailed in the ',
          )}
          <Link href="/hoan-tien" navigate={navigate}>{tr('Chính sách hoàn tiền và gia hạn', 'Refund & Renewal Policy')}</Link>.
        </p>

        <h2>{tr('5. Quyền và trách nhiệm của hai bên', '5. Rights and responsibilities of both parties')}</h2>
        <ul>
          <li>
            {tr(
              'Trách nhiệm của LENEP: Duy trì công cụ vận hành đúng tính năng đã công bố, bảo vệ dữ liệu tài khoản và token kết nối theo ',
              'LENEP’s responsibilities: Maintain the workspace as described, protect your account data and Drive tokens under our ',
            )}
            <Link href="/rieng-tu" navigate={navigate}>{tr('Chính sách quyền riêng tư', 'Privacy Policy')}</Link>
            {tr(
              ', đối soát minh bạch các thao tác lưu đang chờ hoặc giao dịch cần kiểm tra, và xử lý hoàn tiền đúng điều kiện đã cam kết.',
              ', reconcile pending saves or payment orders transparently, and honor valid refund requests.',
            )}
          </li>
          <li>
            {tr(
              'Phạm vi vận hành thực tế: Việc mở, đọc, sao chép, ghi Google Docs/Sheets và xuất PDF phụ thuộc trực tiếp vào trạng thái API và giới hạn của Google (như giới hạn 10 MB khi xuất PDF trên Drive) cũng như cổng thanh toán payOS. Các cam kết về dịch vụ không làm hạn chế bất kỳ quyền hợp pháp nào của bạn theo pháp luật Việt Nam.',
              'Operational dependencies: Opening, reading, copying, updating Google Docs/Sheets, and exporting PDFs depend on Google API availability and platform limits (such as Google Drive’s 10 MB PDF export cap), and online checkout depends on payOS. Nothing in these Terms limits your statutory consumer or data rights under Vietnamese law.',
            )}
          </li>
          <li>
            {tr(
              'Tạm dừng hoặc ngừng sử dụng: Bạn có thể ngắt kết nối Google Drive trong Tài khoản và kết nối hoặc yêu cầu xóa tài khoản bất cứ lúc nào. LENEP có thể tạm khóa truy cập nếu phát hiện hành vi lạm dụng kỹ thuật (như gửi yêu cầu tự động vượt ngưỡng hoặc truy cập trái phép) hay theo yêu cầu hợp pháp của cơ quan nhà nước có thẩm quyền.',
              'Suspension or termination: You may disconnect Google Drive under Account and connections or request account deletion at any time. LENEP may temporarily restrict access upon detecting technical abuse (such as automated request flooding or unauthorized access attempts) or when required by lawful authorities.',
            )}
          </li>
          <li>
            {tr(
              'Cập nhật điều khoản: LENEP có thể điều chỉnh Điều khoản sử dụng khi thay đổi tính năng, phương thức thanh toán hoặc yêu cầu pháp lý. Các thay đổi quan trọng ảnh hưởng đến quyền lợi gói đang dùng hoặc xử lý dữ liệu sẽ được thông báo trên website hoặc qua email tài khoản trước khi áp dụng.',
              'Changes to these Terms: LENEP may update these Terms when features, payment flows, or legal requirements change. Material changes affecting active plans or data practices will be announced on the website or sent to your account email before taking effect.',
            )}
          </li>
        </ul>
      </article>
    )
  }

  function renderPrivacy() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách quyền riêng tư và Dữ liệu Google', 'Privacy Policy & Google Data')}</h1>
        <p className="muted">
          {tr('Đơn vị vận hành:', 'Operator:')} {sellerName} ·{' '}
          {tr('Địa chỉ: Yên Phong, Bắc Ninh', 'Address: Yen Phong, Bac Ninh')}
          {supportEmail ? (
            <> · {tr('Liên hệ dữ liệu:', 'Data contact:')} <a href={'mailto:' + supportEmail}>{supportEmail}</a></>
          ) : (
            <> · <Link href="/ho-tro" navigate={navigate}>{tr('Trang Hỗ trợ', 'Support page')}</Link></>
          )}
        </p>

        <p>
          <strong>{tr('LENEP có thể truy cập những tệp Google nào?', 'Which Google files can LENEP access?')}</strong>{' '}
          {tr(
            'LENEP chỉ truy cập được từng tệp Google Docs, bảng Google Sheets hoặc thư mục đích bạn chủ động chọn qua Google Picker và các bản sao do chính LENEP tạo ra trên Drive — ứng dụng không đọc hay quét toàn bộ Google Drive của bạn.',
            'LENEP can only access individual Google Docs, Google Sheets, or destination folders that you explicitly choose through Google Picker and copies created by LENEP — it never reads or scans your entire Google Drive.',
          )}
        </p>
        <p>
          <strong>{tr('LENEP lưu gì sau khi bạn dùng một mẫu?', 'What does LENEP store after you use a template?')}</strong>{' '}
          {tr(
            'Bên cạnh thông tin tài khoản và token kết nối Drive được mã hóa, LENEP lưu cấu hình mẫu (mã tệp, tên tệp, vị trí đánh dấu, quy tắc trường), bản nháp, bản xem trước, dữ liệu dòng bạn nhập trong lô xuất và lịch sử tạo bản sao để giúp bạn mở lại mẫu, dùng lại dữ liệu, tải PDF/ZIP và đối soát khi kết nối gặp sự cố.',
            'Alongside your account details and encrypted Drive tokens, LENEP stores template configurations (file IDs, titles, marked positions, field rules), drafts, previews, batch row values, and save history so you can reopen templates, reuse inputs, download PDFs/ZIPs, and reconcile interrupted saves.',
          )}
        </p>

        <h2>{tr('1. Đăng nhập Google và kết nối Google Drive khác nhau thế nào?', '1. How does Google sign-in differ from connecting Google Drive?')}</h2>
        <ul>
          <li>
            {tr(
              'Đăng nhập bằng Google (Đăng nhập với Google hoặc Liên kết đăng nhập Google): Chỉ xin quyền nhận diện cơ bản (openid, email) để xác minh danh tính Google và gắn với tài khoản LENEP của bạn. Thao tác này không cấp quyền đọc hay ghi bất kỳ tệp Google Drive, Docs hay Sheets nào.',
              'Signing in with Google (Sign in with Google or Link Google sign-in): Requests only basic identity scopes (openid, email) to verify your Google identity and sign in to LENEP. It grants zero access to your Drive, Docs, or Sheets files.',
            )}
          </li>
          <li>
            {tr(
              'Kết nối Google Drive (Kết nối Google Drive): Xin thêm phạm vi quyền drive.file (quyền theo từng tệp) để mở Google Picker và thao tác trên tệp bạn chọn.',
              'Connecting Google Drive (Connect Google Drive): Requests the per-file drive.file scope so Google Picker can let you authorize specific files.',
            )}
          </li>
          <li>
            {tr(
              'Chọn từ Drive, dán liên kết URL và tạo bản sao: Khi bạn dùng nút Chọn từ Drive và chọn một tệp Docs, bảng Sheets hoặc thư mục đích, Google mới cấp quyền cho LENEP trên đúng tệp hoặc thư mục đó. Ngược lại, việc dán liên kết URL Google Docs hoặc Google Sheets không tự cấp thêm quyền mới: liên kết chỉ mở được nếu tệp đã từng được chọn qua Picker cho LENEP hoặc do chính LENEP sao chép trước đó; nếu chưa có quyền theo tệp, hệ thống sẽ báo lỗi và đề nghị bạn bấm Chọn đúng tệp trong Picker.',
              'Picker vs. pasting a URL vs. copying: Choosing a Doc, Sheet, or destination folder via Choose from Drive grants LENEP access to that specific item only. Pasting a Google Docs or Sheets URL never grants new Drive permissions by itself — it only works if that file was already authorized under drive.file or created by LENEP; otherwise LENEP prompts you to click Select the same file in Picker.',
            )}
          </li>
        </ul>

        <h2>{tr('2. LENEP xử lý dữ liệu gì và để làm gì?', '2. What data does LENEP process and why?')}</h2>
        <ul>
          <li>
            {tr(
              'Tài khoản và phiên đăng nhập: Địa chỉ email, mật khẩu dạng băm scrypt (nếu bạn dùng mật khẩu), mã định danh Google (issuer/subject), quyền quản trị (nếu có) và mã phiên web lưu trong cookie bảo mật để duy trì đăng nhập, đặt lại mật khẩu và giới hạn thử sai. Trình duyệt cũng lưu lựa chọn ngôn ngữ và múi giờ mặc định (IANA) trong bộ nhớ cục bộ.',
              'Accounts & sessions: Your email address, scrypt password hash (for local accounts), Google identifier (issuer/subject), admin role if assigned, and secure session cookie digests used for authentication, password resets, and rate limiting. Your browser also keeps UI language and default IANA time zone preferences locally.',
            )}
          </li>
          <li>
            {tr(
              'Kết nối Google Drive: Email Google, mã định danh Google và token truy cập (access/refresh token) nhận từ Google OAuth, dùng để gọi Google Docs, Sheets và Drive API đúng theo thao tác bạn yêu cầu.',
              'Google Drive connection: Your Google account email, Google subject ID, and OAuth tokens (access/refresh) received from Google, used solely to run the Drive, Docs, and Sheets actions you initiate.',
            )}
          </li>
          <li>
            {tr(
              'Mẫu và vùng đánh dấu: Mã tệp Docs, tên tệp, tên hiển thị bạn đặt, trạng thái quyền đọc/ghi và cấu hình trường (tên trường, quy tắc công thức, định dạng ngày/số, tọa độ UTF-16 và đoạn chữ neo) — lưu từ các tệp bạn mở để tái sử dụng trong Thư viện mẫu.',
              'Templates & marked ranges: Docs file IDs, file titles, custom display names, access capabilities, and template versions (field definitions, formula/date/number rules, UTF-16 coordinates, and anchor text) stored so templates remain reusable in your Template library.',
            )}
          </li>
          <li>
            {tr(
              'Dữ liệu nhập tay, bảng CSV/Sheets, bản nháp, bản xem trước và lô xuất: Các giá trị thực tế bạn nhập cho từng trường hợp đồng, dữ liệu đọc từ tệp CSV hoặc vùng ô Google Sheets bạn chọn trong Xuất hàng loạt, cùng tên tệp đích và thư mục đích được lưu trong cơ sở dữ liệu của LENEP. Việc lưu này phục vụ giữ bản nháp đang soạn, tạo bản xem trước cố định trước khi ghi, đối soát an toàn khi mạng gián đoạn (tránh tạo trùng tệp hoặc cấp trùng số thứ tự) và cho phép Dùng lại dữ liệu. Tệp PDF hoặc gói ZIP tải về được tạo trực tiếp theo yêu cầu với tiêu đề không lưu đệm trình duyệt.',
              'Manual inputs, CSV/Sheets data, drafts, previews & batches: The actual field values you enter for a contract, CSV table rows, and cells read from the Google Sheets range you choose in Batch export — along with output titles and destination folder IDs — are saved in LENEP’s database. This keeps in-progress drafts, pins immutable previews before writing, enables safe retry/reconciliation on network drops without duplicating files or sequence numbers, and powers Reuse inputs. Downloaded PDFs and ZIP archives are streamed directly with no-store cache headers.',
            )}
          </li>
          <li>
            {tr(
              'Lịch sử xuất: Lưu mã thao tác, tên và mã tệp đích trên Drive, trạng thái hoàn tất hoặc lỗi đối soát, thời điểm tạo và vùng đánh dấu kết quả để bạn mở lại Google Docs, tải PDF hoặc đưa bản sao vào Thư viện mẫu.',
              'Export history: Stores operation IDs, destination file IDs and titles, completion/reconciliation status, timestamps, and output anchors so you can open results in Docs, export PDFs, or adopt copies as templates.',
            )}
          </li>
          <li>
            {tr(
              'Đơn hàng và hỗ trợ: Mã đơn hàng (#code), gói dịch vụ, số tiền VND, kỳ hạn, hạn mức lượt xuất, trạng thái thanh toán/hoàn tiền và ghi chú đối soát khi bạn thanh toán hoặc gửi yêu cầu hỗ trợ.',
              'Billing & support: Stores order codes (#code), selected plan terms, VND amounts, export quotas, payment/refund states, and reconciliation notes when you purchase Premium or request billing/technical help.',
            )}
          </li>
        </ul>

        <h2>{tr('3. Ai có thể nhận dữ liệu và cam kết Google Limited Use', '3. Data recipients and Google API Limited Use commitment')}</h2>
        <ul>
          <li>
            {tr(
              'Google LLC (Google Identity, Drive, Docs, Sheets và Picker API): Tiếp nhận yêu cầu API và token hợp lệ của bạn để xác thực đăng nhập, chọn tệp qua Picker, đọc/ghi Docs/Sheets, sao chép tệp và xuất PDF theo lệnh của bạn.',
              'Google LLC (Identity, Drive, Docs, Sheets, and Picker APIs): Receives API requests and valid OAuth tokens to authenticate sign-in, select files, read/write Docs/Sheets, copy files, and export PDFs at your direction.',
            )}
          </li>
          <li>
            {tr(
              'Cổng thanh toán payOS: Khi bạn tạo đơn mua Premium, LENEP chỉ truyền mã đơn hàng, số tiền VND, mô tả ngắn (LENEP), thời hạn liên kết và URL quay về để tạo mã thanh toán và nhận trạng thái giao dịch. LENEP không gửi nội dung hợp đồng, dữ liệu khách hàng hay tệp Docs/Sheets/CSV của bạn sang payOS.',
              'payOS payment gateway: When you create a Premium order, LENEP sends only the order code, VND amount, short description (LENEP), link expiry, and return URL to generate checkout and verify payment status. LENEP never sends contract text, client details, or Docs/Sheets/CSV contents to payOS.',
            )}
          </li>
          <li>
            {tr(
              'Dịch vụ gửi email (SMTP qua Gmail — lenep.support@gmail.com): Nhận địa chỉ email của bạn và nội dung thư khi gửi liên kết đặt lại mật khẩu, xác nhận thanh toán, nhắc gói sắp hết hạn (trước 3 ngày) hoặc phản hồi yêu cầu hỗ trợ. Email cảnh báo vận hành nội bộ chỉ chứa mã kỹ thuật (mã đơn, mã lô), không chứa nội dung tài liệu.',
              'Email delivery (Gmail SMTP via lenep.support@gmail.com): Receives your email address and message content when sending password-reset links, payment confirmations, expiry notices (3 days prior), or support replies. Internal operational alerts contain technical order/batch IDs only, never document text.',
            )}
          </li>
          <li>
            {tr(
              'Những hoạt động LENEP không thực hiện: LENEP không bán dữ liệu của bạn, không gắn công cụ quảng cáo hay theo dõi quảng cáo của bên thứ ba và không chia sẻ dữ liệu tài liệu cho mục đích tiếp thị.',
              'What LENEP never does: LENEP never sells your personal or document data, uses no third-party ad networks or ad trackers, and never shares your documents for marketing.',
            )}
          </li>
          <li>
            {tr(
              'Quyền tiếp cận của người vận hành: Giao diện Quản trị nội bộ chỉ hiển thị thông tin đơn hàng, gói cước, email đã che một phần và mã kỹ thuật của lô xuất để phục vụ đối soát, không hiển thị nội dung hợp đồng hay bảng dữ liệu của bạn. Nhân sự vận hành không tự ý đọc nội dung tệp Google của bạn, trừ trường hợp bạn chủ động yêu cầu hỗ trợ và đồng ý rõ ràng cho từng vấn đề cụ thể, khi cần xử lý sự cố bảo mật/lạm dụng hoặc khi pháp luật yêu cầu.',
              'Human access restrictions: LENEP’s Admin dashboard displays only billing orders, plan status, masked emails, and technical batch/job states — not your contract text or input tables. Operators never read your Google file contents except with your explicit consent for a specific support request, when strictly necessary for security or abuse investigation, or when required by law.',
            )}
          </li>
          <li>
            {tr(
              'Tuân thủ Google API Services User Data Policy (Limited Use): Việc LENEP sử dụng và chuyển giao thông tin nhận được từ Google APIs tuân thủ nghiêm ngặt ',
              'Google API Services User Data Policy (Limited Use): LENEP’s use and transfer to any other app of information received from Google APIs adheres to the ',
            )}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
              Google API Services User Data Policy
            </a>
            {tr(
              ', bao gồm các yêu cầu về Giới hạn sử dụng (Limited Use). Dữ liệu thô hoặc dữ liệu suy xuất từ Google Workspace APIs (Drive, Docs, Sheets) chỉ được dùng cho tính năng xử lý tài liệu bạn trực tiếp sử dụng trên LENEP và tuyệt đối không được dùng để phát triển, huấn luyện, tinh chỉnh hay cải thiện mô hình AI/học máy (ML) dùng chung hoặc không cá nhân hóa.',
              ', including the Limited Use requirements. Raw or derived data obtained through Google Workspace APIs (Drive, Docs, Sheets) is used solely to provide user-facing document features on LENEP and is never used to develop, train, fine-tune, or improve generalized/non-personalized AI or ML models.',
            )}
          </li>
        </ul>

        <h2>{tr('4. Dữ liệu được bảo vệ và giữ trong bao lâu?', '4. How is data protected and how long is it retained?')}</h2>
        <ul>
          <li>
            {tr(
              'Bảo vệ kỹ thuật: Mật khẩu được băm một chiều bằng scrypt kèm salt ngẫu nhiên; token kết nối Google Drive (access và refresh token) được mã hóa bằng AES-256-GCM trước khi lưu trong PostgreSQL; phiên đăng nhập web dùng cookie HttpOnly, SameSite=Lax qua HTTPS và chỉ lưu giá trị băm SHA-256 trên máy chủ.',
              'Technical safeguards: Local passwords are hashed with salted scrypt; Google Drive OAuth access and refresh tokens are encrypted with AES-256-GCM before storage in PostgreSQL; web sessions use HttpOnly, SameSite=Lax, HTTPS cookies stored only as SHA-256 digests server-side.',
            )}
          </li>
          <li>
            {tr(
              'Phân biệt thời hạn phiên với thời gian lưu bản ghi: Phiên đăng nhập web có hiệu lực tối đa 14 ngày (kết thúc sớm khi bạn bấm Đăng xuất, đặt lại mật khẩu hoặc đổi mật khẩu); phiên OAuth tạm hết hạn sau 10 phút và bị xóa ngay khi hoàn tất chuyển hướng; mã đặt lại mật khẩu hết hạn sau 30 phút.',
              'Session lifetime vs. record retention: Web sessions remain active for up to 14 days (cleared earlier on Sign out, password reset, or other sessions upon password change); temporary OAuth states expire in 10 minutes and are deleted on completion; single-use password-reset tokens expire in 30 minutes.',
            )}
          </li>
          <li>
            {tr(
              'Token kết nối Google Drive được lưu trong thời gian bạn duy trì kết nối và bị xóa ngay khỏi bảng kết nối khi bạn bấm Ngắt kết nối trong Tài khoản và kết nối.',
              'Drive connection tokens remain stored while your connection is active and are deleted immediately from the connection table when you click Disconnect in Account and connections.',
            )}
          </li>
          <li>
            {tr(
              'Mẫu, bản nháp, bản xem trước, dữ liệu lô xuất và lịch sử được lưu trong tài khoản của bạn để phục vụ làm việc liên tục cho đến khi bạn gửi yêu cầu xóa tài khoản. Lưu ý: thao tác Gỡ khỏi danh sách trong Thư viện mẫu hiện chỉ ẩn tài liệu khỏi danh sách hiển thị chứ chưa tự động xóa ngay các bản nháp hay lịch sử gắn với tệp đó.',
              'Templates, drafts, previews, batch rows, and save history remain stored in your account for ongoing use until you request account deletion. Note: removing an item from Template library currently hides it from the list rather than purging its historical drafts or logs.',
            )}
          </li>
          <li>
            {tr(
              'Bản sao lưu và chứng từ giao dịch: Hệ thống sao lưu cơ sở dữ liệu giữ xoay vòng tối đa 14 bản sao lưu gần nhất trên máy chủ (các bản cũ hơn tự động bị xóa khi tạo bản mới). Hồ sơ đơn hàng thanh toán, hoàn tiền và nhật ký đối soát được lưu giữ hoặc ẩn danh theo thời hạn tối thiểu để giải quyết khiếu nại và thực hiện nghĩa vụ kế toán, thuế theo pháp luật Việt Nam.',
              'Backups & transaction records: Server database backups rotate up to the latest 14 snapshots (older dumps are automatically removed as new backups run). Payment orders, refund records, and reconciliation logs are retained or anonymized as needed for dispute handling and statutory tax/accounting obligations under Vietnamese law.',
            )}
          </li>
        </ul>

        <h2>{tr('5. Cách ngắt kết nối hoặc yêu cầu xóa dữ liệu', '5. How to disconnect Google Drive or delete your data')}</h2>
        <ul>
          <li>
            {tr(
              'Ngắt kết nối Google Drive trong LENEP: Vào Tài khoản và kết nối → thẻ Google Drive → bấm Ngắt kết nối. Token Drive trong PostgreSQL bị xóa ngay lập tức; tài khoản LENEP, mẫu đã lưu và các tệp Google Docs bạn đã tạo trên Drive vẫn còn nguyên.',
              'Disconnect Drive inside LENEP: Go to Account and connections → Google Drive card → click Disconnect. Stored Drive tokens are deleted from PostgreSQL immediately; your LENEP account, saved templates, and existing Google Docs files in Drive stay untouched.',
            )}
          </li>
          <li>
            {tr(
              'Thu hồi quyền trong tài khoản Google: Mở trang quản lý quyền ứng dụng bên thứ ba của Google Account để gỡ quyền của LENEP. LENEP sẽ không thể tiếp tục làm mới token hay truy cập thêm tệp nào; mọi tệp đã tạo trước đó trong Drive của bạn vẫn được giữ nguyên.',
              'Revoke access in your Google Account: Remove LENEP under your Google Account third-party app permissions. LENEP can no longer refresh tokens or access any file; previously created Drive files remain in your Drive.',
            )}
          </li>
          <li>
            {tr(
              'Yêu cầu xóa tài khoản LENEP: Gửi yêu cầu tới kênh liên hệ bên dưới. Khi hoàn tất, LENEP xóa thông tin đăng nhập, kết nối Drive, mẫu, bản nháp, bản xem trước, dữ liệu lô xuất và lịch sử cá nhân (chỉ giữ hoặc ẩn danh chứng từ thanh toán khi pháp luật yêu cầu). Việc xóa tài khoản LENEP không xóa các tệp Google Docs đã nằm trên Google Drive của bạn.',
              'Request LENEP account deletion: Send a request via the data contact below. Once processed, LENEP deletes your credentials, Drive link, templates, drafts, previews, batch data, and personal save history (retaining or anonymizing billing records only where legally required). Deleting your LENEP account never deletes files stored in your Google Drive.',
            )}
          </li>
        </ul>

        <h2>{tr('6. Quyền của bạn về dữ liệu cá nhân và cách liên hệ', '6. Your data rights and how to contact us')}</h2>
        <p>
          {tr(
            'Theo quy định pháp luật Việt Nam về bảo vệ dữ liệu cá nhân, bạn có quyền được biết về hoạt động xử lý dữ liệu; đồng ý hoặc rút lại sự đồng ý; xem, chỉnh sửa hoặc yêu cầu chỉnh sửa thông tin; yêu cầu xóa, hạn chế hoặc phản đối việc xử lý; và gửi khiếu nại hoặc yêu cầu hỗ trợ bảo vệ dữ liệu (đi kèm trách nhiệm bảo mật tài khoản và bảo đảm quyền hợp pháp đối với dữ liệu của người khác mà bạn đưa vào tài liệu).',
            'Under applicable Vietnamese personal data protection law, you have the right to be informed about data processing, give or withdraw consent, access and request correction of your data, request deletion, restriction, or object to processing, and file complaints or seek protection (alongside your responsibility to safeguard your credentials and ensure lawful authority over any third-party data included in your documents).',
          )}
        </p>
        <p>
          {tr(
            'Cách gửi yêu cầu: Vui lòng gửi thư từ chính email đăng ký tài khoản LENEP tới ',
            'How to submit a request: Write from your registered LENEP email address to ',
          )}
          {supportEmail ? (
            <a href={'mailto:' + supportEmail}>{supportEmail}</a>
          ) : (
            <Link href="/ho-tro" navigate={navigate}>{tr('trang Hỗ trợ', 'Support page')}</Link>
          )}
          {tr(
            ' (hoặc xem thông tin tại ',
            ' (or check ',
          )}
          <Link href="/ho-tro" navigate={navigate}>{tr('Hỗ trợ', 'Support')}</Link>
          {tr(
            '), nêu rõ nội dung cần thực hiện (xem, sửa, xóa dữ liệu hay rút lại kết nối) và kèm mã đơn hàng/mã lô nếu liên quan. Vui lòng không gửi mật khẩu, mã đặt lại mật khẩu hay toàn bộ nội dung hợp đồng.',
            '), stating your request (access, correction, deletion, or withdrawal) and order/batch code if applicable. Never send passwords, reset tokens, or entire contract files just to verify identity.',
          )}
        </p>
        <p>
          {tr(
            'Thời hạn xử lý yêu cầu: LENEP xác nhận tiếp nhận yêu cầu về dữ liệu cá nhân trong vòng 02 ngày làm việc và hoàn thành xử lý yêu cầu hợp lệ trong vòng 20 ngày (tối đa 30 ngày đối với trường hợp phức tạp hoặc cần phối hợp kỹ thuật, kèm thông báo lý do). Trường hợp có dữ liệu bắt buộc phải giữ lại theo nghĩa vụ pháp lý về kế toán, thuế hoặc giải quyết tranh chấp, LENEP sẽ thông báo rõ căn cứ áp dụng.',
            'Response timeline: LENEP acknowledges personal data requests within 02 business days and completes valid requests within 20 days (up to 30 days for complex coordination, with notice explaining why). If specific transaction records must be retained by tax, accounting, or dispute obligations, LENEP will explain the legal basis in writing.',
          )}
        </p>
      </article>
    )
  }

  function renderRefund() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách hoàn tiền và gia hạn', 'Refund & Renewal Policy')}</h1>
        {supportEmail && (
          <p className="muted">
            {tr('Hỗ trợ đối soát và hoàn tiền:', 'Billing & refund support:')}{' '}
            <a href={'mailto:' + supportEmail}>{supportEmail}</a>
          </p>
        )}
        <h2>{tr('1. Cơ chế trả trước và gia hạn', '1. Prepaid terms and renewal')}</h2>
        <p>
          {tr(
            'Gói Premium áp dụng hình thức trả trước theo kỳ, không tự động trừ tiền định kỳ. Khi gia hạn trước lúc hết hạn, kỳ mới được cộng nối tiếp vào cuối kỳ hiện tại; nếu gói đã hết hạn, kỳ mới bắt đầu từ thời điểm thanh toán được xác nhận.',
            'Premium uses prepaid terms with no automatic recurring charges. Renewals while active extend from the end of the current term; if expired, the new term starts upon payment confirmation.',
          )}
        </p>
        <h2>{tr('2. Đối soát giao dịch bất thường', '2. Payment reconciliation')}</h2>
        <p>
          {tr(
            'Nếu giao dịch thanh toán chuyển nhầm số tiền, đến sau thời hạn đơn hoặc webhook phản hồi chậm, đơn hàng sẽ chuyển trạng thái Cần đối soát để bộ phận vận hành kiểm tra cùng cổng thanh toán trước khi cấp quyền hoặc hoàn trả.',
            'If a transfer has an unexpected amount, arrives after expiry, or encounters a delayed webhook, the order enters Needs review so an operator can verify it with the gateway before granting access or refunding.',
          )}
        </p>
        <h2>{tr('3. Hoàn tiền', '3. Refunds')}</h2>
        <p>
          {tr(
            'LENEP hoàn tiền 100% trong vòng 7 ngày kể từ thời điểm thanh toán nếu phát sinh lỗi kỹ thuật phía hệ thống không khắc phục được hoặc thanh toán nhầm và tài khoản chưa sử dụng lượt xuất nào của kỳ đó. Giao dịch hoàn tiền được xử lý qua kênh thanh toán của đơn vị bán sau khi đối chiếu mã đơn hàng, đồng thời kỳ Premium tương ứng sẽ bị thu hồi.',
            'LENEP issues a 100% refund within 7 days of payment for unresolved system technical errors or mistaken payments where no exports from that term have been used. Refunds are processed through the seller’s payment channel after verifying the order code, and the corresponding Premium term is revoked.',
          )}
        </p>
      </article>
    )
  }

  return (
    <div className="public-shell">
      <PublicHeader
        path={path}
        lang={lang}
        setLang={setLang}
        tr={tr}
        signedIn={signedIn}
        navigate={navigate}
        openAuth={openAuth}
        enterApp={enterApp}
      />
      <main id="public-main" className="public-main" tabIndex={-1}>
        {(path === '/' || path === '/gioi-thieu') && renderHome()}
        {path === '/bang-gia' && renderPricing()}
        {path === '/huong-dan' && renderGuide()}
        {path === '/mau-hop-dong-dich-vu' && renderServiceContract()}
        {path === '/ho-tro' && renderSupport()}
        {path === '/dieu-khoan' && renderTerms()}
        {path === '/rieng-tu' && renderPrivacy()}
        {path === '/hoan-tien' && renderRefund()}
      </main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <small className="muted">
            LENEP{supportEmail ? ` · ${supportEmail}` : ''}
          </small>
          <ul className="public-footer-links">
            <li><Link href="/gioi-thieu" current={path} navigate={navigate}>{tr('Giới thiệu', 'Overview')}</Link></li>
            <li><Link href="/bang-gia" current={path} navigate={navigate}>{tr('Bảng giá', 'Pricing')}</Link></li>
            <li><Link href="/huong-dan" current={path} navigate={navigate}>{tr('Hướng dẫn & Demo', 'Guide & Demo')}</Link></li>
            <li><Link href="/ho-tro" current={path} navigate={navigate}>{tr('Hỗ trợ', 'Support')}</Link></li>
            <li><Link href="/dieu-khoan" current={path} navigate={navigate}>{tr('Điều khoản', 'Terms')}</Link></li>
            <li><Link href="/rieng-tu" current={path} navigate={navigate}>{tr('Riêng tư', 'Privacy')}</Link></li>
            <li><Link href="/hoan-tien" current={path} navigate={navigate}>{tr('Hoàn tiền', 'Refunds')}</Link></li>
          </ul>
        </div>
      </footer>
    </div>
  )
}
