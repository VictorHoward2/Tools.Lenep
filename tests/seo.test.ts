import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLlmsFullTxt, buildLlmsTxt, buildRobotsTxt, buildSitemapXml, renderSeoHtml } from '../src/server/seo.ts'
import { INDEXABLE_PUBLIC_PATHS } from '../src/web/public-routes.ts'

const sampleIndex = `<!doctype html>
<html lang="vi">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="Default" />
    <title>Default</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`

const origin = 'https://lenep.svg-2m.com'

function extractJsonLd(html: string): { '@context': string; '@graph': Array<Record<string, unknown>> } {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(match, 'Expected JSON-LD script block')
  return JSON.parse(match[1]) as { '@context': string; '@graph': Array<Record<string, unknown>> }
}

test('robots.txt and sitemap.xml expose only canonical public pages and exclude private paths', () => {
  const robots = buildRobotsTxt(origin)
  assert.match(robots, /Allow: \//)
  assert.match(robots, /Disallow: \/api\//)
  assert.match(robots, /Disallow: \/admin/)
  assert.match(robots, /Disallow: \/dang-nhap/)
  assert.match(robots, /User-agent: OAI-SearchBot/)
  assert.match(robots, /User-agent: PerplexityBot/)
  assert.match(robots, /User-agent: ClaudeBot/)
  assert.match(robots, /User-agent: Google-Extended/)
  assert.match(robots, /Sitemap: https:\/\/lenep\.svg-2m\.com\/sitemap\.xml/)
  assert.match(robots, /# llms\.txt: https:\/\/lenep\.svg-2m\.com\/llms\.txt/)

  const sitemap = buildSitemapXml(origin)
  for (const path of INDEXABLE_PUBLIC_PATHS) {
    assert.ok(sitemap.includes(`<loc>${new URL(path, origin).href}</loc>`), `Missing ${path} in sitemap`)
  }
  assert.ok(!sitemap.includes('/admin'))
  assert.ok(!sitemap.includes('/dang-nhap'))
  assert.ok(!sitemap.includes('/gioi-thieu'))
})

test('SEO HTML injects unique metadata, canonical URL, readable body content, and noindex for private routes', () => {
  const home = renderSeoHtml(sampleIndex, '/', origin, {
    pilot: true,
    checkout: false,
    premium: null,
    policies: { seller: 'LENEP', support: 'lenep.support@gmail.com' },
  })
  assert.match(home, /<link rel="canonical" href="https:\/\/lenep\.svg-2m\.com\/" \/>/)
  assert.match(home, /<link rel="alternate" type="text\/markdown" href="https:\/\/lenep\.svg-2m\.com\/llms\.txt"/)
  assert.match(home, /max-snippet:-1/)
  assert.match(home, /<h1>Điền mẫu Google Docs nhanh, giữ nguyên định dạng\.<\/h1>/)
  assert.match(home, /<h2>LENEP là gì\?<\/h2>|id="lenep-what">LENEP là gì\?</)
  assert.match(home, /<table>/)
  assert.match(home, /href="\/bang-gia"/)
  assert.match(home, /href="\/rieng-tu"/)

  const overviewAlias = renderSeoHtml(sampleIndex, '/gioi-thieu', origin)
  assert.match(overviewAlias, /<link rel="canonical" href="https:\/\/lenep\.svg-2m\.com\/" \/>/)

  const contract = renderSeoHtml(sampleIndex, '/mau-hop-dong-dich-vu', origin)
  assert.match(contract, /<link rel="canonical" href="https:\/\/lenep\.svg-2m\.com\/mau-hop-dong-dich-vu" \/>/)
  assert.match(contract, /<h1>Mẫu hợp đồng dịch vụ Google Docs<\/h1>/)

  const pricing = renderSeoHtml(sampleIndex, '/bang-gia', origin, {
    pilot: true,
    checkout: false,
    premium: null,
    policies: { seller: 'LENEP', support: '' },
  })
  assert.match(pricing, /<title>Bảng giá · LENEP<\/title>/)
  assert.match(pricing, /Đang mở dùng thử miễn phí/)

  const admin = renderSeoHtml(sampleIndex, '/admin', origin)
  assert.match(admin, /<meta name="robots" content="noindex, nofollow" \/>/)
  assert.ok(!admin.includes('rel="canonical"'))
  assert.ok(!admin.includes('application/ld+json'))

  const login = renderSeoHtml(sampleIndex, '/dang-nhap', origin)
  assert.match(login, /<meta name="robots" content="noindex, nofollow" \/>/)
  assert.ok(!login.includes('application/ld+json'))
})

test('GEO JSON-LD provides valid Organization, SoftwareApplication, Offer, HowTo, and FAQPage schemas', () => {
  const plan = {
    pilot: false,
    checkout: true,
    premium: { amount: 29000, days: 30, quota: 100, currency: 'VND' as const },
    packages: [
      { amount: 29000, days: 30, quota: 100, currency: 'VND' as const },
      { amount: 229000, days: 365, quota: 1500, currency: 'VND' as const },
    ],
    policies: { seller: 'LENEP', support: 'support@example.invalid' },
  }

  const homeLd = extractJsonLd(renderSeoHtml(sampleIndex, '/', origin, plan))
  assert.equal(homeLd['@context'], 'https://schema.org')
  const homeTypes = new Set(homeLd['@graph'].map(item => item['@type']))
  assert.ok(homeTypes.has('Organization'))
  assert.ok(homeTypes.has('WebSite'))
  assert.ok(homeTypes.has('WebPage'))
  assert.ok(homeTypes.has('SoftwareApplication'))

  const pricingLd = extractJsonLd(renderSeoHtml(sampleIndex, '/bang-gia', origin, plan))
  const software = pricingLd['@graph'].find(item => item['@type'] === 'SoftwareApplication') as {
    offers: Array<{ price: string; priceCurrency: string; name: string }>
  }
  assert.ok(software)
  assert.equal(software.offers.length, 3)
  assert.deepEqual(software.offers.map(o => o.price), ['0', '29000', '229000'])

  const guideLd = extractJsonLd(renderSeoHtml(sampleIndex, '/huong-dan', origin, plan))
  const howTo = guideLd['@graph'].find(item => item['@type'] === 'HowTo') as { step: unknown[] }
  assert.ok(howTo)
  assert.equal(howTo.step.length, 4)

  const supportLd = extractJsonLd(renderSeoHtml(sampleIndex, '/ho-tro', origin, plan))
  const faq = supportLd['@graph'].find(item => item['@type'] === 'FAQPage') as { mainEntity: unknown[] }
  assert.ok(faq)
  assert.ok(faq.mainEntity.length >= 5)
})

test('llms.txt and llms-full.txt expose structured Markdown facts and live plan details', () => {
  const plan = {
    pilot: false,
    checkout: true,
    premium: { amount: 29000, days: 30, quota: 100, currency: 'VND' as const },
    packages: [
      { amount: 29000, days: 30, quota: 100, currency: 'VND' as const },
      { amount: 139000, days: 180, quota: 600, currency: 'VND' as const },
    ],
    policies: { seller: 'LENEP', support: 'support@example.invalid' },
  }

  const llms = buildLlmsTxt(origin, plan)
  assert.match(llms, /^# LENEP/m)
  assert.match(llms, /https:\/\/lenep\.svg-2m\.com\/llms-full\.txt/)
  assert.match(llms, /29\.000 VND \/ 30 ngày/)
  assert.match(llms, /drive\.file/)

  const full = buildLlmsFullTxt(origin, plan)
  assert.match(full, /Decimal với 50 chữ số có nghĩa/)
  assert.match(full, /AES-256-GCM/)
  assert.match(full, /Limited Use/)
  assert.match(full, /139\.000 VND \/ 180 ngày/)
  assert.match(full, /## 6\. Câu hỏi thường gặp \(FAQ\)/)
})
