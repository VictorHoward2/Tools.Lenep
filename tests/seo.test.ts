import assert from 'node:assert/strict'
import test from 'node:test'
import { buildRobotsTxt, buildSitemapXml, renderSeoHtml } from '../src/server/seo.ts'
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

test('robots.txt and sitemap.xml expose only canonical public pages and exclude private paths', () => {
  const robots = buildRobotsTxt(origin)
  assert.match(robots, /Allow: \//)
  assert.match(robots, /Disallow: \/api\//)
  assert.match(robots, /Disallow: \/admin/)
  assert.match(robots, /Disallow: \/dang-nhap/)
  assert.match(robots, /Sitemap: https:\/\/lenep\.svg-2m\.com\/sitemap\.xml/)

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
  assert.match(home, /<h1>Điền mẫu Google Docs nhanh, giữ nguyên định dạng\.<\/h1>/)
  assert.match(home, /href="\/bang-gia"/)
  assert.match(home, /href="\/rieng-tu"/)

  const overviewAlias = renderSeoHtml(sampleIndex, '/gioi-thieu', origin)
  assert.match(overviewAlias, /<link rel="canonical" href="https:\/\/lenep\.svg-2m\.com\/" \/>/)

  const pricing = renderSeoHtml(sampleIndex, '/bang-gia', origin, {
    pilot: true,
    checkout: false,
    premium: null,
    policies: { seller: 'LENEP', support: '' },
  })
  assert.match(pricing, /<title>Bảng giá · LENEP<\/title>/)
  assert.match(pricing, /Miễn phí trong giai đoạn thử nghiệm/)

  const admin = renderSeoHtml(sampleIndex, '/admin', origin)
  assert.match(admin, /<meta name="robots" content="noindex, nofollow" \/>/)
  assert.ok(!admin.includes('rel="canonical"'))

  const login = renderSeoHtml(sampleIndex, '/dang-nhap', origin)
  assert.match(login, /<meta name="robots" content="noindex, nofollow" \/>/)
})
