import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32 } from 'node:zlib'
import { InputError } from '../src/core/docs.ts'
import { google, GoogleError } from '../src/server/google.ts'
import { contentDisposition, pdfForFile } from '../src/server/pdf.ts'
import { buildZip, uniqueEntryName } from '../src/server/zip.ts'

test('uniqueEntryName sanitizes filenames and deduplicates collisions', () => {
  const used = new Set<string>()
  assert.equal(uniqueEntryName('Hợp đồng / 2026: A*', used), 'Hợp đồng _ 2026_ A_.pdf')
  assert.equal(uniqueEntryName('Hợp đồng.pdf', used), 'Hợp đồng.pdf')
  assert.equal(uniqueEntryName('HỢP ĐỒNG', used), 'HỢP ĐỒNG (2).pdf')
  assert.equal(contentDisposition('Hợp đồng.pdf').includes("filename*=UTF-8''H%E1%BB%A3p%20%C4%91%E1%BB%93ng.pdf"), true)
})

test('buildZip creates a valid UTF-8 ZIP archive with matching CRC32 and entries', () => {
  const first = Buffer.from('%PDF-1.4\nfirst', 'utf8')
  const second = Buffer.from('%PDF-1.4\nsecond', 'utf8')
  const archive = buildZip([
    { name: 'Hợp đồng 1.pdf', data: first },
    { name: 'Hợp đồng 2.pdf', data: second },
  ])

  assert.equal(archive.readUInt32LE(0), 0x04034b50)
  const eocdOffset = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  assert.ok(eocdOffset > 0)
  assert.equal(archive.readUInt16LE(eocdOffset + 8), 2)
  assert.equal(archive.readUInt16LE(eocdOffset + 10), 2)

  const cdOffset = archive.readUInt32LE(eocdOffset + 16)
  assert.equal(archive.readUInt32LE(cdOffset), 0x02014b50)
  assert.equal(archive.readUInt16LE(cdOffset + 8), 0x0800)
  assert.equal(archive.readUInt32LE(cdOffset + 16), crc32(first) >>> 0)
  assert.equal(archive.readUInt32LE(cdOffset + 20), first.length)

  const firstNameLen = archive.readUInt16LE(26)
  assert.equal(archive.subarray(30, 30 + firstNameLen).toString('utf8'), 'Hợp đồng 1.pdf')
  assert.deepEqual(archive.subarray(30 + firstNameLen, 30 + firstNameLen + first.length), first)
})

test('google.exportPdf and pdfForFile fetch PDF bytes and translate Drive errors', async () => {
  const prevFetch = globalThis.fetch
  const expectedPdf = Buffer.from('%PDF-1.4 mock', 'utf8')
  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(String(input), 'https://www.googleapis.com/drive/v3/files/doc_123/export?mimeType=application%2Fpdf')
      assert.equal((init?.headers as Record<string, string>)?.Authorization, 'Bearer tok-1')
      return new Response(expectedPdf, { status: 200, headers: { 'Content-Type': 'application/pdf' } })
    }) as typeof fetch

    const bytes = await pdfForFile(google('tok-1'), 'doc_123')
    assert.deepEqual(bytes, expectedPdf)

    globalThis.fetch = (async () => new Response(JSON.stringify({
      error: { errors: [{ reason: 'exportSizeLimitExceeded' }], message: 'Too large' },
    }), { status: 403, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
    await assert.rejects(pdfForFile(google('tok-1'), 'doc_123'), err => err instanceof InputError && /10 MB/.test(err.message))

    globalThis.fetch = (async () => new Response(JSON.stringify({
      error: { errors: [{ reason: 'notFound' }] },
    }), { status: 404, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
    await assert.rejects(pdfForFile(google('tok-1'), 'doc_123'), err => err instanceof GoogleError && err.reason === 'google_read_unavailable')
  } finally {
    globalThis.fetch = prevFetch
  }
})
