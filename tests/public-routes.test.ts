import assert from 'node:assert/strict'
import test from 'node:test'
import { matchPublicPath, PUBLIC_META, PUBLIC_SPA_PATHS } from '../src/web/public-routes.ts'

test('Public route matching handles trailing slashes, metadata, and unknown paths', () => {
  assert.equal(matchPublicPath('/'), '/')
  for (const route of PUBLIC_SPA_PATHS) {
    assert.equal(matchPublicPath(route), route)
    assert.equal(matchPublicPath(route + '/'), route)
    const meta = PUBLIC_META[route]
    assert.ok(meta.titleVi && meta.titleEn && meta.descriptionVi && meta.descriptionEn)
  }
  assert.equal(matchPublicPath('/admin'), null)
  assert.equal(matchPublicPath('/khong-ton-tai'), null)
})
