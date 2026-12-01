import { useEffect, useId, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { ArrowRight, Check, FileSpreadsheet, FileText, Layers, Menu, ShieldCheck, Sparkles } from 'lucide-react'
import { NumberValue } from '../core/formula.ts'
import { words } from '../core/words.ts'
import type { Language } from '../core/words.ts'
import { api } from './api.ts'
import { BillingPanel } from './billing-panel.tsx'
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
          <div className="brand-icon" aria-hidden="true"><Layers size={22} /></div>
          <div className="brand-word">lenep<span>.</span></div>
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
          </ul>
        </nav>

        <div className="public-header-actions">
          <label className="language">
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
        <div className="demo-grid">
          <div className="card public-card">
            <h3>{tr('1. Nhập dữ liệu cho các trường đã đánh dấu', '1. Enter values for marked fields')}</h3>
            <div className="stack">
              <label>
                {tr('Số hợp đồng', 'Contract number')}
                <input value={contractNo} onChange={event => setContractNo(event.target.value)} maxLength={40} />
              </label>
              <label>
                {tr('Tên khách hàng (dùng chung 2 vị trí)', 'Customer name (linked to 2 locations)')}
                <input value={customerName} onChange={event => setCustomerName(event.target.value)} maxLength={120} />
              </label>
              <div className="settings-grid">
                <label>
                  {tr('Đơn giá (VND)', 'Unit price (VND)')}
                  <input value={unitPrice} inputMode="decimal" onChange={event => setUnitPrice(event.target.value)} />
                </label>
                <label>
                  {tr('Số lượng', 'Quantity')}
                  <input value={quantity} inputMode="decimal" onChange={event => setQuantity(event.target.value)} />
                </label>
              </div>
              <div className="settings-grid">
                <label>
                  {tr('Ngày ký', 'Signing date')}
                  <input type="date" value={signDate} onChange={event => setSignDate(event.target.value)} />
                </label>
                <label>
                  {tr('Ngôn ngữ đọc tiền', 'Amount words language')}
                  <select value={wordsLang} onChange={event => setWordsLang(event.target.value as Language)}>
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
                <span className="demo-mark">{contractNo || '125'}</span>
              </p>
              <p>
                {tr('Ngày ký:', 'Date:')} <span className="demo-mark">{formattedDate}</span>
              </p>
              <p>
                {tr('Bên A (Khách hàng):', 'Client:')} <span className="demo-mark">{customerName || tr('(trống)', '(blank)')}</span>
              </p>
              <p>
                {tr('Giá trị hợp đồng:', 'Contract total:')}{' '}
                <span className="demo-mark">{parsedCalculation.formattedTotal} VND</span>{' '}
                ({tr('Bằng chữ:', 'In words:')} <span className="demo-mark">{parsedCalculation.spelled}</span>)
              </p>
              <p>
                {tr('Đại diện Bên A:', 'Client representative:')}{' '}
                <span className="demo-mark">{customerName || tr('(trống)', '(blank)')}</span>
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

  useEffect(() => {
    api<PublicPlans>('billing/plans', lang).then(setPlans).catch(() => {})
  }, [lang])

  const sellerName = plans?.policies.seller || 'LENEP'
  const supportEmail = plans?.policies.support || ''

  function renderHome() {
    return (
      <>
        <section className="public-hero">
          <div className="public-hero-copy">
            <span className="public-eyebrow">
              <Sparkles size={14} aria-hidden="true" />
              {tr('Mẫu Google Docs thông minh · Giữ nguyên định dạng', 'Smart Google Docs templates · Formatting preserved')}
            </span>
            <h1>
              {tr(
                'Đánh dấu và điền hợp đồng Google Docs chính xác — không vỡ bố cục.',
                'Mark and fill Google Docs contracts accurately without breaking layout.',
              )}
            </h1>
            <p className="public-lead">
              {tr(
                'LENEP giúp bạn bôi đen các vị trí cần thay trực tiếp trên Google Docs, tính toán Decimal, đọc tiền thành chữ Việt/Anh, xem trước từng dòng thay đổi rồi tạo bản sao hoặc xuất hàng loạt từ bảng và Google Sheets.',
                'Select text directly inside your Google Docs, compute with Decimal precision, spell currency in Vietnamese or English, preview every replacement, and export single copies or batches from tables and Google Sheets.',
              )}
            </p>
            <div className="auth-actions">
              {signedIn ? (
                <button type="button" className="button primary" onClick={enterApp}>
                  {tr('Vào khu làm việc', 'Open workspace')}<ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button type="button" className="button primary" onClick={() => openAuth('register')}>
                    {tr('Dùng thử miễn phí', 'Try for free')}<ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <button type="button" className="button subtle" onClick={() => openAuth('login')}>
                    {tr('Đăng nhập', 'Sign in')}
                  </button>
                </>
              )}
              <Link href="/huong-dan" navigate={navigate} className="button subtle">
                {tr('Xem demo Docs / Sheets giả', 'Try interactive demo')}
              </Link>
            </div>
          </div>

          <div className="public-hero-card" aria-label={tr('Minh họa thay đổi trên Google Docs', 'Sample Google Docs replacement')}>
            <small>{tr('Ví dụ: 1 lần nhập → cập nhật đồng bộ nhiều vị trí', 'Example: one input updates multiple linked regions')}</small>
            <div className="public-doc-sample">
              <p><strong>{tr('HỢP ĐỒNG SỐ', 'CONTRACT NO.')}</strong> <span className="demo-mark">126</span></p>
              <p>{tr('Khách hàng:', 'Client:')} <span className="demo-mark">Công ty TNHH An Khang</span></p>
              <p>{tr('Tổng giá trị:', 'Total:')} <span className="demo-mark">3.750.000 đ</span> (<span className="demo-mark">{tr('Ba triệu bảy trăm năm mươi nghìn đồng chẵn', 'Three million seven hundred fifty thousand Vietnamese dong')}</span>)</p>
              <p className="muted">{tr('Bảng biểu, tiêu đề, chữ đậm/nghiêng, Phụ lục và tab phụ được giữ nguyên.', 'Tables, headers, bold/italic styles, appendices, and child tabs stay intact.')}</p>
            </div>
            <div className="auth-actions">
              <Link href="/bang-gia" navigate={navigate} className="link-button">
                {plans?.pilot
                  ? tr('Đang mở dùng thử Premium miễn phí →', 'Premium is free during testing →')
                  : tr('Xem bảng giá và trạng thái mở bán →', 'View pricing and availability →')}
              </Link>
            </div>
          </div>
        </section>

        <section className="stack" aria-labelledby="how-it-works">
          <h2 id="how-it-works">{tr('Cách tạo tài liệu đầu tiên trong 4 bước', 'Create your first document in 4 steps')}</h2>
          <div className="public-grid">
            {[
              [
                tr('Chọn đúng tệp Google Docs', 'Choose your Google Docs file'),
                tr('Kết nối Google Drive với quyền theo từng tệp (drive.file) qua Google Picker — LENEP chỉ truy cập tài liệu bạn chọn.', 'Connect Google Drive with per-file access (drive.file) via Google Picker — LENEP only sees files you explicitly select.'),
              ],
              [
                tr('Đánh dấu & đặt quy tắc trường', 'Mark regions & configure rules'),
                tr('Bôi đen hoặc chạm để chọn đoạn chữ cần thay, gộp nhiều chỗ dùng chung giá trị, đặt công thức Decimal, tiền thành chữ VI/EN hoặc ngày.', 'Select text by mouse, touch, or search; link repeated locations; add Decimal formulas, VI/EN words, or date rules.'),
              ],
              [
                tr('Xem trước từng vị trí Trước / Sau', 'Review Before / After preview'),
                tr('Kiểm tra bảng đối chiếu thay đổi trước khi ghi. Xác nhận ngày chốt theo múi giờ và phát hiện sớm xung đột revision.', 'Inspect every replacement before saving, with timezone-pinned dates and revision conflict protection.'),
              ],
              [
                tr('Lưu bản sao hoặc xuất hàng loạt', 'Save copy or export in batches'),
                tr('Ghi đè bản hiện có, tạo bản sao mới giữ nguyên mẫu gốc, hoặc xuất hàng loạt từ bảng LENEP, CSV UTF-8 và Google Sheets.', 'Write directly, save as a new copy, or batch export from LENEP tables, UTF-8 CSV, and Google Sheets.'),
              ],
            ].map(([heading, body], index) => (
              <article key={heading} className="card public-card">
                <div className="public-step-badge" aria-hidden="true">{index + 1}</div>
                <h3>{heading}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="public-grid" aria-label={tr('Điểm nổi bật kỹ thuật', 'Key technical guarantees')}>
          <article className="card public-card">
            <ShieldCheck size={20} color="#5447c6" aria-hidden="true" />
            <h3>{tr('Quyền tối thiểu theo từng tệp', 'Least-privilege file access')}</h3>
            <p>
              {tr(
                'Sử dụng phạm vi Google drive.file thay vì quyền đọc toàn bộ Drive. Token được mã hóa AES-256-GCM và có thể ngắt kết nối bất cứ lúc nào.',
                'Uses Google’s per-file drive.file scope instead of full-Drive access. OAuth tokens are encrypted with AES-256-GCM and revocable at any time.',
              )}
            </p>
          </article>
          <article className="card public-card">
            <FileText size={20} color="#5447c6" aria-hidden="true" />
            <h3>{tr('Kiểm tra toàn vẹn tài liệu', 'Document integrity verification')}</h3>
            <p>
              {tr(
                'Xử lý chuẩn tọa độ UTF-16, NamedRange và dấu vân tay cấu trúc toàn bộ tab để tránh cắt nhầm ký tự tiếng Việt hay làm xô lệch Phụ lục.',
                'Handles UTF-16 coordinates, NamedRanges, and whole-document tab fingerprints to avoid splitting combining characters or altering appendices.',
              )}
            </p>
          </article>
          <article className="card public-card">
            <FileSpreadsheet size={20} color="#5447c6" aria-hidden="true" />
            <h3>{tr('Sẵn sàng cho Miễn phí và Premium', 'Ready for single docs and batches')}</h3>
            <p>
              {tr(
                'Gói Miễn phí phục vụ cập nhật từng tài liệu; gói Premium bổ sung Gợi ý đánh dấu và Xuất hàng loạt tới 100 dòng mỗi lô.',
                'The Free plan covers single-document templates and updates; Premium adds Suggested Marks and batch exports up to 100 rows per batch.',
              )}
            </p>
          </article>
        </section>
      </>
    )
  }

  function renderPricing() {
    return (
      <>
        <div className="public-page-head">
          <h1>{tr('Bảng giá và gói dịch vụ LENEP', 'LENEP Plans and Pricing')}</h1>
          <p className="muted">
            {tr(
              'Xem chi tiết tính năng giữa gói Miễn phí và Premium trả trước, cũng như trạng thái mở bán hiện tại của hệ thống.',
              'Compare Free and prepaid Premium features along with current availability.',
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
          <h2>{tr('Đối chiếu nhanh theo nhu cầu sử dụng', 'Quick feature comparison')}</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr('Tính năng', 'Feature')}</th>
                  <th scope="col">{tr('Miễn phí', 'Free')}</th>
                  <th scope="col">Premium</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{tr('Đánh dấu Google Docs, công thức Decimal, đọc tiền VI/EN', 'Google Docs marking, Decimal formulas, VI/EN words')}</th>
                  <td>{tr('Có', 'Included')}</td>
                  <td>{tr('Có', 'Included')}</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Xem trước Trước/Sau và lưu từng bản sao hoặc ghi đè', 'Before/After preview and single-doc save')}</th>
                  <td>{tr('Có', 'Included')}</td>
                  <td>{tr('Có', 'Included')}</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Gợi ý đánh dấu tự động trên tài liệu mới', 'Automatic mark suggestions')}</th>
                  <td>—</td>
                  <td>{tr('Có', 'Included')}</td>
                </tr>
                <tr>
                  <th scope="row">{tr('Xuất hàng loạt từ bảng LENEP, CSV UTF-8 và Google Sheets', 'Batch export from LENEP tables, UTF-8 CSV & Google Sheets')}</th>
                  <td>—</td>
                  <td>{tr('Tối đa 100 dòng / 80 cột mỗi lô', 'Up to 100 rows / 80 columns per batch')}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="auth-actions">
            <Link href="/huong-dan" navigate={navigate} className="button subtle">
              {tr('Thử demo Docs / Sheets trước khi đăng nhập', 'Try interactive demo first')}
            </Link>
            {!signedIn && (
              <button type="button" className="button primary" onClick={() => openAuth('register')}>
                {tr('Tạo tài khoản miễn phí', 'Create free account')}
              </button>
            )}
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
              'Khi gửi yêu cầu hỗ trợ về lô tài liệu hoặc đơn thanh toán, vui lòng chỉ gửi mã đơn hàng (#code) hoặc mã lô — không gửi nội dung hợp đồng hay dữ liệu nhạy cảm.',
              'When requesting help with a batch or payment order, share only your order code or batch ID — never send confidential document contents.',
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
        <p className="muted">{tr('Đơn vị vận hành:', 'Operator:')} {sellerName}</p>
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
      </article>
    )
  }

  function renderPrivacy() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách riêng tư và Dữ liệu Google', 'Privacy Policy & Google Data')}</h1>
        <p className="muted">{tr('Đơn vị vận hành:', 'Operator:')} {sellerName}</p>
        <h2>{tr('1. Dữ liệu LENEP lưu trữ', '1. Data stored by LENEP')}</h2>
        <ul>
          <li>{tr('Thông tin tài khoản: địa chỉ email đăng ký, mật khẩu đã băm bằng thuật toán scrypt (nếu dùng mật khẩu) và mã định danh Google (nếu đăng nhập Google).', 'Account details: email address, scrypt-hashed password (for local accounts), and Google subject identifier (for Google sign-in).')}</li>
          <li>{tr('Kết nối Google Drive: token truy cập/làm mới được mã hóa bằng AES-256-GCM trước khi lưu trong PostgreSQL.', 'Google Drive connection: OAuth access/refresh tokens encrypted with AES-256-GCM before storage in PostgreSQL.')}</li>
          <li>{tr('Dữ liệu mẫu và lịch sử: tọa độ vùng đánh dấu, cấu hình trường, bản nháp, bản xem trước, dữ liệu dòng của lô xuất và trạng thái đơn hàng.', 'Templates & history: marked region coordinates, field rules, drafts, previews, batch row values, and billing order records.')}</li>
        </ul>
        <h2>{tr('2. Phạm vi truy cập Google API', '2. Google API scope')}</h2>
        <p>
          {tr(
            'LENEP chỉ yêu cầu quyền Google Drive theo từng tệp (drive.file) kết hợp với Google Picker. Ứng dụng không quét toàn bộ Drive của bạn và không chia sẻ dữ liệu tài liệu cho bên thứ ba hoặc dùng để huấn luyện mô hình AI.',
            'LENEP requests only per-file Google Drive access (drive.file) paired with Google Picker. It does not scan your Drive and does not sell or share document data with third parties or use it to train AI models.',
          )}
        </p>
        <h2>{tr('3. Ngắt kết nối và xóa dữ liệu', '3. Disconnecting and data removal')}</h2>
        <p>
          {tr(
            'Bạn có thể bấm Ngắt kết nối Google Drive bất cứ lúc nào trong mục Tài khoản hoặc thu hồi quyền trực tiếp trong phần Bảo mật của tài khoản Google. Nếu cần hỗ trợ xử lý dữ liệu tài khoản, hãy liên hệ qua trang Hỗ trợ.',
            'You may disconnect Google Drive at any time from Account settings or revoke access in your Google Account security settings. Contact Support for account data inquiries.',
          )}
        </p>
      </article>
    )
  }

  function renderRefund() {
    return (
      <article className="card public-article">
        <h1>{tr('Chính sách hoàn tiền và gia hạn', 'Refund & Renewal Policy')}</h1>
        <p className="muted">{tr('Đơn vị vận hành:', 'Operator:')} {sellerName}</p>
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
            'Yêu cầu hoàn tiền đối với giao dịch lỗi kỹ thuật hoặc thanh toán nhầm được xử lý qua kênh thanh toán của đơn vị bán sau khi đối chiếu mã đơn hàng. Khi đã hoàn tiền, kỳ Premium gắn với đơn hàng tương ứng sẽ bị thu hồi.',
            'Refund requests for technical failures or duplicate payments are processed through the seller’s payment channel after verifying the order code. Once refunded, the Premium term tied to that order is revoked.',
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
