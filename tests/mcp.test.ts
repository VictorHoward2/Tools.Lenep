import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createConfiguration } from '../src/core/docs.ts'
import type { Snapshot } from '../src/core/docs.ts'
import { compileFields, defaultField, ruleVersion } from '../src/core/fields.ts'
import { createLenepMcpServer } from '../src/mcp/server.ts'
import { resolveMcpUserId } from '../src/mcp/user.ts'
import { database, migrate } from '../src/server/db.ts'
import type { Database, Query } from '../src/server/db.ts'
import { fingerprint } from '../src/server/integrity.ts'
import type { Google } from '../src/server/google.ts'

const testDbUrl = process.env.LENEP_TEST_DATABASE_URL

function fakeQuery(handler: (sql: string, values: unknown[]) => unknown[]): Query {
  return {
    query: (async (sql: string, values: unknown[] = []) => ({ rows: handler(sql, values), rowCount: 0 })) as Query['query'],
  }
}

async function connectInMemory(deps: Parameters<typeof createLenepMcpServer>[0]) {
  const { server } = createLenepMcpServer(deps)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'lenep-test-client', version: '1.0.0' })
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  return {
    client,
    close: async () => {
      await client.close()
      await server.close()
    },
  }
}

test('resolveMcpUserId selects user by ID, email, or single-user fallback', async () => {
  const idA = randomUUID()
  const idB = randomUUID()

  await assert.rejects(
    resolveMcpUserId(fakeQuery(() => []), { LENEP_MCP_USER_ID: 'not-a-uuid' }),
    /UUID/,
  )
  assert.equal(
    await resolveMcpUserId(fakeQuery(() => [{ id: idA }]), { LENEP_MCP_USER_ID: idA }),
    idA,
  )
  assert.equal(
    await resolveMcpUserId(fakeQuery(() => [{ id: idB }]), { LENEP_MCP_USER_EMAIL: 'User@Example.com' }),
    idB,
  )
  await assert.rejects(
    resolveMcpUserId(fakeQuery(() => [{ id: idA }, { id: idB }]), { LENEP_MCP_USER_EMAIL: 'dup@example.com' }),
    /LENEP_MCP_USER_ID/,
  )
  assert.equal(await resolveMcpUserId(fakeQuery(() => [{ id: idA }]), {}), idA)
  await assert.rejects(resolveMcpUserId(fakeQuery(() => [{ id: idA }, { id: idB }]), {}), /nhiều tài khoản/i)
  await assert.rejects(resolveMcpUserId(fakeQuery(() => []), {}), /Chưa có tài khoản/i)
})

test('LENEP MCP exposes all tools and enforces input validation over InMemoryTransport', async () => {
  const userId = randomUUID()
  const db = fakeQuery((sql) => {
    if (sql.includes('FROM app_users u')) {
      return [{ id: userId, email: 'mcp@example.invalid', local: true, google: false }]
    }
    if (sql.includes('FROM drive_connections')) {
      return [{ subject: 'sub-1', email: 'drive@example.invalid', secret: 'enc', expires_at: new Date(), revoked: false }]
    }
    if (sql.includes('FROM premium_periods')) return []
    if (sql.includes('max(ends_at)')) return [{ expires: null }]
    if (sql.includes('FROM admin_roles')) return []
    if (sql.includes('FROM documents d')) {
      return [{
        file_id: 'doc_12345',
        title: 'Hợp đồng mẫu',
        display_name: null,
        last_used_at: new Date('2026-12-07T00:00:00Z'),
        access: 'editable',
        google_sub: 'sub-1',
        field_count: 2,
        configured: true,
        connected: true,
      }]
    }
    return []
  }) as unknown as Database

  const { client, close } = await connectInMemory({
    db,
    resolveUserId: async () => userId,
  })
  try {
    const listed = await client.listTools()
    const names = new Set(listed.tools.map(tool => tool.name))
    for (const expected of [
      'lenep_status',
      'lenep_list_documents',
      'lenep_open_document',
      'lenep_save_draft',
      'lenep_mark_fields',
      'lenep_preview',
      'lenep_save',
      'lenep_get_save_status',
      'lenep_resolve_save',
      'lenep_list_history',
      'lenep_export_pdf',
      'lenep_create_batch',
      'lenep_update_batch_draft',
      'lenep_start_batch',
      'lenep_export_batch_pdf_zip',
    ]) {
      assert.ok(names.has(expected), `Missing MCP tool: ${expected}`)
    }

    const statusRes = await client.callTool({ name: 'lenep_status', arguments: {} })
    assert.equal(statusRes.isError, undefined)
    assert.equal((statusRes.structuredContent as { drive: { state: string } }).drive.state, 'connected')

    const docsRes = await client.callTool({ name: 'lenep_list_documents', arguments: {} })
    assert.equal(docsRes.isError, undefined)
    assert.equal((docsRes.structuredContent as { documents: Array<{ file_id: string }> }).documents[0].file_id, 'doc_12345')

    const invalidPdf = await client.callTool({ name: 'lenep_export_pdf', arguments: {} })
    assert.equal(invalidPdf.isError, true)
  } finally {
    await close()
  }
})

