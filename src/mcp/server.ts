import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve as resolvePath } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { BatchDraft } from '../core/batch.ts'
import { InputError } from '../core/docs.ts'
import type { FieldDraft, FieldInput } from '../core/fields.ts'
import { idFormat } from '../core/fields.ts'
import { AdminError } from '../server/admin-access.ts'
import { AuthError, driveAccess } from '../server/auth.ts'
import {
  checkBatchMark,
  createBatch,
  exportBatchPdfZip,
  getBatch,
  listBatches,
  readSpreadsheet,
  resumeBatch,
  retryBatch,
  startBatch,
  updateBatchDraft,
} from '../server/batch-service.ts'
import type { Database } from '../server/db.ts'
import {
  adoptCopy,
  enqueueSave,
  exportDocumentPdf,
  exportSavePdf,
  fileId,
  getSaveStatus,
  listDocuments,
  listHistory,
  markDocument,
  openDocument,
  ownedDocument,
  previewDocument,
  removeDocument,
  renameDocument,
  resolveSave,
  reuseHistory,
  saveDraft,
  versionOf,
  waitForSaveJob,
} from '../server/document-service.ts'
import type { DraftMark, DriveAccessFn } from '../server/document-service.ts'
import { GoogleError } from '../server/google.ts'
import { getMcpAccountStatus, resolveMcpUserId } from './user.ts'

export type LenepMcpDeps = {
  db: Database
  resolveUserId?: () => Promise<string>
  access?: DriveAccessFn
  defaultExportDir?: string
  processJobsLocally?: boolean
}

const fieldInputSchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('keep') }),
  z.object({ intent: z.literal('blank') }),
  z.object({ intent: z.literal('set'), value: z.string() }),
])

const inputsSchema = z.union([
  z.array(z.tuple([z.string(), fieldInputSchema])),
  z.record(z.string(), fieldInputSchema),
])

const rangeSchema = z.object({
  tabId: z.string(),
  startIndex: z.number().int(),
  endIndex: z.number().int(),
  segmentId: z.string().optional(),
})

const markSelectionSchema = z.object({
  field: z.string(),
  fieldId: z.string(),
  range: rangeSchema,
})

const fieldDraftSchema = z.record(z.string(), z.unknown())

const draftMarkSchema = z.object({
  revisionId: z.string(),
  selections: z.array(markSelectionSchema),
  fields: z.array(fieldDraftSchema),
})

function formatToolError(error: unknown) {
  if (error instanceof GoogleError) {
    if (error.reason === 'picker_required') {
      return 'Google chưa cấp quyền theo tệp cho ứng dụng LENEP (cần chọn tệp qua Google Picker trên giao diện web LENEP). / Select the file in Google Picker on the LENEP web app to grant file access.'
    }
    if (error.reason === 'google_read_unavailable') {
      return 'Google chưa cho tài khoản hiện tại đọc tệp hoặc tệp không tồn tại. / This Google account cannot read the file, or it no longer exists.'
    }
    return `Lỗi Google API (${error.status}: ${error.reason})${error.detail ? `: ${error.detail}` : ''}`
  }
  if (error instanceof InputError || error instanceof AuthError || error instanceof AdminError) {
    return error.messageEn ? `${error.message} / ${error.messageEn}` : error.message
  }
  return error instanceof Error ? error.message : 'Có lỗi không xác định khi xử lý yêu cầu MCP.'
}

function toJsonRecord(data: unknown): Record<string, unknown> {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return JSON.parse(JSON.stringify(data)) as Record<string, unknown>
  }
  return { result: JSON.parse(JSON.stringify(data)) }
}

function okResult(summary: string, data: unknown) {
  const structured = toJsonRecord(data)
  return {
    content: [{ type: 'text' as const, text: `${summary}\n\n${JSON.stringify(structured, null, 2)}` }],
    structuredContent: structured,
  }
}

