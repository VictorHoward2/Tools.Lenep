import { canonicalPathFor, INDEXABLE_PUBLIC_PATHS, PUBLIC_META } from '../web/public-routes.ts'
import type { PublicPath } from '../web/public-routes.ts'

export type PublicPlanSummary = {
  pilot: boolean
  checkout: boolean
  premium: { amount: number; days: number; quota: number; currency: 'VND' } | null
  packages?: { amount: number; days: number; quota: number; currency: 'VND' }[]
  policies: { seller: string; support: string }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function pageHeadingAndBody(path: PublicPath, plan?: PublicPlanSummary): { h1: string; bodyHtml: string } {
  const seller = escapeHtml(plan?.policies.seller || 'LENEP')
  const support = plan?.policies.support
    ? `<p>Email hỗ trợ: <a href="mailto:${escapeHtml(plan.policies.support)}">${escapeHtml(plan.policies.support)}</a>.</p>`
    : '<p>Kênh email hỗ trợ chính thức sẽ được hiển thị tại đây khi mở bán thương mại.</p>'

  switch (path) {
    case '/':
    case '/gioi-thieu':
      return {
        h1: 'Điền mẫu Google Docs nhanh, giữ nguyên định dạng.',
        bodyHtml: `
          <p>Chọn vùng cần thay ngay trên Google Docs, tính toán Decimal, đọc tiền thành chữ Việt/Anh, xem trước rõ ràng rồi xuất bản sao hoặc hàng loạt từ Google Sheets và CSV.</p>
          <p><a href="/dang-nhap?mode=register">Dùng thử miễn phí</a> · <a href="/huong-dan">Xem hướng dẫn &amp; Demo</a> · <a href="/bang-gia">Xem bảng giá</a></p>
          <h2>3 bước tạo tài liệu đầu tiên</h2>
          <ol>
            <li><strong>Chọn &amp; đánh dấu trên Docs:</strong> Bôi đen đoạn chữ cần thay trực tiếp trong tài liệu. LENEP chỉ truy cập tệp bạn chọn.</li>
            <li><strong>Nhập dữ liệu &amp; xem trước:</strong> Tự tính công thức Decimal, đọc tiền thành chữ và đối chiếu Trước / Sau trước khi ghi.</li>
            <li><strong>Xuất bản sao hoặc hàng loạt:</strong> Lưu thành bản sao mới giữ nguyên mẫu gốc, hoặc xuất nhiều tệp từ CSV và Google Sheets.</li>
          </ol>`,
      }
    case '/bang-gia': {
      const list = plan?.packages?.length ? plan.packages : plan?.premium ? [plan.premium] : []
      const tierName = (days: number) => (days <= 31 ? 'Premium Tháng' : days <= 185 ? 'Premium 6 Tháng' : 'Premium Năm')
      const tierItems = list
        .map(item => `<li><strong>${tierName(item.days)}:</strong> ${new Intl.NumberFormat('vi-VN').format(item.amount)} VND / ${item.days} ngày — ${new Intl.NumberFormat('vi-VN').format(item.quota)} lượt xuất trong suốt ${item.days} ngày</li>`)
        .join('')
      const statusText = plan?.pilot
        ? '<p><strong>Trạng thái hiện tại:</strong> Đang mở dùng thử miễn phí toàn bộ tính năng Premium.</p>'
        : plan?.checkout
          ? '<p><strong>Trạng thái hiện tại:</strong> Đang mở đăng ký trả trước.</p>'
          : '<p><strong>Trạng thái hiện tại:</strong> Thanh toán trực tuyến chưa mở.</p>'
      return {
        h1: 'Bảng giá LENEP',
        bodyHtml: `
          <p>Miễn phí cho cập nhật từng tài liệu. Chọn gói Premium trả trước theo kỳ khi cần Gợi ý đánh dấu và Xuất hàng loạt.</p>
          <h2>Gói Khởi đầu · Miễn phí (0 VND)</h2>
          <ul>
            <li>Tạo và quản lý mẫu Google Docs.</li>
            <li>Xem trước Trước / Sau và lưu từng tài liệu.</li>
          </ul>
          <h2>Các gói LENEP Premium</h2>
          ${statusText}
          ${tierItems ? `<ul>${tierItems}</ul>` : ''}
          <p>1 lượt = 1 tài liệu tạo thành công từ lô xuất, tính trên toàn bộ kỳ hạn của gói (không giới hạn theo ngày). <a href="/huong-dan">Thử demo Docs / Sheets giả</a> · <a href="/dang-nhap?mode=register">Tạo tài khoản miễn phí</a></p>`,
      }
    }
    case '/huong-dan':
      return {
        h1: 'Hướng dẫn sử dụng và Demo LENEP',
        bodyHtml: `
          <p>Từ lúc kết nối Google Drive đến khi tạo xong bản sao đầu tiên chỉ mất vài phút.</p>
          <ol>
            <li><strong>Đăng nhập và kết nối Drive:</strong> Tạo tài khoản hoặc đăng nhập Google, sau đó kết nối Google Drive theo từng tệp (drive.file).</li>
            <li><strong>Mở Google Docs qua Picker:</strong> Chọn tài liệu mẫu từ Google Drive của bạn.</li>
            <li><strong>Đánh dấu vị trí và lưu mẫu:</strong> Chọn văn bản, đặt kiểu dữ liệu (số, công thức Decimal, đọc tiền VI/EN, ngày) và lưu mẫu.</li>
            <li><strong>Nhập dữ liệu, xem trước và lưu:</strong> Đối chiếu Trước / Sau rồi tạo bản sao mới hoặc ghi trực tiếp.</li>
          </ol>
          <p>Trang này cung cấp demo tương tác với hợp đồng Google Docs giả và bảng Google Sheets / CSV giả ngay trên trình duyệt. <a href="/bang-gia">Xem bảng giá</a></p>`,
      }
    case '/ho-tro':
      return {
        h1: 'Hỗ trợ và Câu hỏi thường gặp',
        bodyHtml: `
          <h2>Kênh hỗ trợ kỹ thuật &amp; đơn hàng</h2>
          ${support}
          <p>Thời gian phản hồi dự kiến: trong vòng 24 giờ làm việc. Khi gửi yêu cầu hỗ trợ, vui lòng cung cấp mã đơn hàng hoặc mã lô.</p>
          <h2>Câu hỏi thường gặp</h2>
          <ul>
            <li><strong>LENEP có đọc toàn bộ Google Drive không?</strong> Không. Ứng dụng chỉ dùng phạm vi drive.file kết hợp Google Picker cho các tệp bạn chọn.</li>
            <li><strong>Có làm hỏng kiểu chữ, bảng biểu hay Phụ lục không?</strong> Không. LENEP thay đúng tọa độ UTF-16 đã đánh dấu và kiểm tra dấu vân tay toàn tài liệu trước khi ghi.</li>
            <li><strong>Mất kết nối giữa lúc sao chép thì sao?</strong> Worker đối soát idempotent trên PostgreSQL kiểm tra lại kết quả trên Drive để tránh tạo trùng.</li>
          </ul>`,
      }
    case '/dieu-khoan':
      return {
        h1: 'Điều khoản sử dụng LENEP',
        bodyHtml: `
          <p>Đơn vị cung cấp và vận hành: ${seller} · Địa chỉ: Yên Phong, Bắc Ninh.</p>
          <p>LENEP là công cụ web hỗ trợ đánh dấu vùng biến trên Google Docs, kiểm tra quy tắc dữ liệu, xem trước kết quả và tạo bản sao hoặc xuất hàng loạt từ bảng LENEP, CSV và Google Sheets. Xem kênh hỗ trợ tại <a href="/ho-tro">Hỗ trợ</a>.</p>
          <h2>1. Tài khoản và quyền sử dụng tài liệu</h2>
          <p>Bạn bảo mật thông tin đăng nhập LENEP và bảo đảm có quyền hợp pháp để mở, sao chép và xuất các tài liệu, bảng dữ liệu đưa vào hệ thống, kể cả khi chứa thông tin của bên thứ ba.</p>
          <h2>2. Từ mẫu đến bản xuất</h2>
          <p>Lưu cấu hình mẫu ghi vùng đánh dấu NamedRange vào tệp Docs mở. Chọn Tạo bản sao để giữ nguyên nội dung mẫu gốc; chọn Ghi vào tài liệu hiện có sẽ cập nhật trực tiếp tệp đang mở. Hãy tự kiểm tra lại tên đối tác, số tiền, ngày ký và từng dòng dữ liệu trước khi phát hành hợp đồng.</p>
          <h2>3. Gói dịch vụ và hạn mức</h2>
          <p>Xem gói Miễn phí và Premium trả trước tại <a href="/bang-gia">Bảng giá</a>. 1 lượt tương ứng 1 tài liệu tạo thành công từ lô xuất; không tự động gia hạn.</p>
          <h2>4. Thanh toán, chứng từ và hỗ trợ</h2>
          <p>Các gói cá nhân niêm yết giá trọn gói bằng VND qua payOS và chưa hỗ trợ xuất hóa đơn GTGT doanh nghiệp. Nếu đã chuyển tiền nhưng gói chưa kích hoạt, hãy bấm Kiểm tra trạng thái trong Lịch sử đơn hàng hoặc gửi mã đơn (#code) tới <a href="/ho-tro">Hỗ trợ</a>. Xem thêm <a href="/hoan-tien">Chính sách hoàn tiền</a>.</p>
          <h2>5. Quyền và trách nhiệm của hai bên</h2>
          <p>LENEP bảo vệ dữ liệu theo <a href="/rieng-tu">Chính sách quyền riêng tư</a> và xử lý đối soát minh bạch; không điều khoản nào hạn chế quyền hợp pháp của bạn theo pháp luật Việt Nam.</p>`,
      }
    case '/rieng-tu':
      return {
        h1: 'Chính sách quyền riêng tư và Dữ liệu Google',
        bodyHtml: `
          <p>Đơn vị vận hành: ${seller} · Địa chỉ: Yên Phong, Bắc Ninh.</p>
          <p>LENEP chỉ truy cập từng tệp Google Docs, Google Sheets hoặc thư mục bạn chủ động chọn qua Google Picker và các bản sao do chính LENEP tạo ra. LENEP lưu thông tin tài khoản, token mã hóa, cấu hình mẫu, bản nháp, bản xem trước, dữ liệu dòng lô xuất và lịch sử lưu để phục vụ sử dụng liên tục và đối soát.</p>
          <h2>1. Đăng nhập Google và kết nối Drive</h2>
          <p>Đăng nhập Google chỉ xin quyền nhận diện (openid, email) và không mở được tệp Drive. Kết nối Google Drive dùng phạm vi drive.file theo từng tệp chọn qua Picker; việc dán URL không tự cấp thêm quyền mới.</p>
          <h2>2. Dữ liệu xử lý và bên nhận dữ liệu</h2>
          <p>Ngoài Google LLC (để xử lý tệp theo lệnh bạn), payOS chỉ nhận mã đơn và số tiền VND (không nhận nội dung hợp đồng), và email hỗ trợ/SMTP chỉ dùng cho thông báo tài khoản, đơn hàng và hỗ trợ. LENEP không bán dữ liệu, không quảng cáo và tuân thủ Google API Services User Data Policy (bao gồm Limited Use — không dùng dữ liệu Workspace để huấn luyện AI/ML).</p>
          <h2>3. Bảo vệ, lưu giữ, ngắt kết nối và xóa dữ liệu</h2>
          <p>Mật khẩu dùng scrypt, token Drive mã hóa AES-256-GCM, phiên web 14 ngày. Bạn có thể bấm Ngắt kết nối trong Tài khoản và kết nối, thu hồi quyền ở Google Account hoặc gửi yêu cầu xóa tài khoản qua <a href="/ho-tro">Hỗ trợ</a>; yêu cầu dữ liệu cá nhân được phản hồi trong 02 ngày làm việc và xử lý trong 20 ngày (tối đa 30 ngày với trường hợp phức tạp).</p>`,
      }
    case '/hoan-tien':
      return {
        h1: 'Chính sách hoàn tiền và gia hạn',
        bodyHtml: `
          <p>Đơn vị vận hành: ${seller} · Địa chỉ: Yên Phong, Bắc Ninh.</p>
          <h2>1. Cơ chế trả trước</h2>
          <p>Gói Premium sử dụng theo kỳ trả trước, không tự động trừ tiền định kỳ. Gia hạn trước hạn sẽ cộng nối tiếp vào cuối kỳ hiện tại.</p>
          <h2>2. Đối soát và hoàn tiền</h2>
          <p>Giao dịch bất thường được đưa vào trạng thái Cần đối soát. LENEP hoàn 100% trong vòng 7 ngày kể từ lúc thanh toán nếu phát sinh lỗi kỹ thuật phía hệ thống không khắc phục được hoặc thanh toán nhầm và tài khoản chưa sử dụng lượt xuất nào của kỳ đó; khi đã hoàn tiền, kỳ Premium tương ứng sẽ bị thu hồi.</p>`,
      }
    case '/dang-nhap':
      return {
        h1: 'Đăng nhập hoặc tạo tài khoản LENEP',
        bodyHtml: `<p>Đăng nhập bằng email/mật khẩu hoặc tài khoản Google để bắt đầu đánh dấu và xuất mẫu Google Docs. <a href="/">Quay về trang giới thiệu</a></p>`,
      }
  }
}

export function buildRobotsTxt(origin: string): string {
  const sitemapUrl = new URL('/sitemap.xml', origin).href
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth/',
    'Disallow: /admin',
    'Disallow: /dang-nhap',
    '',
    `Sitemap: ${sitemapUrl}`,
    '',
  ].join('\n')
}

