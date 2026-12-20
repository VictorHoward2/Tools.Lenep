import { canonicalPathFor, INDEXABLE_PUBLIC_PATHS, PUBLIC_META } from '../web/public-routes.ts'
import type { PublicPath } from '../web/public-routes.ts'

export type PublicPlanSummary = {
  pilot: boolean
  checkout: boolean
  premium: { amount: number; days: number; quota: number; currency: 'VND' } | null
  packages?: { amount: number; days: number; quota: number; currency: 'VND' }[]
  policies: { seller: string; support: string }
}

type PlanTier = {
  name: string
  amount: number
  days: number
  quota: number
  currency: 'VND'
}

type FaqItem = {
  question: string
  answer: string
}

const GUIDE_STEPS: ReadonlyArray<{ name: string; text: string }> = [
  {
    name: 'Đăng nhập và kết nối Drive',
    text: 'Tạo tài khoản hoặc đăng nhập Google, sau đó kết nối Google Drive theo từng tệp (phạm vi drive.file).',
  },
  {
    name: 'Mở Google Docs qua Picker',
    text: 'Chọn tài liệu Google Docs mẫu trực tiếp từ Google Picker.',
  },
  {
    name: 'Đánh dấu vị trí và lưu mẫu',
    text: 'Chọn đoạn văn bản cần thay, đặt kiểu dữ liệu (chuỗi, số nguyên/thập phân, công thức Decimal, đọc tiền VI/EN, ngày) và lưu cấu hình NamedRange.',
  },
  {
    name: 'Nhập dữ liệu, xem trước và lưu',
    text: 'Đối chiếu từng vị trí Trước / Sau rồi lưu thành bản sao mới, ghi trực tiếp hoặc xuất hàng loạt từ bảng LENEP, CSV và Google Sheets.',
  },
]

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: 'LENEP là gì và giải quyết bài toán nào?',
    answer: 'LENEP là ứng dụng web đánh dấu trực tiếp các vùng biến trên Google Docs bằng tọa độ UTF-16 và NamedRange, tự động tính toán theo chuẩn Decimal 50 chữ số có nghĩa, đọc số tiền thành chữ tiếng Việt/tiếng Anh và xuất bản sao hoặc hàng loạt từ Google Sheets và CSV mà vẫn giữ nguyên định dạng gốc.',
  },
  {
    question: 'LENEP có đọc toàn bộ Google Drive của tôi không?',
    answer: 'Không. Đăng nhập Google chỉ dùng quyền nhận diện openid và email. Kết nối Drive chỉ xin phạm vi drive.file kết hợp Google Picker, nên LENEP chỉ truy cập được những tệp hoặc thư mục bạn chủ động chọn và các bản sao do chính LENEP tạo ra.',
  },
  {
    question: 'Khi ghi dữ liệu có làm hỏng chữ đậm, bảng biểu hay Phụ lục không?',
    answer: 'Không. LENEP chỉ thay đúng tọa độ UTF-16 đã đánh dấu, giữ nguyên định dạng ký tự đầu vùng, bảng, đầu trang, chân trang, ảnh nội tuyến và các tab khác. Các trường chọn giữ hiện tại sinh 0 lệnh ghi, và hệ thống kiểm tra revision cùng dấu vân tay toàn tài liệu trước khi ghi.',
  },
  {
    question: 'LENEP có dùng tài liệu Google Docs hay dữ liệu khách hàng để huấn luyện AI không?',
    answer: 'Không. LENEP không bán dữ liệu, không hiển thị quảng cáo và tuân thủ Google API Services User Data Policy (bao gồm Limited Use — không sử dụng dữ liệu Google Workspace để huấn luyện mô hình AI/ML).',
  },
  {
    question: 'Độ chính xác tính toán số, tiền tệ và ngày tháng trong LENEP thế nào?',
    answer: 'Các biểu thức số dùng Decimal với 50 chữ số có nghĩa và làm tròn ROUND_HALF_UP. Tiền tệ VND làm tròn 0 chữ số lẻ, USD làm tròn 2 chữ số lẻ và nhất quán với phần đọc số thành chữ tiếng Việt/tiếng Anh. Phép tính ngày kẹp xuống ngày cuối tháng đích khi cộng tháng hoặc năm.',
  },
  {
    question: 'Nếu kết nối bị gián đoạn giữa lúc đang tạo bản sao hoặc ghi tài liệu thì sao?',
    answer: 'Mỗi thao tác lưu có khóa idempotency riêng. Worker đối soát trên PostgreSQL tự kiểm tra lại trạng thái trên Google Drive và Google Docs theo marker để tránh tạo trùng bản sao hay cấp trùng số tự tăng.',
  },
  {
    question: 'Gói Miễn phí và LENEP Premium khác nhau thế nào?',
    answer: 'Gói Miễn phí cho phép tạo mẫu và xem trước, lưu từng tài liệu Google Docs. LENEP Premium là gói trả trước theo kỳ (không tự động gia hạn), mở khóa Gợi ý đánh dấu tự động và Xuất hàng loạt từ bảng LENEP, CSV hoặc Google Sheets; 1 lượt được tính cho 1 tài liệu tạo thành công từ lô xuất.',
  },
]