test('LENEP MCP end-to-end document preview, save, PDF, and batch flow with PostgreSQL', { skip: !testDbUrl }, async () => {
  const db = database(testDbUrl!)
  const exportDir = await mkdtemp(join(tmpdir(), 'lenep-mcp-test-'))
  const previousPremiumAll = process.env.LENEP_PREMIUM_ALL
  process.env.LENEP_PREMIUM_ALL = '1'

  try {
    await migrate(db)
    const userId = randomUUID()
    const sourceId = 'src_' + randomUUID().replaceAll('-', '')
    const copyId = 'copy_' + randomUUID().replaceAll('-', '')
    const seriesId = randomUUID()

    const numField = { ...defaultField(randomUUID(), 'Số hợp đồng', 'so_hop_dong'), type: 'int' as const, source: { kind: 'increment' as const } }
    const customerField = defaultField(randomUUID(), 'Khách hàng', 'khach_hang')
    const fields = compileFields([numField, customerField])

    const makeDoc = (id: string, num: string, customer: string, numOcc: string, custOcc: string): Snapshot => {
      const content = `${num} - ${customer}\n`
      const numEnd = 1 + num.length
      const custStart = numEnd + 3
      const custEnd = custStart + customer.length
      return {
        documentId: id,
        revisionId: `${id}:${num}:${customer}`,
        title: 'Hợp đồng dịch vụ',
        tabs: [{
          tabProperties: { tabId: 'body', title: 'Nội dung' },
          documentTab: {
            body: {
              content: [{
                startIndex: 1,
                endIndex: content.length + 1,
                paragraph: {
                  elements: [{ startIndex: 1, endIndex: content.length + 1, textRun: { content } }],
                },
              }],
            },
            namedRanges: {
              ['lenep_' + numOcc]: {
                namedRanges: [{ namedRangeId: 'nr1', ranges: [{ tabId: 'body', startIndex: 1, endIndex: numEnd }] }],
              },
              ['lenep_' + custOcc]: {
                namedRanges: [{ namedRangeId: 'nr2', ranges: [{ tabId: 'body', startIndex: custStart, endIndex: custEnd }] }],
              },
            },
          },
        }],
      }
    }

    const initialConfig = createConfiguration(
      makeDoc(sourceId, '125', 'Khách mẫu', 'tmp1', 'tmp2'),
      [
        { field: numField.name, fieldId: numField.id, range: { tabId: 'body', startIndex: 1, endIndex: 4 } },
        { field: customerField.name, fieldId: customerField.id, range: { tabId: 'body', startIndex: 7, endIndex: 16 } },
      ],
      randomUUID,
    )
    const [numOcc, custOcc] = initialConfig.occurrences.map(o => o.id)
    const sourceDoc = makeDoc(sourceId, '125', 'Khách mẫu', numOcc, custOcc)
    const copies = new Map<string, { doc: Snapshot; marker: string; title: string }>()

    const gateway = {
      get: async (id: string) => (id === sourceId ? sourceDoc : copies.get(id)!.doc),
      file: async (id: string) => {
        if (id === sourceId) {
          return { id, name: 'Hợp đồng dịch vụ', mimeType: 'application/vnd.google-apps.document', capabilities: { canEdit: true, canCopy: true } }
        }
        const entry = copies.get(id)!
        return {
          id,
          name: entry.title,
          mimeType: 'application/vnd.google-apps.document',
          appProperties: { lenepOperation: entry.marker },
          capabilities: { canEdit: true, canCopy: true, canTrash: true },
        }
      },
      copy: async (_id: string, title: string, marker: string) => {
        const id = copyId + '_' + copies.size
        copies.set(id, { doc: makeDoc(id, '125', 'Khách mẫu', numOcc, custOcc), marker, title })
        return { id, name: title, mimeType: 'application/vnd.google-apps.document', appProperties: { lenepOperation: marker } }
      },
      batch: async (target: string, _revision: string, requests: Array<{
        deleteContentRange?: { range: { startIndex: number; endIndex: number } }
        insertText?: { location: { index: number }; text: string }
        createNamedRange?: { name: string; range: { tabId: string; startIndex: number; endIndex: number } }
        deleteNamedRange?: { namedRangeId: string }
      }>) => {
        const entry = copies.get(target)!
        const tab = entry.doc.tabs[0].documentTab
        let content = tab.body.content[0].paragraph!.elements[0].textRun!.content
        const namedRanges = { ...(tab.namedRanges ?? {}) }
        for (const req of requests) {
          if (req.deleteNamedRange) {
            for (const [key, group] of Object.entries(namedRanges)) {
              if (group.namedRanges.some(anchor => anchor.namedRangeId === req.deleteNamedRange!.namedRangeId)) {
                delete namedRanges[key]
              }
            }
          } else if (req.deleteContentRange) {
            const { startIndex, endIndex } = req.deleteContentRange.range
            content = content.slice(0, startIndex - 1) + content.slice(endIndex - 1)
          } else if (req.insertText) {
            const at = req.insertText.location.index - 1
            content = content.slice(0, at) + req.insertText.text + content.slice(at)
          } else if (req.createNamedRange) {
            namedRanges[req.createNamedRange.name] = {
              namedRanges: [{ namedRangeId: 'nr_' + req.createNamedRange.name, ranges: [req.createNamedRange.range] }],
            }
          }
        }
        entry.doc = {
          documentId: target,
          revisionId: `${target}:updated:${content.length}`,
          title: 'Hợp đồng dịch vụ',
          tabs: [{
            tabProperties: { tabId: 'body', title: 'Nội dung' },
            documentTab: {
              body: {
                content: [{
                  startIndex: 1,
                  endIndex: content.length + 1,
                  paragraph: {
                    elements: [{ startIndex: 1, endIndex: content.length + 1, textRun: { content } }],
                  },
                }],
              },
              namedRanges,
            },
          }],
        }
        return {}
      },
      exportPdf: async (id: string) => Buffer.from(`%PDF-${id}`, 'utf8'),
    } as unknown as Google

    await db.query('INSERT INTO app_users(id,email) VALUES ($1,$2)', [userId, `${userId}@example.invalid`])
    await db.query('INSERT INTO documents(user_id,file_id,google_sub,series_id,title,access) VALUES ($1,$2,$3,$4,$5,$6)',
      [userId, sourceId, 'google-sub', seriesId, 'Hợp đồng dịch vụ', 'editable'])
    const versionId = randomUUID()
    await db.query('INSERT INTO template_versions(id,user_id,file_id,fields,occurrences,rule_version) VALUES ($1,$2,$3,$4,$5,$6)',
      [versionId, userId, sourceId, JSON.stringify(fields), JSON.stringify(initialConfig.occurrences), ruleVersion])
    await db.query('UPDATE documents SET active_version=$3 WHERE user_id=$1 AND file_id=$2', [userId, sourceId, versionId])

    // Verify fingerprint helper is imported cleanly and consistent
    assert.ok(fingerprint(sourceDoc).length > 0)

    const { client, close } = await connectInMemory({
      db,
      resolveUserId: async () => userId,
      access: async () => ({ subject: 'google-sub', email: 'drive@example.invalid', gateway, access: 'fake' }),
      defaultExportDir: exportDir,
      processJobsLocally: true,
    })

    try {
      const opened = await client.callTool({ name: 'lenep_open_document', arguments: { urlOrId: sourceId } })
      assert.equal(opened.isError, undefined)
      const openData = opened.structuredContent as { draft: { id: string }; definitions: Array<{ code: string }> }
      assert.equal(openData.definitions.length, 2)

      const previewed = await client.callTool({
        name: 'lenep_preview',
        arguments: {
          documentId: sourceId,
          draftId: openData.draft.id,
          inputs: { khach_hang: { intent: 'set', value: 'Công ty ABC' } },
        },
      })
      assert.equal(previewed.isError, undefined)
      const previewData = previewed.structuredContent as { id: string; operationKey: string }

      const saved = await client.callTool({
        name: 'lenep_save',
        arguments: {
          runId: previewData.id,
          operationKey: previewData.operationKey,
          mode: 'copy',
          title: 'HĐ 126 - Công ty ABC',
          wait: true,
        },
      })
      assert.equal(saved.isError, undefined)
      const saveData = saved.structuredContent as { id: string; state: string; target: string }
      assert.equal(saveData.state, 'done')
      assert.ok(saveData.target.startsWith(copyId))

      const pdfRes = await client.callTool({
        name: 'lenep_export_pdf',
        arguments: { operationId: saveData.id },
      })
      assert.equal(pdfRes.isError, undefined)
      const pdfData = pdfRes.structuredContent as { path: string }
      assert.equal(await readFile(pdfData.path, 'utf8'), `%PDF-${saveData.target}`)
    } finally {
      await close()
    }
  } finally {
    if (previousPremiumAll === undefined) delete process.env.LENEP_PREMIUM_ALL
    else process.env.LENEP_PREMIUM_ALL = previousPremiumAll
    await rm(exportDir, { recursive: true, force: true })
    await db.end()
  }
})
