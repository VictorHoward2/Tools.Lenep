import type { FastifyInstance } from 'fastify'
import type { BatchDraft } from '../core/batch.ts'
import { driveAccess } from './auth.ts'
import type { auth } from './auth.ts'
import {
  checkBatchMark,
  createBatch,
  exportBatchPdfZip,
  getBatch,
  listBatches,
  readSpreadsheet,
  resumeBatch,
  retryBatch,
  sheetRange,
  startBatch,
  updateBatchDraft,
} from './batch-service.ts'
import type { Database } from './db.ts'
import { sendDownload } from './pdf.ts'

export { sheetRange }

export function batchRoutes(
  db: Database,
  app: FastifyInstance,
  requireUser: ReturnType<typeof auth>['requireUser'],
  access = driveAccess,
) {
  app.post<{ Body: { id: string; revision: string } }>('/api/premium/mark-check', async request => {
    const user = await requireUser(request)
    return checkBatchMark(db, user.id, request.body, access)
  })

  app.post<{ Body: { id: string; tab?: number; range?: string; picked?: boolean } }>('/api/premium/sheets', async request => {
    const user = await requireUser(request)
    return readSpreadsheet(db, user.id, request.body, access)
  })

  app.get('/api/premium/batches', async request => {
    const user = await requireUser(request)
    return listBatches(db, user.id)
  })

  app.post<{ Body: { file: string; zone: string } }>('/api/premium/batches', async request => {
    const user = await requireUser(request)
    return createBatch(db, user.id, request.body)
  })

  app.get<{ Params: { id: string } }>('/api/premium/batches/:id', async request => {
    const user = await requireUser(request)
    return getBatch(db, user.id, request.params.id)
  })

  app.post<{ Params: { id: string }; Body: { draft: BatchDraft; revision: number; review?: boolean } }>(
    '/api/premium/batches/:id/draft',
    async request => {
      const user = await requireUser(request)
      return updateBatchDraft(db, user.id, request.params.id, request.body, access)
    },
  )

  app.post<{ Params: { id: string }; Body: { review: string } }>('/api/premium/batches/:id/start', async request => {
    const user = await requireUser(request)
    return startBatch(db, user.id, request.params.id, request.body?.review, access)
  })

  app.post<{ Params: { id: string } }>('/api/premium/batches/:id/resume', async request => {
    const user = await requireUser(request)
    return resumeBatch(db, user.id, request.params.id, access)
  })

  app.post<{ Params: { id: string } }>('/api/premium/batches/:id/retry', async request => {
    const user = await requireUser(request)
    return retryBatch(db, user.id, request.params.id)
  })

  app.get<{ Params: { id: string } }>('/api/premium/batches/:id/pdf-zip', async (request, reply) => {
    const user = await requireUser(request)
    const { data, filename } = await exportBatchPdfZip(db, user.id, request.params.id, access)
    return sendDownload(reply, data, 'application/zip', filename)
  })
}
