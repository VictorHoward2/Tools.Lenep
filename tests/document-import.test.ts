import assert from 'node:assert/strict'
import test from 'node:test'
import { docsMime, docxMime } from '../src/core/document-formats.ts'
import { google } from '../src/server/google.ts'

test('Drive gửi đúng MIME chuyển đổi và tiếp tục tải từ byte Google đã nhận', async t => {
  const session = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=fake'
  const bytes = Buffer.from([0, 1, 2, 3, 4])
  const calls = t.mock.method(globalThis, 'fetch', async (address: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(address))
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('authorization'), 'Bearer fake')
    if (url.searchParams.get('alt') === 'media') return new Response(new Uint8Array(bytes))
    if (init?.method === 'POST') {
      assert.equal(url.searchParams.get('uploadType'), 'resumable')
      assert.equal(headers.get('x-upload-content-type'), docxMime)
      assert.equal(headers.get('x-upload-content-length'), '5')
      assert.deepEqual(JSON.parse(String(init.body)), { name: 'Mẫu thử', mimeType: docsMime, appProperties: { lenepOperation: 'marker' } })
      return new Response(null, { headers: { location: session } })
    }
    assert.equal(url.href, session)
    if (headers.get('content-range') === 'bytes */*') return new Response(null, { status: 308, headers: { range: 'bytes=0-1' } })
    assert.equal(headers.get('content-range'), 'bytes 2-4/5')
    assert.equal(headers.get('content-type'), docxMime)
    assert.deepEqual(Array.from(init?.body as Uint8Array), [2, 3, 4])
    return Response.json({ id: 'fixture-result', mimeType: docsMime })
  })
  const gateway = google('fake')
  assert.deepEqual(await gateway.downloadForImport('fixture-source'), bytes)
  assert.equal(await gateway.startDocumentImport('Mẫu thử', docxMime, bytes.length, 'marker'), session)
  assert.deepEqual(await gateway.documentImportStatus(session), { offset: 2 })
  assert.deepEqual(await gateway.finishDocumentImport(session, bytes, 2, docxMime), { id: 'fixture-result' })
  assert.equal(calls.mock.callCount(), 4)
})
