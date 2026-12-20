export type PublicPath =
  | '/'
  | '/gioi-thieu'
  | '/bang-gia'
  | '/huong-dan'
  | '/mau-hop-dong-dich-vu'
  | '/ho-tro'
  | '/dieu-khoan'
  | '/rieng-tu'
  | '/hoan-tien'
  | '/dang-nhap'

export const INDEXABLE_PUBLIC_PATHS: readonly PublicPath[] = [
  '/',
  '/bang-gia',
  '/huong-dan',
  '/mau-hop-dong-dich-vu',
  '/ho-tro',
  '/dieu-khoan',
  '/rieng-tu',
  '/hoan-tien',
]

export const PUBLIC_SPA_PATHS: readonly PublicPath[] = [
  '/gioi-thieu',
  '/bang-gia',
  '/huong-dan',
  '/mau-hop-dong-dich-vu',
  '/ho-tro',
  '/dieu-khoan',
  '/rieng-tu',
  '/hoan-tien',
  '/dang-nhap',
]

export function canonicalPathFor(path: PublicPath): PublicPath {
  return path === '/gioi-thieu' ? '/' : path
}

export type PublicMeta = {
  titleVi: string
  titleEn: string
  descriptionVi: string
  descriptionEn: string
}

export const PUBLIC_META: Record<PublicPath, PublicMeta> = {
  '/': {
    titleVi: 'LENEP · Đánh dấu và xuất mẫu Google Docs chính xác',
    titleEn: 'LENEP · Mark and export Google Docs templates accurately',
    descriptionVi: 'Đánh dấu biến trực tiếp trên Google Docs, tính toán Decimal, đọc số thành chữ VI/EN và xuất bản sao hoặc hàng loạt mà vẫn giữ định dạng.',
    descriptionEn: 'Mark fields directly on Google Docs, calculate with Decimal precision, spell numbers in VI/EN, and export single copies or batches while preserving formatting.',
  },
  '/gioi-thieu': {
    titleVi: 'Giới thiệu · LENEP',
    titleEn: 'Overview · LENEP',
    descriptionVi: 'Tìm hiểu cách LENEP giữ nguyên định dạng Google Docs khi điền hợp đồng, biên bản và xuất hàng loạt từ Google Sheets hoặc CSV.',
    descriptionEn: 'Learn how LENEP preserves Google Docs formatting when filling contracts, minutes, and running batch exports from Google Sheets or CSV.',
  },
  '/bang-gia': {
    titleVi: 'Bảng giá · LENEP',
    titleEn: 'Pricing · LENEP',
    descriptionVi: 'So sánh gói Miễn phí và LENEP Premium cùng trạng thái mở bán hiện tại.',
    descriptionEn: 'Compare the Free plan and LENEP Premium along with current availability.',
  },
  '/huong-dan': {
    titleVi: 'Hướng dẫn và Demo · LENEP',
    titleEn: 'Guide & Demo · LENEP',
    descriptionVi: 'Xem hướng dẫn 4 bước và thử demo tương tác bằng dữ liệu Docs và Sheets giả ngay trên trình duyệt.',
    descriptionEn: 'Follow the 4-step guide and try an interactive demo with sample Docs and Sheets data right in your browser.',
  },
  '/mau-hop-dong-dich-vu': {
    titleVi: 'Mẫu hợp đồng dịch vụ Google Docs dùng thử · LENEP',
    titleEn: 'Interactive Google Docs Service Contract Template · LENEP',
    descriptionVi: 'Thử điền mẫu hợp đồng dịch vụ, đổi tên khách hàng và xem trước kết quả ngay trong trình duyệt. Dữ liệu minh họa, không cần đăng nhập.',
    descriptionEn: 'Try filling a service contract template, update the client name, and preview the result in your browser. Sample data with no sign-in required.',
  },
  '/ho-tro': {
    titleVi: 'Hỗ trợ · LENEP',
    titleEn: 'Support · LENEP',
    descriptionVi: 'Câu hỏi thường gặp về quyền Google Drive theo tệp, xem trước thay đổi, gói Premium và kênh hỗ trợ LENEP.',
    descriptionEn: 'Frequently asked questions about per-file Google Drive access, change previews, Premium plans, and LENEP support.',
  },
  '/dieu-khoan': {
    titleVi: 'Điều khoản sử dụng · LENEP',
    titleEn: 'Terms of Service · LENEP',
    descriptionVi: 'Điều khoản sử dụng dịch vụ đánh dấu và xuất tài liệu Google Docs LENEP.',
    descriptionEn: 'Terms of Service for the LENEP Google Docs template marking and export service.',
  },
  '/rieng-tu': {
    titleVi: 'Chính sách riêng tư · LENEP',
    titleEn: 'Privacy Policy · LENEP',
    descriptionVi: 'Thông tin về dữ liệu tài khoản, phạm vi Google Drive theo tệp và cách LENEP bảo vệ thông tin xác thực.',
    descriptionEn: 'Details on account data, per-file Google Drive permissions, and how LENEP protects stored credentials.',
  },
  '/hoan-tien': {
    titleVi: 'Chính sách hoàn tiền và gia hạn · LENEP',
    titleEn: 'Refund & Renewal Policy · LENEP',
    descriptionVi: 'Quy định về kỳ hạn gói LENEP Premium trả trước, gia hạn chủ động, đối soát và hoàn tiền.',
    descriptionEn: 'Rules for prepaid LENEP Premium terms, manual renewals, reconciliation, and refunds.',
  },
  '/dang-nhap': {
    titleVi: 'Đăng nhập hoặc dùng thử · LENEP',
    titleEn: 'Sign in or try LENEP',
    descriptionVi: 'Đăng nhập hoặc tạo tài khoản LENEP để kết nối Google Drive và tạo mẫu tài liệu đầu tiên.',
    descriptionEn: 'Sign in or create a LENEP account to connect Google Drive and create your first template.',
  },
}

export function matchPublicPath(pathname: string): PublicPath | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (clean === '/') return '/'
  return (PUBLIC_SPA_PATHS as readonly string[]).includes(clean) ? (clean as PublicPath) : null
}