async function normalizeInputs(
  db: Database,
  userId: string,
  docId: string,
  rawInputs: Array<[string, FieldInput]> | Record<string, FieldInput> | undefined,
): Promise<Array<[string, FieldInput]> | undefined> {
  if (rawInputs === undefined) return undefined
  if (Array.isArray(rawInputs)) return rawInputs
  const entries = Object.entries(rawInputs)
  const needsLookup = entries.some(([key]) => !idFormat.test(key))
  let byCode = new Map<string, string>()
  if (needsLookup) {
    const doc = await ownedDocument(db, userId, fileId(docId))
    const version = await versionOf(db, userId, doc)
    byCode = new Map((version?.fields ?? []).map(field => [field.code, field.id]))
  }
  return entries.map(([key, value]) => {
    if (idFormat.test(key)) return [key, value]
    const resolved = byCode.get(key)
    if (!resolved) {
      throw new InputError(`Không tìm thấy mã trường "${key}" trong cấu hình hiện hành.`, `Field code "${key}" was not found in the active template.`)
    }
    return [resolved, value]
  })
}

async function writeExportFile(defaultDir: string, filename: string, data: Buffer, outputPath?: string) {
  const safeName = basename(filename) || 'lenep-export'
  const target = outputPath?.trim()
    ? resolvePath(outputPath.trim())
    : resolvePath(join(defaultDir, safeName))
  await mkdir(resolvePath(target, '..'), { recursive: true })
  await writeFile(target, data)
  return { path: target, filename: safeName, bytes: data.length }
}

/**
 * Creates a configured LENEP MCP server backed by LENEP's PostgreSQL and Google Docs/Drive services.
 */