export function buildSitemapXml(origin: string): string {
  const urls = INDEXABLE_PUBLIC_PATHS.map(route => {
    const loc = new URL(route, origin).href
    const priority = route === '/' ? '1.0' : ['/bang-gia', '/huong-dan'].includes(route) ? '0.9' : '0.7'
    return `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}

export function renderSeoHtml(
  templateHtml: string,
  route: PublicPath | '/admin',
  origin: string,
  plan?: PublicPlanSummary,
): string {
  const isAdmin = route === '/admin'
  const noindex = isAdmin || route === '/dang-nhap'
  const title = isAdmin ? 'Quản trị · LENEP' : PUBLIC_META[route].titleVi
  const description = isAdmin ? 'Trang quản trị vận hành LENEP.' : PUBLIC_META[route].descriptionVi
  const canonicalUrl = isAdmin ? '' : new URL(canonicalPathFor(route), origin).href
  const ogImage = new URL('/logo-512.png', origin).href

  const headTags = [
    noindex
      ? '<meta name="robots" content="noindex, nofollow" />'
      : `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    ...(!noindex
      ? [
          '<meta property="og:type" content="website" />',
          '<meta property="og:site_name" content="LENEP" />',
          '<meta property="og:locale" content="vi_VN" />',
          `<meta property="og:title" content="${escapeHtml(title)}" />`,
          `<meta property="og:description" content="${escapeHtml(description)}" />`,
          `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
          `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
        ]
      : []),
  ].join('\n    ')

  let html = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace('</head>', `    ${headTags}\n  </head>`)

  if (!isAdmin) {
    const { h1, bodyHtml } = pageHeadingAndBody(route, plan)
    const fallback = [
      '<div id="root">',
      '  <header>',
      '    <nav aria-label="Điều hướng chính">',
      '      <a href="/">LENEP</a> · ',
      '      <a href="/bang-gia">Bảng giá</a> · ',
      '      <a href="/huong-dan">Hướng dẫn &amp; Demo</a> · ',
      '      <a href="/ho-tro">Hỗ trợ</a> · ',
      '      <a href="/dang-nhap">Đăng nhập</a>',
      '    </nav>',
      '  </header>',
      '  <main>',
      `    <h1>${escapeHtml(h1)}</h1>`,
      bodyHtml,
      '  </main>',
      '  <footer>',
      '    <a href="/dieu-khoan">Điều khoản</a> · ',
      '    <a href="/rieng-tu">Riêng tư</a> · ',
      '    <a href="/hoan-tien">Hoàn tiền</a>',
      '  </footer>',
      '</div>',
    ].join('\n')
    html = html.replace('<div id="root"></div>', fallback)
  }

  return html
}
