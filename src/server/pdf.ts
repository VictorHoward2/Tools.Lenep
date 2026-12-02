import type { FastifyReply } from 'fastify'
import { InputError } from '../core/docs.ts'
import { GoogleError } from './google.ts'
import type { Google } from './google.ts'

export function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'document.pdf'
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

export function sendDownload(reply: FastifyReply, data: Buffer, type: string, filename: string) {
  reply.header('Content-Type', type)
  reply.header('Content-Disposition', contentDisposition(filename))
  reply.header('Cache-Control', 'no-store')
  reply.header('X-Content-Type-Options', 'nosniff')
  return reply.send(data)
}

export async function pdfForFile(gateway: Pick<Google, 'exportPdf'>, id: string): Promise<Buffer> {
  try {
    return await gateway.exportPdf(id)
  } catch (error) {
    if (error instanceof GoogleError) {
      if (error.reason === 'exportSizeLimitExceeded') {
        throw new InputError(
          'Tài liệu vượt quá giới hạn 10 MB khi xuất PDF của Google Drive.',
          'This document exceeds Google Drive’s 10 MB PDF export limit.',
        )
      }
      if ([403, 404].includes(error.status)) {
        throw new GoogleError(error.status, 'google_read_unavailable')
      }
    }
    throw error
  }
}