export function createLenepMcpServer(deps: LenepMcpDeps) {
  const { db } = deps
  const access = deps.access ?? driveAccess
  const defaultExportDir = deps.defaultExportDir ?? resolvePath(process.cwd(), '.lenep', 'exports')
  const processJobsLocally = deps.processJobsLocally ?? true
  const resolveUser = deps.resolveUserId ?? (() => resolveMcpUserId(db))

  const server = new McpServer({
    name: 'lenep',
    version: '1.0.0',
  })

  function runTool<T>(handler: (args: T, userId: string) => Promise<ReturnType<typeof okResult>>) {
    return async (args: T) => {
      try {
        const userId = await resolveUser()
        return await handler(args, userId)
      } catch (error) {
        return {
          isError: true as const,
          content: [{ type: 'text' as const, text: formatToolError(error) }],
        }
      }
    }
  }

  server.registerTool('lenep_status', {
    title: 'LENEP Account & Drive Status',
    description: 'Kiểm tra tài khoản LENEP đang dùng cho MCP, trạng thái kết nối Google Drive và hạn mức gói LENEP Premium.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (_args, userId) => {
    const status = await getMcpAccountStatus(db, userId)
    return okResult(`Tài khoản LENEP: ${status.user.email ?? status.user.id} (Drive: ${status.drive.state})`, status)
  }))

  server.registerTool('lenep_list_documents', {
    title: 'List LENEP Documents',
    description: 'Liệt kê các tài liệu Google Docs trong danh sách LENEP của người dùng cùng trạng thái cấu hình trường và kết nối Google.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (_args, userId) => {
    const documents = await listDocuments(db, userId)
    return okResult(`Tìm thấy ${documents.length} tài liệu LENEP.`, { documents })
  }))

  server.registerTool('lenep_open_document', {
    title: 'Open Google Docs in LENEP',
    description: 'Mở hoặc thêm tài liệu Google Docs (theo URL hoặc file ID) vào LENEP, đọc cấu hình trường, vùng thiếu và tạo/mở nháp cập nhật. Đặt includeBlocks=true nếu cần đọc tọa độ UTF-16 để đánh dấu.',
    inputSchema: {
      urlOrId: z.string().describe('Liên kết Google Docs hoặc Google Drive file ID.'),
      timeZone: z.string().optional().describe('Múi giờ IANA, mặc định Asia/Bangkok.'),
      draftId: z.string().optional().describe('UUID bản nháp hiện có muốn mở lại.'),
      newDraft: z.boolean().optional().describe('true để tạo một bản nháp cập nhật mới.'),
      picker: z.boolean().optional().describe('true nếu tệp vừa được cấp quyền qua Google Picker.'),
      includeBlocks: z.boolean().optional().describe('true để trả về chi tiết các block và textRun UTF-16 trong từng tab.'),
    },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
  }, runTool(async (args: {
    urlOrId: string; timeZone?: string; draftId?: string; newDraft?: boolean; picker?: boolean; includeBlocks?: boolean
  }, userId) => {
    const opened = await openDocument(db, userId, {
      url: args.urlOrId,
      timeZone: args.timeZone,
      draftId: args.draftId,
      newDraft: args.newDraft,
      picker: args.picker,
    }, access)
    const result = args.includeBlocks
      ? opened
      : {
          ...opened,
          tabs: opened.tabs.map(tab => ({ id: tab.id, title: tab.title, path: tab.path, blockCount: tab.blocks.length })),
        }
    return okResult(`Đã mở tài liệu "${opened.title}" (${opened.definitions.length} trường, ${opened.missing.length} vùng thiếu).`, result)
  }))

  server.registerTool('lenep_rename_document', {
    title: 'Rename Document Display Name',
    description: 'Đổi tên hiển thị nội bộ trong LENEP cho một tài liệu (không đổi tên tệp trên Google Drive).',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
      name: z.string().describe('Tên hiển thị mới (1–120 ký tự).'),
    },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
  }, runTool(async (args: { documentId: string; name: string }, userId) => {
    const result = await renameDocument(db, userId, args.documentId, args.name)
    return okResult('Đã cập nhật tên hiển thị tài liệu trong LENEP.', result)
  }))

  server.registerTool('lenep_remove_document', {
    title: 'Remove Document from LENEP',
    description: 'Ẩn/gỡ tài liệu khỏi danh sách LENEP của người dùng (không xóa tệp trên Google Drive).',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, runTool(async (args: { documentId: string }, userId) => {
    const result = await removeDocument(db, userId, args.documentId)
    return okResult('Đã gỡ tài liệu khỏi danh sách LENEP.', result)
  }))

  server.registerTool('lenep_save_draft', {
    title: 'Save Update Draft',
    description: 'Lưu nháp dữ liệu nhập (theo fieldId hoặc field code) hoặc dữ liệu vùng đánh dấu tạm cho bản nháp đang mở.',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
      draftId: z.string().describe('UUID bản nháp từ lenep_open_document.'),
      version: z.string().nullable().describe('template_version hiện tại của nháp (hoặc null nếu chưa cấu hình).'),
      inputs: inputsSchema.optional().describe('Danh sách [fieldId, input] hoặc object { fieldIdOrCode: input }.'),
      mark: draftMarkSchema.nullable().optional().describe('Dữ liệu đánh dấu tạm cần lưu vào nháp.'),
    },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
  }, runTool(async (args: {
    documentId: string
    draftId: string
    version: string | null
    inputs?: Array<[string, FieldInput]> | Record<string, FieldInput>
    mark?: { revisionId: string; selections: Array<{ field: string; fieldId: string; range: { tabId: string; startIndex: number; endIndex: number; segmentId?: string } }>; fields: Record<string, unknown>[] } | null
  }, userId) => {
    const inputs = await normalizeInputs(db, userId, args.documentId, args.inputs)
    const result = await saveDraft(db, userId, {
      id: args.documentId,
      draftId: args.draftId,
      version: args.version,
      inputs,
      mark: args.mark as DraftMark | null | undefined,
    })
    return okResult('Đã lưu nháp cập nhật.', result)
  }))

  server.registerTool('lenep_mark_fields', {
    title: 'Mark Fields on Google Docs',
    description: 'Lưu cấu hình trường và ghi các NamedRange đánh dấu lên Google Docs, tạo phiên bản mẫu mới trong LENEP.',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
      draftId: z.string().describe('UUID bản nháp đang mở.'),
      revisionId: z.string().describe('revisionId của tài liệu từ lần mở gần nhất.'),
      fields: z.array(fieldDraftSchema).describe('Danh sách cấu hình trường FieldDraft.'),
      selections: z.array(markSelectionSchema).describe('Danh sách vùng chọn UTF-16 gắn với từng fieldId.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: {
    documentId: string
    draftId: string
    revisionId: string
    fields: Record<string, unknown>[]
    selections: Array<{ field: string; fieldId: string; range: { tabId: string; startIndex: number; endIndex: number; segmentId?: string } }>
  }, userId) => {
    const marked = await markDocument(db, userId, {
      id: args.documentId,
      draftId: args.draftId,
      revisionId: args.revisionId,
      fields: args.fields as unknown as FieldDraft[],
      selections: args.selections,
    }, access)
    const summary = {
      ...marked,
      tabs: marked.tabs.map(tab => ({ id: tab.id, title: tab.title, path: tab.path, blockCount: tab.blocks.length })),
    }
    return okResult(`Đã lưu cấu hình ${marked.definitions.length} trường và gắn neo lên Google Docs.`, summary)
  }))

  server.registerTool('lenep_preview', {
    title: 'Preview Document Field Values',
    description: 'Tính toán công thức Decimal, tham chiếu, đọc số thành chữ, ngày và bộ đếm theo quy tắc LENEP; tạo bản xem trước (runId, operationKey) sẵn sàng cho lenep_save.',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
      draftId: z.string().describe('UUID bản nháp đang mở.'),
      inputs: inputsSchema.optional().describe('Dữ liệu đầu vào theo [fieldId, input] hoặc { fieldIdOrCode: input }. Bỏ qua để dùng inputs đã lưu trong nháp.'),
      copyOnly: z.boolean().optional().describe('true nếu tạo bản sao từ tệp chưa cấu hình trường.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: {
    documentId: string
    draftId: string
    inputs?: Array<[string, FieldInput]> | Record<string, FieldInput>
    copyOnly?: boolean
  }, userId) => {
    const inputs = await normalizeInputs(db, userId, args.documentId, args.inputs)
    const preview = await previewDocument(db, userId, {
      id: args.documentId,
      draftId: args.draftId,
      inputs,
      copyOnly: args.copyOnly,
    }, access)
    return okResult(`Đã tạo bản xem trước runId=${preview.id} (${preview.rows.length} vị trí).`, preview)
  }))

  server.registerTool('lenep_save', {
    title: 'Save or Copy Google Doc',
    description: 'Thực hiện lưu tài liệu từ bản xem trước (mode="copy" để tạo bản sao mới hoặc mode="existing" để ghi trực tiếp). Dùng operationKey từ lenep_preview để đảm bảo idempotency.',
    inputSchema: {
      runId: z.string().describe('UUID runId từ lenep_preview.'),
      operationKey: z.string().describe('UUID operationKey từ lenep_preview (giữ nguyên nếu gửi lại cùng ý định).'),
      mode: z.enum(['copy', 'existing']).describe('"copy" tạo bản sao Google Drive; "existing" ghi trực tiếp vào tệp nguồn.'),
      title: z.string().describe('Tên tài liệu bản sao (hoặc tiêu đề bản lưu).'),
      folderId: z.string().optional().describe('Google Drive folder ID đích khi mode="copy".'),
      wait: z.boolean().optional().describe('Mặc định true: xử lý/chờ đến khi hoàn tất hoặc có kết quả cần đối soát.'),
      timeoutSeconds: z.number().min(1).max(120).optional().describe('Thời gian chờ tối đa (giây), mặc định 25.'),
    },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
  }, runTool(async (args: {
    runId: string; operationKey: string; mode: 'copy' | 'existing'; title: string; folderId?: string; wait?: boolean; timeoutSeconds?: number
  }, userId) => {
    const { status } = await enqueueSave(db, userId, {
      runId: args.runId,
      key: args.operationKey,
      mode: args.mode,
      title: args.title,
      folder: args.folderId,
    })
    if (args.wait === false) {
      return okResult(`Đã đưa thao tác lưu vào hàng đợi (${status.id}).`, status)
    }
    const finalStatus = await waitForSaveJob(db, userId, status.id, {
      processLocally: processJobsLocally,
      timeoutMs: (args.timeoutSeconds ?? 25) * 1000,
      access,
    })
    return okResult(`Thao tác lưu ${finalStatus.id} hiện ở trạng thái "${finalStatus.state}".`, finalStatus)
  }))

  server.registerTool('lenep_get_save_status', {
    title: 'Get Save Operation Status',
    description: 'Kiểm tra trạng thái hiện tại, target Google Docs ID, số đã giữ/chốt và các tệp ứng viên (nếu có) của một thao tác lưu.',
    inputSchema: {
      operationId: z.string().describe('UUID thao tác lưu.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (args: { operationId: string }, userId) => {
    const status = await getSaveStatus(db, userId, args.operationId)
    return okResult(`Thao tác ${status.id}: ${status.state}${status.outcome ? ` (${status.outcome})` : ''}.`, status)
  }))

  server.registerTool('lenep_resolve_save', {
    title: 'Resolve Manual Save Operation',
    description: 'Xử lý thủ công thao tác lưu đang ở trạng thái verify_manual: tiếp tục ("resume", có thể kèm target ID bản sao đã xác minh) hoặc hủy và bỏ số đã giữ ("void").',
    inputSchema: {
      operationId: z.string().describe('UUID thao tác lưu đang ở verify_manual.'),
      action: z.enum(['resume', 'void']).describe('"resume" để tiếp tục ghi; "void" để hủy và đánh dấu bỏ số.'),
      target: z.string().optional().describe('Google Docs file ID đích khi chọn "resume" từ danh sách ứng viên.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { operationId: string; action: 'resume' | 'void'; target?: string }, userId) => {
    const status = await resolveSave(db, userId, args.operationId, args.action, args.target)
    return okResult(`Đã xử lý thủ công (${args.action}): trạng thái mới "${status.state}".`, status)
  }))

  server.registerTool('lenep_list_history', {
    title: 'List Save History',
    description: 'Xem lịch sử các thao tác lưu gần đây trong LENEP.',
    inputSchema: {
      limit: z.number().int().min(1).max(100).optional().describe('Số lượng bản ghi tối đa (1–100, mặc định 25).'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (args: { limit?: number }, userId) => {
    const history = await listHistory(db, userId, args.limit ?? 25)
    return okResult(`Lấy được ${history.length} bản ghi lịch sử lưu.`, { history })
  }))

  server.registerTool('lenep_reuse_history', {
    title: 'Reuse History Inputs',
    description: 'Tạo bản nháp mới trên tài liệu đích bằng dữ liệu nhập tương thích từ một lần lưu thành công trước đó.',
    inputSchema: {
      operationId: z.string().describe('UUID thao tác lưu đã thành công (done).'),
      targetDocumentId: z.string().describe('Google Docs file ID hoặc URL của mẫu đích cùng series.'),
      timeZone: z.string().optional().describe('Múi giờ IANA, mặc định Asia/Bangkok.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: false },
  }, runTool(async (args: { operationId: string; targetDocumentId: string; timeZone?: string }, userId) => {
    const reused = await reuseHistory(db, userId, {
      id: args.operationId,
      target: args.targetDocumentId,
      timeZone: args.timeZone,
    })
    return okResult(`Đã tạo nháp mới ${reused.draft.id} từ lịch sử (bỏ qua ${reused.skipped.length} trường không tương thích).`, reused)
  }))

  server.registerTool('lenep_adopt_copy', {
    title: 'Adopt Saved Copy as Template',
    description: 'Nhận một bản sao đã lưu thành công từ lịch sử vào danh sách mẫu của LENEP.',
    inputSchema: {
      operationId: z.string().describe('UUID thao tác lưu đã hoàn tất.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { operationId: string }, userId) => {
    const adopted = await adoptCopy(db, userId, args.operationId, access)
    return okResult(`Đã đưa bản sao ${adopted.id} vào danh sách mẫu LENEP.`, adopted)
  }))

  server.registerTool('lenep_export_pdf', {
    title: 'Export Document or Save Result to PDF',
    description: 'Xuất PDF từ Google Drive cho một tài liệu LENEP (documentId) hoặc kết quả của một thao tác lưu đã xong (operationId) và lưu xuống tệp cục bộ.',
    inputSchema: {
      operationId: z.string().optional().describe('UUID thao tác lưu đã hoàn tất.'),
      documentId: z.string().optional().describe('Google Docs file ID hoặc URL trong LENEP.'),
      outputPath: z.string().optional().describe('Đường dẫn tệp PDF đầu ra. Bỏ qua để lưu vào .lenep/exports/.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { operationId?: string; documentId?: string; outputPath?: string }, userId) => {
    if (Boolean(args.operationId) === Boolean(args.documentId)) {
      throw new InputError('Hãy truyền đúng một trong hai tham số operationId hoặc documentId.', 'Provide either operationId or documentId, not both.')
    }
    const exported = args.operationId
      ? await exportSavePdf(db, userId, args.operationId, access)
      : await exportDocumentPdf(db, userId, args.documentId, access)
    const saved = await writeExportFile(defaultExportDir, exported.filename, exported.data, args.outputPath)
    return okResult(`Đã xuất PDF (${saved.bytes} bytes) tại ${saved.path}.`, saved)
  }))

  server.registerTool('lenep_check_batch_mark', {
    title: 'Verify Document Revision for Batch Marking',
    description: 'Kiểm tra revision Google Docs trước khi quét/đánh dấu tự động ở chế độ Premium.',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL.'),
      revision: z.string().describe('revisionId cần đối chiếu.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, runTool(async (args: { documentId: string; revision: string }, userId) => {
    const result = await checkBatchMark(db, userId, { id: args.documentId, revision: args.revision }, access)
    return okResult('Revision tài liệu khớp, sẵn sàng thao tác.', result)
  }))

  server.registerTool('lenep_read_sheet', {
    title: 'Read Google Sheets for Batch',
    description: 'Đọc danh sách sheet tab hoặc vùng ô (ví dụ A1:E30) từ Google Sheets để nhập liệu cho lô LENEP Premium.',
    inputSchema: {
      spreadsheetUrlOrId: z.string().describe('URL hoặc file ID của Google Sheets.'),
      tabId: z.number().int().optional().describe('sheetId của tab cần đọc (khi có range).'),
      range: z.string().optional().describe('Vùng ô có điểm đầu và cuối, ví dụ A1:E30.'),
      picked: z.boolean().optional().describe('true nếu tệp đã được cấp quyền qua Picker.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, runTool(async (args: { spreadsheetUrlOrId: string; tabId?: number; range?: string; picked?: boolean }, userId) => {
    const sheet = await readSpreadsheet(db, userId, {
      id: args.spreadsheetUrlOrId,
      tab: args.tabId,
      range: args.range,
      picked: args.picked,
    }, access)
    return okResult(`Đã đọc bảng tính "${sheet.title}" (${sheet.tabs.length} tab).`, sheet)
  }))

  server.registerTool('lenep_list_batches', {
    title: 'List Premium Batches',
    description: 'Liệt kê các lô tạo tài liệu hàng loạt (LENEP Premium).',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (_args, userId) => {
    const batches = await listBatches(db, userId)
    return okResult(`Tìm thấy ${batches.length} lô tài liệu.`, { batches })
  }))

  server.registerTool('lenep_create_batch', {
    title: 'Create Premium Batch',
    description: 'Tạo một lô tài liệu hàng loạt mới từ tài liệu mẫu đã cấu hình trường.',
    inputSchema: {
      documentId: z.string().describe('Google Docs file ID hoặc URL của mẫu.'),
      timeZone: z.string().optional().describe('Múi giờ IANA, mặc định Asia/Bangkok.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: false },
  }, runTool(async (args: { documentId: string; timeZone?: string }, userId) => {
    const batch = await createBatch(db, userId, { file: args.documentId, zone: args.timeZone ?? 'Asia/Bangkok' })
    return okResult(`Đã tạo lô ${batch.id} cho mẫu "${batch.title}".`, batch)
  }))

  server.registerTool('lenep_get_batch', {
    title: 'Get Batch Details',
    description: 'Xem chi tiết nháp, bản xem trước (review) và trạng thái các job con của một lô tài liệu.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, runTool(async (args: { batchId: string }, userId) => {
    const batch = await getBatch(db, userId, args.batchId)
    return okResult(`Lô ${batch.id} (revision ${batch.revision}, jobs=${batch.jobs?.length ?? 0}).`, batch)
  }))

  server.registerTool('lenep_update_batch_draft', {
    title: 'Update Batch Draft & Review',
    description: 'Cập nhật dữ liệu bảng/cặp ghép (BatchDraft) theo đúng revision của lô và tùy chọn review=true để tạo bản duyệt trước khi chạy.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu.'),
      revision: z.number().int().describe('revision hiện tại của lô để tránh ghi đè xung đột.'),
      draft: z.record(z.string(), z.unknown()).describe('Đối tượng BatchDraft đầy đủ.'),
      review: z.boolean().optional().describe('true để kiểm tra và tạo review cho các dòng hợp lệ.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { batchId: string; revision: number; draft: Record<string, unknown>; review?: boolean }, userId) => {
    const batch = await updateBatchDraft(db, userId, args.batchId, {
      draft: args.draft as unknown as BatchDraft,
      revision: args.revision,
      review: args.review,
    }, access)
    return okResult(`Đã cập nhật lô ${batch.id} (revision mới: ${batch.revision}).`, batch)
  }))

  server.registerTool('lenep_start_batch', {
    title: 'Start Premium Batch',
    description: 'Khởi chạy các thao tác tạo bản sao hàng loạt từ một review đã duyệt của lô.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu.'),
      reviewId: z.string().describe('UUID review.id từ lenep_update_batch_draft(review=true).'),
      wait: z.boolean().optional().describe('true để xử lý/chờ các job trong lô hoàn tất trong giới hạn timeoutSeconds.'),
      timeoutSeconds: z.number().min(1).max(300).optional().describe('Thời gian chờ tối đa khi wait=true, mặc định 60 giây.'),
    },
    annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
  }, runTool(async (args: { batchId: string; reviewId: string; wait?: boolean; timeoutSeconds?: number }, userId) => {
    let batch = await startBatch(db, userId, args.batchId, args.reviewId, access)
    if (args.wait && batch.jobs?.length) {
      const deadline = Date.now() + (args.timeoutSeconds ?? 60) * 1000
      for (const item of batch.jobs) {
        const remaining = deadline - Date.now()
        if (remaining <= 0) break
        await waitForSaveJob(db, userId, item.status.id, {
          processLocally: processJobsLocally,
          timeoutMs: remaining,
          access,
        })
      }
      batch = await getBatch(db, userId, args.batchId)
    }
    return okResult(`Đã khởi chạy lô ${batch.id} (${batch.jobs?.length ?? 0} thao tác).`, batch)
  }))

  server.registerTool('lenep_resume_batch', {
    title: 'Resume Paused Batch',
    description: 'Tiếp tục chạy một lô tài liệu đang tạm dừng sau khi đã khắc phục nguyên nhân xung đột hoặc kết nối.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { batchId: string }, userId) => {
    const batch = await resumeBatch(db, userId, args.batchId, access)
    return okResult(`Đã tiếp tục lô ${batch.id}.`, batch)
  }))

  server.registerTool('lenep_retry_batch', {
    title: 'Retry Failed or Unprocessed Batch Rows',
    description: 'Tạo một lô nháp mới từ các dòng gặp lỗi hoặc chưa xử lý của một lô đã chạy.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu gốc.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: false },
  }, runTool(async (args: { batchId: string }, userId) => {
    const batch = await retryBatch(db, userId, args.batchId)
    return okResult(`Đã tạo lô nháp mới ${batch.id} với ${batch.draft.rows.length} dòng cần thử lại.`, batch)
  }))

  server.registerTool('lenep_export_batch_pdf_zip', {
    title: 'Export Batch PDFs as ZIP',
    description: 'Xuất gói tệp .zip gồm toàn bộ PDF của các bản sao đã hoàn tất trong lô và lưu xuống tệp cục bộ.',
    inputSchema: {
      batchId: z.string().describe('UUID của lô tài liệu.'),
      outputPath: z.string().optional().describe('Đường dẫn tệp .zip đầu ra. Bỏ qua để lưu vào .lenep/exports/.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, runTool(async (args: { batchId: string; outputPath?: string }, userId) => {
    const exported = await exportBatchPdfZip(db, userId, args.batchId, access)
    const saved = await writeExportFile(defaultExportDir, exported.filename, exported.data, args.outputPath)
    return okResult(`Đã xuất gói PDF ZIP (${saved.bytes} bytes) tại ${saved.path}.`, saved)
  }))

  return { server }
}