const AI_CRAWLER_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'PerplexityBot',
  'ClaudeBot',
  'Claude-User',
  'Google-Extended',
] as const

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function tierName(days: number): string {
  return days <= 31 ? 'Premium Tháng' : days <= 185 ? 'Premium 6 Tháng' : 'Premium Năm'
}

function planTiers(plan?: PublicPlanSummary): PlanTier[] {
  const list = plan?.packages?.length ? plan.packages : plan?.premium ? [plan.premium] : []
  return list.map(item => ({
    name: tierName(item.days),
    amount: item.amount,
    days: item.days,
    quota: item.quota,
    currency: item.currency,
  }))
}

function planStatusSentence(plan?: PublicPlanSummary): string {
  if (plan?.pilot) return 'Đang mở dùng thử miễn phí toàn bộ tính năng Premium.'
  if (plan?.checkout) return 'Đang mở đăng ký trả trước qua payOS.'
  return 'Thanh toán trực tuyến chưa mở.'
}

function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount)
}

function safeJsonLd(graph: unknown[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')
}

function buildJsonLd(route: PublicPath, origin: string, plan?: PublicPlanSummary): string {
  const seller = plan?.policies.seller || 'LENEP'
  const support = plan?.policies.support || ''
  const canonicalUrl = new URL(canonicalPathFor(route), origin).href
  const homeUrl = new URL('/', origin).href
  const logoUrl = new URL('/logo-512.png', origin).href
  const orgId = `${homeUrl}#organization`
  const websiteId = `${homeUrl}#website`
  const appId = `${homeUrl}#software`

  const organization: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': orgId,
    name: seller,
    url: homeUrl,
    logo: logoUrl,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Yên Phong',
      addressRegion: 'Bắc Ninh',
      addressCountry: 'VN',
    },
    ...(support ? { email: support } : {}),
  }

  const website: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: 'LENEP',
    url: homeUrl,
    inLanguage: ['vi', 'en'],
    publisher: { '@id': orgId },
  }

  const tiers = planTiers(plan)
  const offers: Record<string, unknown>[] = [
    {
      '@type': 'Offer',
      name: 'Gói Khởi đầu (Miễn phí)',
      price: '0',
      priceCurrency: 'VND',
      description: 'Tạo và quản lý mẫu Google Docs, xem trước Trước / Sau và xuất từng tài liệu.',
    },
    ...tiers.map(tier => ({
      '@type': 'Offer',
      name: `LENEP ${tier.name}`,
      price: String(tier.amount),
      priceCurrency: tier.currency,
      description: `${formatVnd(tier.quota)} lượt xuất thành công trong ${tier.days} ngày (trả trước theo kỳ, không tự động gia hạn).`,
    })),
  ]

  const softwareApp: Record<string, unknown> = {
    '@type': 'SoftwareApplication',
    '@id': appId,
    name: 'LENEP',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: ['vi', 'en'],
    url: homeUrl,
    image: logoUrl,
    description: PUBLIC_META['/'].descriptionVi,
    publisher: { '@id': orgId },
    featureList: [
      'Đánh dấu vùng biến trực tiếp trên Google Docs theo tọa độ UTF-16 và NamedRange',
      'Tính toán công thức chính xác theo chuẩn Decimal 50 chữ số có nghĩa',
      'Đọc số và số tiền thành chữ tiếng Việt / tiếng Anh (VND, USD)',
      'Kiểm tra revision và dấu vân tay toàn tài liệu trước khi ghi',
      'Xuất bản sao mới hoặc ghi trực tiếp với cơ chế idempotency trên PostgreSQL',
      'Xuất tài liệu hàng loạt từ bảng LENEP, tệp CSV và Google Sheets (Premium)',
    ],
    offers,
  }

  const pageMeta = PUBLIC_META[route]
  const webPage: Record<string, unknown> = {
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: pageMeta.titleVi,
    description: pageMeta.descriptionVi,
    inLanguage: 'vi',
    isPartOf: { '@id': websiteId },
    publisher: { '@id': orgId },
  }

  const graph: Record<string, unknown>[] = [organization, website, webPage]

  if (route === '/' || route === '/gioi-thieu' || route === '/bang-gia') {
    graph.push(softwareApp)
  }

  if (route === '/huong-dan') {
    graph.push({
      '@type': 'HowTo',
      name: 'Cách đánh dấu và xuất mẫu Google Docs bằng LENEP',
      description: pageMeta.descriptionVi,
      totalTime: 'PT5M',
      tool: [
        { '@type': 'HowToTool', name: 'Google Docs' },
        { '@type': 'HowToTool', name: 'Google Drive' },
        { '@type': 'HowToTool', name: 'Google Sheets' },
        { '@type': 'HowToTool', name: 'CSV' },
      ],
      step: GUIDE_STEPS.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.name,
        text: step.text,
      })),
    })
  }

  if (route === '/ho-tro') {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: FAQ_ITEMS.map(item => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    })
  }

  return safeJsonLd(graph)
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
          <section aria-labelledby="lenep-what">
            <h2 id="lenep-what">LENEP là gì?</h2>
            <p>${escapeHtml(FAQ_ITEMS[0].answer)}</p>
            <ul>
              <li><strong>Quyền tối thiểu theo tệp:</strong> Chỉ dùng phạm vi <code>drive.file</code> qua Google Picker, không đọc toàn bộ Google Drive.</li>
              <li><strong>Giữ nguyên bố cục:</strong> Thay đúng tọa độ UTF-16 đã đánh dấu, giữ kiểu chữ, bảng biểu, đầu/chân trang và các tab Phụ lục.</li>
              <li><strong>Tính toán chính xác:</strong> Chuẩn Decimal 50 chữ số có nghĩa, làm tròn <code>ROUND_HALF_UP</code>, hỗ trợ ngày tháng và đọc tiền VND/USD bằng tiếng Việt và tiếng Anh.</li>
              <li><strong>An toàn khi lưu:</strong> Đối chiếu revision, dấu vân tay toàn tài liệu và worker đối soát idempotent trên PostgreSQL.</li>
            </ul>
          </section>
          <section aria-labelledby="lenep-steps">
            <h2 id="lenep-steps">3 bước tạo tài liệu đầu tiên</h2>
            <ol>
              <li><strong>Chọn &amp; đánh dấu trên Docs:</strong> Bôi đen đoạn chữ cần thay trực tiếp trong tài liệu. LENEP chỉ truy cập tệp bạn chọn.</li>
              <li><strong>Nhập dữ liệu &amp; xem trước:</strong> Tự tính công thức Decimal, đọc tiền thành chữ và đối chiếu Trước / Sau trước khi ghi.</li>
              <li><strong>Xuất bản sao hoặc hàng loạt:</strong> Lưu thành bản sao mới giữ nguyên mẫu gốc, hoặc xuất nhiều tệp từ CSV và Google Sheets.</li>
            </ol>
          </section>
          <section aria-labelledby="lenep-compare">
            <h2 id="lenep-compare">So sánh quy trình xuất Google Docs</h2>
            <table>
              <thead>
                <tr>
                  <th>Tiêu chí</th>
                  <th>Sửa tay trên Docs</th>
                  <th>LENEP Miễn phí</th>
                  <th>LENEP Premium</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Định dạng mẫu &amp; Phụ lục</td>
                  <td>Dễ sót hoặc lệch kiểu chữ khi tìm &amp; thay</td>
                  <td>Giữ nguyên theo tọa độ UTF-16 và kiểm tra dấu vân tay</td>
                  <td>Giữ nguyên theo tọa độ UTF-16 và kiểm tra dấu vân tay</td>
                </tr>
                <tr>
                  <td>Công thức, ngày &amp; đọc tiền thành chữ</td>
                  <td>Tính và gõ lại thủ công</td>
                  <td>Tự động theo Decimal 50 chữ số và đọc VI/EN</td>
                  <td>Tự động theo Decimal 50 chữ số và đọc VI/EN</td>
                </tr>
                <tr>
                  <td>Gợi ý vùng đánh dấu tự động</td>
                  <td>Không có</td>
                  <td>Đánh dấu thủ công từng vị trí</td>
                  <td>Có (tự quét từ, số, ngày và gợi ý nhãn)</td>
                </tr>
                <tr>
                  <td>Xuất hàng loạt từ bảng / CSV / Google Sheets</td>
                  <td>Sao chép từng tệp thủ công</td>
                  <td>Cập nhật từng tài liệu</td>
                  <td>Có (lên tới 100 dòng mỗi lô và xuất gói ZIP PDF)</td>
                </tr>
              </tbody>
            </table>
          </section>`,
      }
    case '/bang-gia': {
      const tiers = planTiers(plan)
      const tierItems = tiers
        .map(item => `<li><strong>${item.name}:</strong> ${formatVnd(item.amount)} VND / ${item.days} ngày — ${formatVnd(item.quota)} lượt xuất trong suốt ${item.days} ngày</li>`)
        .join('')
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
          <p><strong>Trạng thái hiện tại:</strong> ${escapeHtml(planStatusSentence(plan))}</p>
          ${tierItems ? `<ul>${tierItems}</ul>` : ''}
          <p>1 lượt = 1 tài liệu tạo thành công từ lô xuất, tính trên toàn bộ kỳ hạn của gói (không giới hạn theo ngày, không tự động gia hạn). <a href="/huong-dan">Thử demo Docs / Sheets giả</a> · <a href="/dang-nhap?mode=register">Tạo tài khoản miễn phí</a></p>`,
      }
    }
    case '/huong-dan':
      return {
        h1: 'Hướng dẫn sử dụng và Demo LENEP',
        bodyHtml: `
          <p>Từ lúc kết nối Google Drive đến khi tạo xong bản sao đầu tiên chỉ mất vài phút.</p>
          <ol>
            ${GUIDE_STEPS.map(step => `<li><strong>${escapeHtml(step.name)}:</strong> ${escapeHtml(step.text)}</li>`).join('\n            ')}
          </ol>
          <p>Trang này cung cấp demo tương tác với hợp đồng Google Docs giả và bảng Google Sheets / CSV giả ngay trên trình duyệt. <a href="/mau-hop-dong-dich-vu">Thử riêng mẫu hợp đồng dịch vụ</a> · <a href="/bang-gia">Xem bảng giá</a></p>`,
      }
    case '/mau-hop-dong-dich-vu':
      return {
        h1: 'Mẫu hợp đồng dịch vụ Google Docs',
        bodyHtml: `
          <p>Thử đổi tên khách hàng, số hợp đồng, ngày ký, đơn giá và số lượng. Demo minh họa cách điền một lần vào nhiều vị trí và xem trước thành tiền ngay trên trình duyệt.</p>
          <h2>Dùng lại mẫu với tài liệu của bạn</h2>
          <ol>
            <li>Kết nối Google Drive và mở tài liệu hoặc tạo hợp đồng mẫu để thử.</li>
            <li>Đánh dấu các trường cần điền rồi lưu mẫu.</li>
            <li>Nhập giá trị, đối chiếu trước và sau, rồi lưu thành bản sao để giữ nguyên nội dung mẫu nguồn.</li>
          </ol>
          <p><a href="/dang-nhap?mode=register">Dùng thử miễn phí</a> · <a href="/bang-gia">Xem bảng giá xuất hàng loạt</a></p>`,
      }
    case '/ho-tro':
      return {
        h1: 'Hỗ trợ và Câu hỏi thường gặp',
        bodyHtml: `
          <section aria-labelledby="support-channel">
            <h2 id="support-channel">Kênh hỗ trợ kỹ thuật &amp; đơn hàng</h2>
            ${support}
            <p>Thời gian phản hồi dự kiến: trong vòng 24 giờ làm việc. Khi gửi yêu cầu hỗ trợ, vui lòng cung cấp mã đơn hàng hoặc mã lô.</p>
          </section>
          <section aria-labelledby="support-faq">
            <h2 id="support-faq">Câu hỏi thường gặp</h2>
            ${FAQ_ITEMS.map(item => `
              <details>
                <summary>${escapeHtml(item.question)}</summary>
                <p>${escapeHtml(item.answer)}</p>
              </details>`).join('')}
          </section>`,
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
          <h2>1. Cơ chế trả trước</h2>
          <p>Gói Premium sử dụng theo kỳ trả trước, không tự động trừ tiền định kỳ. Gia hạn trước hạn sẽ cộng nối tiếp vào cuối kỳ hiện tại.</p>
          <h2>2. Đối soát và hoàn tiền</h2>
          <p>Giao dịch bất thường được đưa vào trạng thái Cần đối soát. LENEP hoàn 100% trong vòng 7 ngày kể từ lúc thanh toán nếu phát sinh lỗi kỹ thuật phía hệ thống không khắc phục được hoặc thanh toán nhầm và tài khoản chưa sử dụng lượt xuất nào của kỳ đó; khi đã hoàn tiền, kỳ Premium tương ứng sẽ bị thu hồi.</p>`,
      }
    case '/dang-nhap':
      return {
        h1: 'Đăng nhập hoặc tạo tài khoản LENEP',
        bodyHtml: '<p>Đăng nhập bằng email/mật khẩu hoặc tài khoản Google để bắt đầu đánh dấu và xuất mẫu Google Docs. <a href="/">Quay về trang giới thiệu</a></p>',
      }
  }
}

export function buildRobotsTxt(origin: string): string {
  const sitemapUrl = new URL('/sitemap.xml', origin).href
  const llmsUrl = new URL('/llms.txt', origin).href
  const rules = [
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth/',
    'Disallow: /admin',
    'Disallow: /dang-nhap',
  ]
  const blocks = ['*', ...AI_CRAWLER_AGENTS].flatMap(agent => [`User-agent: ${agent}`, ...rules, ''])
  return [
    ...blocks,
    `Sitemap: ${sitemapUrl}`,
    `# llms.txt: ${llmsUrl}`,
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

export function buildLlmsTxt(origin: string, plan?: PublicPlanSummary): string {
  const urlFor = (route: string) => new URL(route, origin).href
  const tiers = planTiers(plan)
  const tierLine = tiers.length
    ? tiers.map(item => `${item.name}: ${formatVnd(item.amount)} VND / ${item.days} ngày (${formatVnd(item.quota)} lượt)`).join('; ')
    : 'Xem chi tiết gói hiện hành tại trang Bảng giá'

  return [
    '# LENEP',
    '',
    '> Ứng dụng web đánh dấu vùng biến trực tiếp trên Google Docs theo tọa độ UTF-16 và NamedRange, tính toán công thức Decimal 50 chữ số, đọc số tiền thành chữ tiếng Việt/tiếng Anh và xuất bản sao hoặc hàng loạt từ bảng LENEP, CSV và Google Sheets mà vẫn giữ nguyên định dạng gốc.',
    '',
    '## Thông tin cốt lõi',
    `- Đơn vị vận hành: ${plan?.policies.seller || 'LENEP'} (Yên Phong, Bắc Ninh, Việt Nam)`,
    `- Ngôn ngữ hỗ trợ: Tiếng Việt, Tiếng Anh (tách riêng giao diện, định dạng và đọc số thành chữ)`,
    `- Quyền Google Drive: Phạm vi drive.file kết hợp Google Picker theo từng tệp; tuân thủ Google API Services User Data Policy (Limited Use, không huấn luyện AI/ML trên dữ liệu Workspace)`,
    `- Gói dịch vụ: Miễn phí cho cập nhật từng tài liệu; ${tierLine}. Trạng thái: ${planStatusSentence(plan)}`,
    ...(plan?.policies.support ? [`- Liên hệ hỗ trợ: ${plan.policies.support}`] : []),
    '',
    '## Trang chính',
    `- [Trang chủ & Tổng quan](${urlFor('/')}): Giới thiệu chức năng đánh dấu Google Docs, so sánh quy trình và bắt đầu dùng thử`,
    `- [Hướng dẫn & Demo tương tác](${urlFor('/huong-dan')}): Quy trình 4 bước và demo Docs/Sheets giả trực tiếp trên trình duyệt`,
    `- [Bảng giá LENEP](${urlFor('/bang-gia')}): Chi tiết gói Miễn phí và các gói Premium trả trước theo kỳ`,
    `- [Hỗ trợ & Câu hỏi thường gặp](${urlFor('/ho-tro')}): Giải đáp quyền Google Drive, bảo toàn định dạng, đối soát lỗi và hỗ trợ đơn hàng`,
    '',
    '## Chính sách & Pháp lý',
    `- [Điều khoản sử dụng](${urlFor('/dieu-khoan')}): Quy định sử dụng dịch vụ, mẫu và bản xuất`,
    `- [Chính sách quyền riêng tư](${urlFor('/rieng-tu')}): Dữ liệu tài khoản, mã hóa AES-256-GCM và quyền ngắt kết nối`,
    `- [Chính sách hoàn tiền và gia hạn](${urlFor('/hoan-tien')}): Quy định trả trước, gia hạn cộng dồn và hoàn tiền 100% trong 7 ngày`,
    '',
    '## Tài liệu đầy đủ cho LLM',
    `- [Tài liệu tham khảo đầy đủ (Markdown)](${urlFor('/llms-full.txt')}): Đặc tả kỹ thuật, quy tắc tính toán, bảo mật, quy trình và toàn bộ FAQ`,
    `- [Sitemap XML](${urlFor('/sitemap.xml')}): Danh sách các URL công khai lập chỉ mục`,
    '',
  ].join('\n')
}

export function buildLlmsFullTxt(origin: string, plan?: PublicPlanSummary): string {
  const urlFor = (route: string) => new URL(route, origin).href
  const tiers = planTiers(plan)
  const tierBullets = tiers.length
    ? tiers.map(item => `- **${item.name}:** ${formatVnd(item.amount)} VND / ${item.days} ngày — ${formatVnd(item.quota)} lượt xuất thành công (1 lượt = 1 bản sao tạo thành công trong lô, không giới hạn ngày, không tự động gia hạn).`)
    : ['- Liên hệ hoặc xem trạng thái gói trực tiếp trên trang Bảng giá.']

  return [
    '# LENEP — Tài liệu tham khảo đầy đủ cho công cụ tìm kiếm & mô hình ngôn ngữ',
    '',
    `Trang chính thức: ${urlFor('/')}`,
    `Đơn vị vận hành: ${plan?.policies.seller || 'LENEP'} · Yên Phong, Bắc Ninh, Việt Nam`,
    ...(plan?.policies.support ? [`Email hỗ trợ: ${plan.policies.support}`] : []),
    '',
    '## 1. LENEP là gì?',
    'LENEP là công cụ web giúp người dùng cá nhân và đội ngũ vận hành tái sử dụng mẫu hợp đồng, biên bản, báo giá trên Google Docs một cách chính xác. Thay vì tìm & thay thủ công dễ làm sai lệch định dạng, LENEP gắn neo `NamedRange` tại từng tọa độ UTF-16 đã chọn, tính toán giá trị từ công thức/tham chiếu/ngày/bộ đếm, cho xem trước từng vị trí Trước / Sau rồi ghi trực tiếp hoặc tạo bản sao mới.',
    '',
    '## 2. Kiến trúc kỹ thuật & Quy tắc chính xác',
    '- **Định vị vùng đánh dấu:** Đọc `includeTabsContent=true` trên Google Docs API, ánh xạ tọa độ UTF-16 `[startIndex, endIndex)` trong đoạn văn bản, danh sách hoặc ô bảng đơn giản; chặn cắt ký tự ghép/emoji.',
    '- **Bảo toàn định dạng & Phụ lục:** Áp kiểu chữ ghi được của ký tự đầu vùng; trường chọn *Giữ hiện tại* sinh 0 lệnh ghi; kiểm tra `revisionId` và dấu vân tay toàn bộ các tab/phân đoạn trước khi ghi và xác minh lại sau khi ghi.',
    '- **Công thức Decimal:** Sử dụng Decimal với 50 chữ số có nghĩa, làm tròn `ROUND_HALF_UP`, hỗ trợ toán tử `^` (kết hợp phải), `QUOTIENT`, `MOD`, `ROUND`, phát hiện vòng lặp phụ thuộc.',
    '- **Đọc số & tiền tệ thành chữ:** Hỗ trợ tiếng Việt (`linh/lẻ`, `nghìn/ngàn`, `tư/bốn`) và tiếng Anh; tách cấu hình ngôn ngữ giao diện, định dạng số và ngôn ngữ đọc chữ; VND làm tròn 0 chữ số lẻ, USD làm tròn 2 chữ số lẻ.',
    '- **Ngày tháng & Bộ đếm tự tăng:** Chốt `TODAY()` theo múi giờ người dùng trong suốt lần cập nhật; cộng tháng/năm tự kẹp xuống ngày cuối tháng đích; dành số tự tăng trong giao dịch PostgreSQL để tránh trùng số khi nhiều phiên chạy song song.',
    '- **Chống trùng & đối soát khi mất kết nối:** Mỗi lần lưu có `operationKey` idempotent và marker `appProperties` trên Google Drive; worker có lease tự đối soát lại nếu mất phản hồi sau lệnh copy hoặc lệnh ghi Google Docs.',
    '',
    '## 3. Quyền riêng tư & An toàn dữ liệu Google',
    '- Đăng nhập Google chỉ xin quyền `openid` và `email`.',
    '- Kết nối Google Drive dùng phạm vi `drive.file` kết hợp Google Picker theo từng tệp hoặc thư mục người dùng chọn.',
    '- Token Drive được mã hóa bằng AES-256-GCM với khóa ngoài cơ sở dữ liệu; mật khẩu tài khoản cục bộ băm bằng `scrypt`.',
    '- Tuân thủ Google API Services User Data Policy (bao gồm Limited Use): không bán dữ liệu, không quảng cáo, không dùng nội dung tài liệu Workspace để huấn luyện AI/ML.',
    '',
    '## 4. Gói dịch vụ & Bảng giá',
    `- Trạng thái hiện tại: ${planStatusSentence(plan)}`,
    '- **Gói Khởi đầu (Miễn phí · 0 VND):** Tạo và quản lý mẫu Google Docs, xem trước Trước / Sau và cập nhật từng tài liệu.',
    ...tierBullets,
    `- Xem chi tiết và cập nhật trực tiếp tại: ${urlFor('/bang-gia')}`,
    '',
    '## 5. Quy trình sử dụng 4 bước',
    ...GUIDE_STEPS.map((step, index) => `${index + 1}. **${step.name}:** ${step.text}`),
    '',
    '## 6. Câu hỏi thường gặp (FAQ)',
    ...FAQ_ITEMS.flatMap(item => [`### ${item.question}`, item.answer, '']),
    '## 7. Liên kết chính thức',
    `- Trang chủ: ${urlFor('/')}`,
    `- Hướng dẫn & Demo: ${urlFor('/huong-dan')}`,
    `- Bảng giá: ${urlFor('/bang-gia')}`,
    `- Hỗ trợ: ${urlFor('/ho-tro')}`,
    `- Điều khoản sử dụng: ${urlFor('/dieu-khoan')}`,
    `- Chính sách riêng tư: ${urlFor('/rieng-tu')}`,
    `- Chính sách hoàn tiền: ${urlFor('/hoan-tien')}`,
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
  const llmsUrl = new URL('/llms.txt', origin).href

  const headTags = [
    noindex
      ? '<meta name="robots" content="noindex, nofollow" />'
      : '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />',
    ...(!noindex
      ? [
          `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
          `<link rel="alternate" type="text/markdown" href="${escapeHtml(llmsUrl)}" title="LENEP LLM Overview" />`,
          '<meta property="og:type" content="website" />',
          '<meta property="og:site_name" content="LENEP" />',
          '<meta property="og:locale" content="vi_VN" />',
          `<meta property="og:title" content="${escapeHtml(title)}" />`,
          `<meta property="og:description" content="${escapeHtml(description)}" />`,
          `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
          `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
          '<meta name="twitter:card" content="summary" />',
          `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
          `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
          `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
          `<script type="application/ld+json">${buildJsonLd(route as PublicPath, origin, plan)}</script>`,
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
      '    <a href="/hoan-tien">Hoàn tiền</a> · ',
      '    <a href="/llms.txt">llms.txt</a>',
      '  </footer>',
      '</div>',
    ].join('\n')
    html = html.replace('<div id="root"></div>', fallback)
  }

  return html
}
