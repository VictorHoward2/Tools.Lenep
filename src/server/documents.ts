import { existsSync, readFileSync } from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { InputError } from '../core/docs.ts'
import { driveAccess } from './auth.ts'
import type { auth } from './auth.ts'
import type { Database } from './db.ts'
import { importDocument, openSampleDocument } from './document-import.ts'
import {
  adoptCopy,
  compatibleInputs,
  enqueueSave,
  exportDocumentPdf,
  exportSavePdf,
  fileId,
  getSaveStatus,
  listDocuments,
  listHistory,
  markDocument,
  newDraft,
  openDocument,
  ownedDocument,
  previewDocument,
  removeDocument,
  renameDocument,
  resolveSave,
  reuseHistory,
  saveDraft,
  uuid,
  versionOf,
} from './document-service.ts'
import type { DraftMark } from './document-service.ts'
import { sendDownload } from './pdf.ts'
import type { Intent } from './save-queue.ts'
import { testMode } from './settings.ts'

export { compatibleInputs, fileId, newDraft, ownedDocument, uuid, versionOf }

export function documentRoutes(
  db: Database,
  app: FastifyInstance,
  requireUser: ReturnType<typeof auth>['requireUser'],
  access = driveAccess,
) {
  app.get('/api/documents', async request => {
    const user = await requireUser(request)
    return listDocuments(db, user.id)
  })

  app.post<{ Body: { id: string; name: string } }>('/api/documents/rename', async request => {
    const user = await requireUser(request)
    return renameDocument(db, user.id, request.body?.id, request.body?.name)
  })

  app.post<{ Body: { id: string } }>('/api/documents/remove', async request => {
    const user = await requireUser(request)
    return removeDocument(db, user.id, request.body?.id)
  })

  app.get('/api/fixture', async request => {
    await requireUser(request)
    if (!testMode || !existsSync('.lenep/google-evidence.json')) throw new InputError('Chưa có fixture thử.', 'No test fixture has been created.')
    const evidence = JSON.parse(readFileSync('.lenep/google-evidence.json', 'utf8'))
    return { url: evidence.status === 'passed' ? evidence.output : evidence.source }
  })

  app.post<{ Body: { url: string; timeZone?: string; draftId?: string; newDraft?: boolean; picker?: boolean } }>(
    '/api/open',
    async request => {
      const user = await requireUser(request)
      return openDocument(db, user.id, request.body ?? { url: '' }, access)
    },
  )

  app.post<{ Body: { id: string; draftId: string; version: string | null; mark?: DraftMark | null; inputs?: unknown } }>(
    '/api/draft',
    async request => {
      const user = await requireUser(request)
      return saveDraft(db, user.id, request.body)
    },
  )

  app.post<{ Body: { url: unknown } }>('/api/documents/import', async request => {
    const user = await requireUser(request)
    return importDocument(db, user.id, request.body?.url, access)
  })

  app.post('/api/documents/sample', async request => {
    const user = await requireUser(request)
    return openSampleDocument(db, user.id, access)
  })

  app.post<{ Body: DraftMark & { id: string; draftId: string } }>('/api/mark', async request => {
    const user = await requireUser(request)
    return markDocument(db, user.id, request.body, access)
  })

  app.post<{ Body: Parameters<typeof previewDocument>[2] }>('/api/preview', async request => {
    const user = await requireUser(request)
    return previewDocument(db, user.id, request.body, access)
  })

  app.post<{ Body: Intent & { key: string } }>('/api/save', async (request, reply) => {
    const user = await requireUser(request)
    const { statusCode, status } = await enqueueSave(db, user.id, request.body)
    return reply.code(statusCode).send(status)
  })

  app.get<{ Params: { id: string } }>('/api/save/:id', async request => {
    const user = await requireUser(request)
    return getSaveStatus(db, user.id, request.params.id)
  })

  app.post<{ Params: { id: string }; Body: { action: 'resume' | 'void'; target?: string } }>('/api/save/:id/resolve', async request => {
    const user = await requireUser(request)
    return resolveSave(db, user.id, request.params.id, request.body?.action, request.body?.target)
  })

  app.get('/api/history', async request => {
    const user = await requireUser(request)
    return listHistory(db, user.id)
  })

  app.post<{ Body: { id: string; target: string; timeZone?: string } }>('/api/history/reuse', async request => {
    const user = await requireUser(request)
    return reuseHistory(db, user.id, request.body)
  })

  app.post<{ Body: { id: string } }>('/api/history/adopt', async request => {
    const user = await requireUser(request)
    return adoptCopy(db, user.id, request.body?.id, access)
  })

  app.get<{ Params: { id: string } }>('/api/save/:id/pdf', async (request, reply) => {
    const user = await requireUser(request)
    const { data, filename } = await exportSavePdf(db, user.id, request.params.id, access)
    return sendDownload(reply, data, 'application/pdf', filename)
  })

  app.get<{ Params: { id: string } }>('/api/documents/:id/pdf', async (request, reply) => {
    const user = await requireUser(request)
    const { data, filename } = await exportDocumentPdf(db, user.id, request.params.id, access)
    return sendDownload(reply, data, 'application/pdf', filename)
  })
}
