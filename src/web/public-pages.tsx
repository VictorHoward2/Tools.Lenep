import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode } from 'react'
import { ArrowLeftRight, ArrowRight, Check, FileSpreadsheet, FileText, Menu } from 'lucide-react'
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

function DemoSection({ lang, tr, signedIn, openAuth, enterApp }: {
  lang: Language
  tr: Translate
  signedIn: boolean
  openAuth: (mode: 'login' | 'register') => void
  enterApp: () => void
}) {
  const [demoTab, setDemoTab] = useState<'docs' | 'sheets'>('docs')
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

  return (
    <section className="stack" aria-labelledby="demo-heading">
      <div className="public-page-head">
        <h2 id="demo-heading">{tr('Demo tương tác bằng Docs và Sheets giả', 'Interactive demo with sample Docs & Sheets')}</h2>
        <p className="muted">
          {tr(
            'Dữ liệu mẫu dưới đây chạy trực tiếp bằng bộ tính Decimal và đọc tiền VI/EN của LENEP trên trình duyệt, không cần kết nối tài khoản Google.',
            'This sample runs directly in your browser using LENEP’s Decimal and VI/EN number-to-words engine without connecting a Google account.',
          )}
        </p>
      </div>

      <div className="demo-tabs" role="tablist" aria-label={tr('Chế độ demo', 'Demo mode')}>
        <button type="button" role="tab" aria-selected={demoTab === 'docs'} onClick={() => setDemoTab('docs')}>
          <FileText size={16} style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} aria-hidden="true" />
          {tr('Demo Google Docs giả (1 tài liệu)', 'Sample Google Docs (single copy)')}
        </button>
        <button type="button" role="tab" aria-selected={demoTab === 'sheets'} onClick={() => setDemoTab('sheets')}>
          <FileSpreadsheet size={16} style={{ marginInlineEnd: 6, verticalAlign: '-2px' }} aria-hidden="true" />
          {tr('Demo Sheets / CSV giả (Xuất hàng loạt)', 'Sample Sheets / CSV (batch export)')}
        </button>
      </div>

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
            <div className="demo-doc-preview">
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
                <span className="demo-static-note">125 · Phụ lục tiêu chuẩn</span>
              </p>
            </div>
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

        <DemoSection lang={lang} tr={tr} signedIn={signedIn} openAuth={openAuth} enterApp={enterApp} />
      </>
    )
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
              'Thời gian phản hồi dự kiến: trong vòng 24 giờ làm việc. Khi gửi yêu cầu hỗ trợ về lô tài liệu hoặc đơn thanh toán, vui lòng chỉ gửi mã đơn hàng (#code) hoặc mã lô — không gửi nội dung hợp đồng hay dữ liệu nhạy cảm.',
              'Expected response time: within 24 business hours. When requesting help with a batch or payment order, share only your order code or batch ID — never send confidential document contents.',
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
          {tr('Đơn vị bán / vận hành:', 'Seller / Operator:')} {sellerName} · {tr('Địa chỉ: Yên Phong, Bắc Ninh', 'Address: Yen Phong, Bac Ninh')}
          {supportEmail && <> · {tr('Hỗ trợ:', 'Support:')} <a href={'mailto:' + supportEmail}>{supportEmail}</a></>}
        </p>
        <h2>{tr('1. Phạm vi dịch vụ', '1. Scope of service')}</h2>
        <p>
          {tr(
            'LENEP cung cấp công cụ web hỗ trợ đánh dấu vùng biến trên Google Docs, kiểm tra quy tắc dữ liệu, xem trước thay đổi và tạo bản sao hoặc xuất hàng loạt thông qua API chính thức của Google.',
            'LENEP provides a web workspace for marking variable regions in Google Docs, validating field rules, previewing replacements, and saving copies or batch exports via official Google APIs.',
          )}
        </p>
        <h2>{tr('2. Tài khoản và nội dung người dùng', '2. Accounts and user content')}</h2>
        <ul>
          <li>{tr('Người dùng tự chịu trách nhiệm bảo mật mật khẩu tài khoản LENEP và quản lý tài khoản Google liên kết.', 'You are responsible for keeping your LENEP credentials secure and managing your connected Google account.')}</li>
          <li>{tr('Người dùng chịu trách nhiệm về tính hợp pháp và độ chính xác của tài liệu, số liệu nguồn và tệp xuất ra.', 'You retain full responsibility for the legality and accuracy of your source documents, input data, and exported files.')}</li>
          <li>{tr('Không sử dụng LENEP để gửi nội dung vi phạm pháp luật hoặc vượt quá giới hạn kỹ thuật được công bố.', 'Do not use LENEP for unlawful content or attempts to bypass published service limits.')}</li>
        </ul>
        <h2>{tr('3. Gói Miễn phí và Premium', '3. Free and Premium plans')}</h2>
        <p>
          {tr(
            'Các tính năng và giới hạn của từng gói được công bố tại trang Bảng giá. Khi mua gói trả trước, giá, số ngày hiệu lực và hạn mức lượt xuất tại thời điểm xác nhận sẽ được ghi nhận cố định cho đơn hàng đó.',
            'Plan capabilities and limits are published on the Pricing page. When purchasing a prepaid term, the price, duration, and export quota shown at confirmation are locked for that order.',
          )}
        </p>
        <h2>{tr('4. Thanh toán, thuế và hóa đơn', '4. Payment, tax, and invoicing')}</h2>
        <p>
          {tr(
            'Các gói cá nhân được niêm yết theo giá trọn gói bằng VND tại trang Bảng giá. Sau khi xác nhận thanh toán, hệ thống tự động gửi email xác nhận kích hoạt gói gắn với mã đơn (#order_code); hiện tại chưa hỗ trợ xuất hóa đơn GTGT doanh nghiệp cho các gói cá nhân này. Khi cần đối soát hoặc tra cứu chứng từ đơn hàng, vui lòng liên hệ email hỗ trợ kèm mã đơn.',
            'Personal plans are listed as all-inclusive VND prices on the Pricing page. Once payment is confirmed, the system automatically sends an activation confirmation email tied to your order code (#order_code); corporate VAT invoices are not issued for these personal plans. Contact support with your order code for billing inquiries.',
          )}
        </p>
      </article>
    )
  }

  function renderPrivacy() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách riêng tư và Dữ liệu Google', 'Privacy Policy & Google Data')}</h1>
        <p className="muted">
          {tr('Đơn vị vận hành:', 'Operator:')} {sellerName} · {tr('Địa chỉ: Yên Phong, Bắc Ninh', 'Address: Yen Phong, Bac Ninh')}
          {supportEmail && <> · {tr('Liên hệ dữ liệu:', 'Data contact:')} <a href={'mailto:' + supportEmail}>{supportEmail}</a></>}
        </p>
        <h2>{tr('1. Dữ liệu LENEP thực sự lưu trữ', '1. Data actually stored by LENEP')}</h2>
        <ul>
          <li>{tr('Tài khoản và phiên: email đăng ký, mật khẩu băm bằng scrypt (nếu dùng mật khẩu), mã định danh Google (issuer/subject), phiên đăng nhập web (hiệu lực 14 ngày), phiên OAuth tạm (10 phút) và mã đặt lại mật khẩu dùng một lần (30 phút).', 'Accounts & sessions: email address, scrypt-hashed password (for local accounts), Google identifier (issuer/subject), 14-day web sessions, 10-minute OAuth states, and single-use 30-minute password reset tokens.')}</li>
          <li>{tr('Kết nối Google: token OAuth (access/refresh) được mã hóa AES-256-GCM trước khi lưu trong PostgreSQL.', 'Google connection: OAuth access/refresh tokens encrypted with AES-256-GCM before storage in PostgreSQL.')}</li>
          <li>{tr('Mẫu, nháp và lô xuất: mã tệp Docs/Sheets, tên tệp, tọa độ vùng đánh dấu, quy tắc trường, bản nháp nhập liệu, bản xem trước, dữ liệu dòng của lô xuất và lịch sử tạo bản sao.', 'Templates, drafts & batches: Docs/Sheets file IDs, file titles, marked coordinates, field rules, drafts, previews, batch row values, and save history.')}</li>
          <li>{tr('Đơn hàng và đối soát: mã đơn hàng, gói mua, số tiền, trạng thái thanh toán/hoàn tiền và nhật ký đối soát vận hành.', 'Orders & audit: order code, plan details, amount, payment/refund status, and reconciliation logs.')}</li>
        </ul>
        <h2>{tr('2. Phạm vi truy cập Google API', '2. Google API scope')}</h2>
        <p>
          {tr(
            'LENEP chỉ yêu cầu quyền Google Drive theo từng tệp (drive.file) kết hợp Google Picker cho Google Docs và Google Sheets mà bạn chủ động chọn. Ứng dụng không quét toàn bộ Drive, không bán hay chia sẻ dữ liệu tài liệu cho bên thứ ba và không dùng dữ liệu người dùng để huấn luyện mô hình AI.',
            'LENEP requests only per-file Google Drive access (drive.file) paired with Google Picker for Docs and Sheets you explicitly select. It does not scan your Drive, never sells or shares document data with third parties, and never uses user data to train AI models.',
          )}
        </p>
        <h2>{tr('3. Ngắt kết nối, thời hạn lưu và xóa dữ liệu', '3. Disconnection, retention, and data deletion')}</h2>
        <p>
          {tr(
            'Bạn có thể bấm Ngắt kết nối Google Drive bất cứ lúc nào trong mục Tài khoản (xóa token đã lưu khỏi PostgreSQL) hoặc thu hồi quyền trong phần Bảo mật của tài khoản Google. Khi có yêu cầu xóa tài khoản qua kênh Hỗ trợ, LENEP xóa thông tin đăng nhập, mẫu và bản nháp cá nhân; dữ liệu đơn hàng và nhật ký giao dịch được lưu giữ hoặc ẩn danh theo thời hạn tối thiểu của nghĩa vụ kế toán và pháp luật áp dụng.',
            'You may disconnect Google Drive anytime in Account settings (removing stored tokens from PostgreSQL) or revoke access in your Google Account security settings. Upon an account deletion request via Support, LENEP removes credentials, templates, and personal drafts; billing orders and reconciliation logs may be retained or anonymized as required by applicable accounting and tax laws.',
          )}
        </p>
      </article>
    )
  }

  function renderRefund() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách hoàn tiền và gia hạn', 'Refund & Renewal Policy')}</h1>
        <p className="muted">
          {tr('Đơn vị vận hành:', 'Operator:')} {sellerName} · {tr('Địa chỉ: Yên Phong, Bắc Ninh', 'Address: Yen Phong, Bac Ninh')}
          {supportEmail && <> · {tr('Hỗ trợ:', 'Support:')} <a href={'mailto:' + supportEmail}>{supportEmail}</a></>}
        </p>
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
        {path === '/ho-tro' && renderSupport()}
        {path === '/dieu-khoan' && renderTerms()}
        {path === '/rieng-tu' && renderPrivacy()}
        {path === '/hoan-tien' && renderRefund()}
      </main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <small className="muted">
            LENEP · {sellerName}{supportEmail ? ` · ${supportEmail}` : ''}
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
