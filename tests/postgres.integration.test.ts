import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createConfiguration, documentLayoutFor } from '../src/core/docs.ts'
import type { Snapshot, Tab } from '../src/core/docs.ts'
import { googleFileId } from '../src/core/google-file-id.ts'
import { docxMime, textMime } from '../src/core/document-formats.ts'
import { compileFields, defaultField, ruleVersion } from '../src/core/fields.ts'
import { database, migrate, row } from '../src/server/db.ts'
import type { Database } from '../src/server/db.ts'
import { GoogleError } from '../src/server/google.ts'
import type { Google } from '../src/server/google.ts'
import { fingerprint } from '../src/server/integrity.ts'
import { claim, enqueue, getJob, processJob, publicStatus, resolveManually } from '../src/server/save-queue.ts'
import type { Pin } from '../src/server/save-queue.ts'
import { driveAccess, upsertDrive } from '../src/server/auth.ts'
import { enqueueSave, markDocument, newDraft, openDocument, ownedDocument, previewDocument } from '../src/server/document-service.ts'
import type { DriveAccessFn } from '../src/server/document-service.ts'
import { importDocument, openSampleDocument } from '../src/server/document-import.ts'
import { paperSizes, ptPerCm } from '../src/core/page-setup.ts'

const url = process.env.LENEP_TEST_DATABASE_URL
const mime = 'application/vnd.google-apps.document'

function mockSnapshot(id: string, value: string, occurrence?: string, appendix = 'Phụ lục nguyên vẹn\n'): Snapshot {
  const r = (content: string) => ({ content: [{ startIndex: 1, endIndex: content.length + 1,
    paragraph: { elements: [{ startIndex: 1, endIndex: content.length + 1, textRun: { content } }] } }] })
  return {
    documentId:id, revisionId: id + ':' + value + ':' + appendix, title:'Fixture',
    tabs: [{
      tabProperties: {tabId:'body', title:'Hợp đồng'},
      documentTab: {
        body: r(value + ' | 125\n'),
        ...(occurrence ? { namedRanges: {
          ['lenep_' + occurrence]: { namedRanges: [{namedRangeId:'google-anchor', ranges:[{tabId:'body', startIndex:1, endIndex:1+value.length}]}] },
        } } : {}),
      },
    }, { tabProperties:{tabId:'appendix',title:'Phụ lục'}, documentTab:{body:r(appendix)} }],
  }
}

async function seed(db: Database, { unusedLists = false } = {}) {
  const user = randomUUID(), series = randomUUID(), source = 'source_' + randomUUID()
  const field = defaultField(randomUUID(), 'Số hợp đồng', 'number_field')
  const fields = compileFields([{ ...field, type:'int', source: {kind:'increment'} }])
  const config = createConfiguration(mockSnapshot(source, '125'), [
    {field:field.name, fieldId:field.id, range:{tabId:'body',startIndex:1,endIndex:4}},
  ], randomUUID)
  const occurrence = config.occurrences[0].id
  const snapshot = mockSnapshot(source, '125', occurrence)
  if (unusedLists) snapshot.tabs[0].documentTab.lists = { unused: { listProperties: { nestingLevels: [{ glyphType: 'DECIMAL' }] } } }
  await db.query('INSERT INTO app_users(id,email) VALUES ($1,$2)', [user, user + '@example.invalid'])
  await db.query('INSERT INTO documents(user_id,file_id,google_sub,series_id,title) VALUES ($1,$2,$3,$4,$5)',
    [user, source, 'google-sub', series, 'Fixture'])
  const version = randomUUID()
  await db.query('INSERT INTO template_versions(id,user_id,file_id,fields,occurrences,rule_version) VALUES ($1,$2,$3,$4,$5,$6)',
    [version, user, source, JSON.stringify(fields), JSON.stringify(config.occurrences), ruleVersion])
  await db.query('UPDATE documents SET active_version=$3 WHERE user_id=$1 AND file_id=$2', [user,source, version])
  async function run(previous = '125', value = '126') {
    const draft = randomUUID(), id = randomUUID()
    await db.query('INSERT INTO update_drafts(id,user_id,file_id,time_zone,today,template_version) VALUES ($1,$2,$3,$4,$5,$6)',
      [draft, user, source, 'Asia/Bangkok', '2026-11-29', version])
    const payload: Pin = { source:{revisionId:snapshot.revisionId,title:'Fixture'}, fingerprint:fingerprint(snapshot), ruleVersion,
      today:'2026-11-29', fields, occurrences:config.occurrences, values:[[field.id,value]], inputs:[], outputs:[],
      candidates:[[field.id,{previous,value}]] }
    await db.query('INSERT INTO update_runs(id,draft_id,user_id,file_id,google_sub,series_id,template_version,payload) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id,draft,user,source,'google-sub',series,version,JSON.stringify(payload)])
    return id
  }
  return { user, source, snapshot, run, occurrence }
}

function fakeDrive(fixture: Awaited<ReturnType<typeof seed>>, effects: {
  loseCopy?: boolean; loseWrite?: boolean; changeAppendix?: boolean; lists?: Array<'incomplete' | 'empty' | 'known'>
}) {
  let source = fixture.snapshot, copy: Snapshot | undefined, marker = '', copies = 0, writes = 0
  const fileId = 'copy_' + randomUUID()
  const metadata = () => ({ id:fileId, name:'Copy', mimeType:mime, capabilities:{canTrash:true}, appProperties:{lenepOperation: marker} })
  return {
    counts: () => ({ copies, writes }),
    gateway: {
      get: async (id: string) => id === fixture.source ? source : copy!,
      file: async (id: string) => id === fixture.source ? { id, capabilities:{canCopy:true} } : metadata(),
      copy: async (_id: string, _name: string, copyMarker: string) => {
        copies++
        marker = copyMarker
        copy = mockSnapshot(fileId, '125', fixture.occurrence)
        if (effects.changeAppendix) source = mockSnapshot(fixture.source, '125', fixture.occurrence, 'Phụ lục đã bị sửa\n')
        if (effects.loseCopy) throw new GoogleError(503, 'connection_uncertain')
        return metadata()
      },
      findCopies: async () => {
        const mode = effects.lists?.shift() ?? 'known'
        return { incomplete:mode==='incomplete', files:mode === 'known' && copy ? [metadata()] : [] }
      },
      batch: async (target: string) => {
        writes++
        copy = mockSnapshot(target, '126', fixture.occurrence)
        if (effects.loseWrite) throw new GoogleError(503, 'connection_uncertain')
        return {}
      },
    } as unknown as Google,
  }
}

async function ready(db: Database, id: string) {
  await db.query("UPDATE save_operations SET next_at=now()-interval '1 second',lease_until=NULL WHERE id=$1", [id])
  const task = await claim(db)
  assert.equal(task?.id, id)
  return task!
}

async function withDb(run: (db: Database) => Promise<void>) {
  const db = database(url!)
  try { await migrate(db); await run(db) }
  finally { await db.end() }
}

test('Cùng ID cho liên kết Google Docs, trình xem Drive và Google Picker', () => {
  const id = 'fixture-document_12'
  for (const link of [id, `https://docs.google.com/document/d/${id}/edit`, `https://drive.google.com/file/d/${id}/view?usp=sharing`,
    `https://drive.google.com/open?id=${id}`]) {
    assert.equal(googleFileId(link), id)
  }
  for (const link of [`http://drive.google.com/file/d/${id}/view`, `https://drive.google.com.example.invalid/file/d/${id}/view`,
    `https://drive.google.com/drive/folders/${id}`, `https://drive.google.com/open?id=${id}%2Fother`]) {
    assert.equal(googleFileId(link), undefined)
  }
})

test('PostgreSQL: Link Drive mở tệp Docs đã cấp quyền và hướng dẫn chuyển đổi tệp TXT', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const docLink = `https://drive.google.com/file/d/${fixture.source}/view?usp=sharing`
  const txtId = 'fixture-plain-text'
  const txtLink = `https://drive.google.com/file/d/${txtId}/view`
  let authorized = false
  let temporaryFileError = false
  let temporaryDocsError = false
  const reads: string[] = []
  const gateway = {
    file: async (id: string) => {
      if (id === txtId) return { id, name: 'fixture.txt', mimeType: 'text/plain', capabilities: { canEdit: true } }
      assert.equal(id, fixture.source)
      if (!authorized) throw new GoogleError(403, 'appNotAuthorizedToFile')
      if (temporaryFileError) {
        temporaryFileError = false
        throw new GoogleError(403, 'userRateLimitExceeded')
      }
      return { id, name: fixture.snapshot.title, mimeType: mime, capabilities: { canEdit: false, canCopy: true } }
    },
    get: async (id: string, readOnly: boolean) => {
      assert.equal(readOnly, true)
      reads.push(id)
      if (temporaryDocsError) {
        temporaryDocsError = false
        throw new GoogleError(503, 'backendError')
      }
      return fixture.snapshot
    },
  } as unknown as Google
  const access: DriveAccessFn = async () => ({ gateway, subject: 'google-sub' }) as Awaited<ReturnType<DriveAccessFn>>
  await assert.rejects(openDocument(db, fixture.user, { url: docLink }, access), { reason: 'picker_required' })
  await assert.rejects(openDocument(db, fixture.user, { url: docLink, picker: true }, access), { reason: 'picker_grant_missing' })
  authorized = true
  temporaryFileError = true
  temporaryDocsError = true
  const opened = await openDocument(db, fixture.user, { url: docLink, picker: true }, access)
  assert.equal(opened.id, fixture.source)
  assert.equal(opened.editable, false)
  assert.equal(opened.copyable, true)
  await assert.rejects(openDocument(db, fixture.user, { url: txtLink }, access), { reason: 'drive_import_supported' })
  assert.deepEqual(reads, [fixture.source, fixture.source])
}))

test('PostgreSQL: chuyển TXT/DOCX và tiếp tục phiên tải sau khi mất phản hồi', { skip: !url }, async () => withDb(async db => {
  const { user } = await seed(db)
  for (const [extension, mimeType] of [['txt', textMime], ['docx', docxMime]] as const) {
    const sourceId = 'fixture-source-' + extension
    const targetId = 'fixture-import-' + extension
    const session = 'fixture-upload-' + extension
    const bytes = Buffer.from('Dữ liệu thử')
    let sessions = 0, writes = 0
    const gateway = {
      file: async (id: string) => id === sourceId
        ? { id, name: 'Mẫu thử.' + extension, mimeType, version: '1', size: String(bytes.length), capabilities: { canDownload: true } }
        : { id, name: 'Mẫu thử', mimeType: mime },
      downloadForImport: async (id: string) => { assert.equal(id, sourceId); return bytes },
      startDocumentImport: async (name: string, type: string, size: number) => {
        assert.equal(name, 'Mẫu thử')
        assert.equal(type, mimeType)
        assert.equal(size, bytes.length)
        sessions++
        return session
      },
      documentImportStatus: async (saved: string) => {
        assert.equal(saved, session)
        return extension === 'txt' ? { id: targetId } : { offset: 3 }
      },
      finishDocumentImport: async (saved: string, media: Buffer, offset: number) => {
        assert.equal(saved, session)
        assert.deepEqual(media, bytes)
        if (++writes === 1) {
          assert.equal(offset, 0)
          throw new GoogleError(503, 'connection_uncertain')
        }
        assert.equal(offset, 3)
        return { id: targetId }
      },
    } as unknown as Google
    const access: DriveAccessFn = async () => ({ gateway, subject: 'google-sub' }) as Awaited<ReturnType<DriveAccessFn>>
    const url = `https://drive.google.com/file/d/${sourceId}/view`
    await assert.rejects(importDocument(db, user, url, access), { reason: 'connection_uncertain' })
    assert.deepEqual(await importDocument(db, user, url, access), { id: targetId })
    assert.deepEqual(await importDocument(db, user, url, access), { id: targetId })
    assert.equal(sessions, 1)
    assert.equal(writes, extension === 'txt' ? 1 : 2)
  }
}))

test('PostgreSQL: tạo hợp đồng mẫu một lần khi bấm đồng thời hoặc mất phản hồi', { skip: !url }, async () => withDb(async db => {
  const { user } = await seed(db)
  const uploadStarted = Promise.withResolvers<void>()
  const uploadFinished = Promise.withResolvers<void>()
  let uploads = 0
  const gateway = {
    file: async (id: string) => ({ id, mimeType: mime }),
    startDocumentImport: async (name: string, type: string) => {
      assert.equal(name, 'LENEP · Hợp đồng dịch vụ mẫu')
      assert.equal(type, textMime)
      uploads++
      return 'sample-upload'
    },
    finishDocumentImport: async (_session: string, media: Buffer) => {
      assert.match(media.toString(), /DV-001/)
      assert.match(media.toString(), /Nguyễn Minh An/)
      uploadStarted.resolve()
      await uploadFinished.promise
      throw new GoogleError(503, 'connection_uncertain')
    },
    documentImportStatus: async () => ({ id: 'sample-result' }),
  } as unknown as Google
  const access: DriveAccessFn = async () => ({ gateway, subject: 'google-sub' }) as Awaited<ReturnType<DriveAccessFn>>
  const first = assert.rejects(openSampleDocument(db, user, access), { reason: 'connection_uncertain' })
  await Promise.race([uploadStarted.promise, first])
  try {
    await assert.rejects(openSampleDocument(db, user, access), { reason: 'drive_sample_retry' })
  } finally {
    uploadFinished.resolve()
    await first
  }
  assert.deepEqual(await openSampleDocument(db, user, access), { id: 'sample-result' })
  assert.deepEqual(await openSampleDocument(db, user, access), { id: 'sample-result' })
  assert.equal(uploads, 1)
}))

test('PostgreSQL: lưu và mở lại mẫu sau khi xóa trường cuối, kể cả khi đã mất neo', { skip: !url }, async () => withDb(async db => {
  for (const hasAnchor of [true, false]) {
    const fixture = await seed(db)
    const snapshot = fixture.snapshot
    const name = 'lenep_' + fixture.occurrence
    const tab = snapshot.tabs[0].documentTab
    const ranges = tab.namedRanges!
    ranges.unrelated = structuredClone(ranges[name])
    if (!hasAnchor) delete ranges[name]
    const body = structuredClone(tab.body)
    let batches = 0
    const gateway = {
      get: async () => structuredClone(snapshot),
      file: async () => ({ id: fixture.source, name: snapshot.title, mimeType: mime, capabilities: { canEdit: true, canCopy: true } }),
      batch: async (id: string, revision: string, changes: unknown[]) => {
        assert.equal(id, fixture.source)
        assert.equal(revision, snapshot.revisionId)
        assert.deepEqual(changes, [{ deleteNamedRange: { name, tabsCriteria: { tabIds: ['body'] } } }])
        delete ranges[name]
        snapshot.revisionId += ':removed'
        batches++
      },
    } as unknown as Google
    const access: DriveAccessFn = async () => ({ gateway, subject: 'google-sub' }) as Awaited<ReturnType<DriveAccessFn>>
    const before = await openDocument(db, fixture.user, { url: fixture.source }, access)
    assert.equal(before.definitions.length, 1)
    assert.equal(before.missing.length, hasAnchor ? 0 : 1)
    const saved = await markDocument(db, fixture.user, { id: fixture.source, draftId: before.draft.id,
      revisionId: snapshot.revisionId!, fields: [], selections: [] }, access)
    assert.ok(saved.version && saved.version !== before.version)
    assert.equal(batches, hasAnchor ? 1 : 0)
    assert.deepEqual(tab.body, body)
    assert.deepEqual(Object.keys(ranges), ['unrelated'])
    const reopened = await openDocument(db, fixture.user, { url: fixture.source }, access)
    assert.equal(reopened.version, saved.version)
    assert.deepEqual(reopened.definitions, [])
    assert.deepEqual(reopened.missing, [])
    assert.deepEqual(reopened.fields, [])
    const preview = await previewDocument(db, fixture.user, { id: fixture.source, draftId: reopened.draft.id }, access)
    assert.deepEqual(preview.rows, [])
  }
}))

test('PostgreSQL: chốt thiết lập trang và đối soát sau khi mất phản hồi ghi Docs', { skip: !url }, async () => withDb(async db => {
  for (const mode of ['existing', 'copy'] as const) {
    const fixture = await seed(db)
    await db.query('UPDATE documents SET active_version=NULL WHERE user_id=$1 AND file_id=$2', [fixture.user, fixture.source])
    const document = await ownedDocument(db, fixture.user, fixture.source)
    const draft = await newDraft(db, fixture.user, document, 'Asia/Bangkok')
    const source = mockSnapshot(fixture.source, '125')
    const copyId = 'page_copy_' + randomUUID()
    const files = new Map([[fixture.source, source]])
    let marker = '', writes = 0
    const metadata = (id: string) => ({ id, mimeType: mime, capabilities: { canEdit: true, canCopy: true },
      appProperties: id === copyId ? { lenepOperation: marker } : undefined })
    const gateway = {
      get: async (id: string) => structuredClone(files.get(id)!),
      file: async (id: string) => metadata(id),
      copy: async (_id: string, _title: string, key: string) => {
        marker = key
        const copy = { ...structuredClone(source), documentId: copyId, revisionId: 'copy-revision' }
        copy.tabs[0].tabProperties.tabId = 'copied-body'
        files.set(copyId, copy)
        return metadata(copyId)
      },
      batch: async (id: string, revision: string, requests: Array<{ updateDocumentStyle: {
        tabId: string; documentStyle: Tab['documentTab']['documentStyle']; fields: string
      } }>) => {
        writes++
        const target = files.get(id)!
        assert.equal(revision, target.revisionId)
        assert.equal(requests.length, 1)
        const update = requests[0].updateDocumentStyle
        assert.equal(update.tabId, target.tabs[0].tabProperties.tabId)
        target.tabs[0].documentTab.documentStyle = update.documentStyle
        target.revisionId = 'written'
        throw new GoogleError(503, 'connection_uncertain')
      },
    } as unknown as Google
    const preview = await previewDocument(db, fixture.user, { id: fixture.source, draftId: draft.id, revisionId: source.revisionId,
      pages: [{ path: '/0', widthPt: paperSizes.A4[0], heightPt: paperSizes.A4[1], backgroundColor: '#ffffff',
        marginTopPt: 2 * ptPerCm, marginBottomPt: 2 * ptPerCm, marginRightPt: 2 * ptPerCm, marginLeftPt: 3 * ptPerCm }],
    }, async () => ({ gateway }) as Awaited<ReturnType<typeof driveAccess>>)
    assert.equal(preview.pages.length, 1)
    const { status } = await enqueueSave(db, fixture.user, { runId: preview.id, key: preview.operationKey, mode, title: 'Page setup test' })
    const resolve = async () => gateway
    await processJob(db, await ready(db, status.id), resolve)
    assert.equal((await getJob(db, fixture.user, status.id))?.phase, 'write_sent')
    await processJob(db, await ready(db, status.id), resolve)
    const targetId = mode === 'copy' ? copyId : fixture.source
    const done = await getJob(db, fixture.user, status.id)
    assert.equal(done?.phase, 'done')
    assert.equal(done?.target_id, targetId)
    assert.equal(writes, 1)
    assert.equal(documentLayoutFor(files.get(targetId)!.tabs[0])?.marginLeftPt, 3 * ptPerCm)
    if (mode === 'copy') assert.equal(source.tabs[0].documentTab.documentStyle, undefined)
  }
}))

test('PostgreSQL: idempotency và hai phiên tranh cùng 126', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const runId = await fixture.run(), nextRun = await fixture.run()
  const key = randomUUID()
  const intent = {runId, mode:'copy' as const,title:'Copy'}
  const jobs = await Promise.allSettled([
    enqueue(db, fixture.user, key, intent), enqueue(db, fixture.user, randomUUID(), { ...intent, runId: nextRun }),
  ])
  assert.equal(jobs.filter(job => job.status === 'fulfilled').length, 1)
  assert.match(String(jobs.find(job => job.status === 'rejected')?.reason), /Số dự kiến/)
  const winner = jobs.find(job => job.status === 'fulfilled')!.value
  const again = await enqueue(db, fixture.user, winner.operation_key, winner.intent)
  assert.equal(again.id, winner.id)
  await assert.rejects(enqueue(db, fixture.user, winner.operation_key, { ...winner.intent, title:'Different' }), /ý định/)
  const active = await row<{count:string}>(db,'SELECT count(*) FROM number_reservations WHERE user_id=$1 AND number=126', [fixture.user])
  assert.equal(active?.count,'1')
  await db.query("UPDATE save_operations SET next_at=now()+interval '1 year' WHERE id=$1", [winner.id])
}))

test('PostgreSQL: mất phản hồi copy và Docs; worker mới đối soát và chốt 126 đúng một lần', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db, { unusedLists: true })
  const job = await enqueue(db, fixture.user, randomUUID(), {runId:await fixture.run(),mode:'copy',title:'Copy'})
  const remote = fakeDrive(fixture, { loseCopy:true, loseWrite:true, lists:['incomplete','empty','known'] })
  const resolve = async () => remote.gateway
  await processJob(db, await ready(db,job.id), resolve)
  const restarted = database(url!)
  try {
    for (let check=0; check<2; check++) {
      const claimed = await ready(restarted,job.id)
      const status = await publicStatus(restarted, claimed)
      assert.equal(status.state,'copy_sent')
      assert.equal(status.numbers[0].state,'reserved')
      await processJob(restarted, claimed, resolve)
      const next = await row<{seconds:number}>(restarted,
        'SELECT extract(epoch FROM next_at-updated_at)::integer AS seconds FROM save_operations WHERE id=$1', [job.id])
      assert.equal(next?.seconds, 2 ** (check + 2))
    }
    await processJob(restarted, await ready(restarted,job.id), resolve)
    assert.equal((await getJob(restarted,fixture.user,job.id))?.phase,'write_sent')
    await processJob(restarted, await ready(restarted,job.id), resolve)
    const done = (await getJob(restarted,fixture.user,job.id))!
    assert.equal(done.phase,'done')
    assert.deepEqual(remote.counts(),{copies:1,writes:1})
    assert.equal((await publicStatus(restarted,done)).numbers[0].state,'committed')
  } finally { await restarted.end() }
}))

test('PostgreSQL: Phụ lục đổi lúc copy, giữ bản sao; void 126 và dành 127', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const job = await enqueue(db, fixture.user, randomUUID(), {runId:await fixture.run(),mode:'copy',title:'Copy'})
  const remote = fakeDrive(fixture, { changeAppendix:true })
  await processJob(db,await ready(db,job.id),async () => remote.gateway)
  const conflict = (await getJob(db,fixture.user,job.id))!
  assert.equal(conflict.phase,'verify_manual')
  assert.equal(conflict.outcome,'copy_conflict_kept')
  assert(conflict.target_id)
  assert.deepEqual(remote.counts(),{copies:1,writes:0})
  const cancelled = await resolveManually(db,fixture.user,job.id,'void')
  assert.equal((await publicStatus(db,cancelled)).numbers[0].state,'void')
  const rebased = await enqueue(db,fixture.user,randomUUID(),{runId:await fixture.run('126','127'),mode:'copy',title:'Copy'})
  assert.equal((await publicStatus(db,rebased)).numbers[0].number,'127')
  await db.query("UPDATE save_operations SET next_at=now()+interval '1 year' WHERE id=$1", [rebased.id])
}))

test('PostgreSQL: hết hạn lease không giải phóng số; worker cũ không gửi copy', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const job = await enqueue(db,fixture.user,randomUUID(),{runId:await fixture.run(),mode:'copy',title:'Copy'})
  const formerly = await ready(db,job.id)
  const current = await ready(db,job.id)
  assert.notEqual(formerly.lease_version,current.lease_version)
  const remote = fakeDrive(fixture,{})
  await processJob(db,formerly,async () => remote.gateway)
  assert.deepEqual(remote.counts(),{copies:0,writes:0})
  assert.equal((await publicStatus(db,current)).numbers[0].state,'reserved')
  await processJob(db,current,async () => remote.gateway)
  assert.equal((await getJob(db,fixture.user,job.id))?.phase,'done')
}))

test('PostgreSQL: hết lượt tìm sẽ chờ thủ công và khi tiếp tục không sao chép lại', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const job = await enqueue(db,fixture.user,randomUUID(),{runId:await fixture.run(),mode:'copy',title:'Copy'})
  const remote = fakeDrive(fixture,{loseCopy:true,lists:Array.from({length:6}, ()=>'empty' as const)})
  for (let i=0;i<7;i++) await processJob(db,await ready(db,job.id),async () => remote.gateway)
  const manual = (await getJob(db,fixture.user,job.id))!
  assert.equal(manual.phase,'verify_manual')
  assert.equal(manual.resume_phase,'copy_sent')
  assert.equal((await publicStatus(db,manual)).numbers[0].state,'reserved')
  const resumed = await resolveManually(db,fixture.user,job.id,'resume')
  assert.equal(resumed.phase,'copy_sent')
  await processJob(db,await ready(db,job.id),async () => remote.gateway)
  assert.deepEqual(remote.counts(),{copies:1,writes:1})
  assert.equal((await getJob(db,fixture.user,job.id))?.phase,'done')
}))

test('PostgreSQL: không đoán đích nếu tìm được nhiều bản sao', { skip: !url }, async () => withDb(async db => {
  const fixture = await seed(db)
  const job = await enqueue(db,fixture.user,randomUUID(),{runId:await fixture.run(),mode:'copy',title:'Copy'})
  const remote = fakeDrive(fixture,{loseCopy:true})
  const first = await ready(db,job.id)
  await processJob(db, first, async () => remote.gateway)
  remote.gateway.findCopies = async () => ({
    incomplete:false, files:[{id:'copy-left',name:'Copy'}, {id:'copy-right',name:'Copy'}],
  })
  await processJob(db, await ready(db,job.id), async () => remote.gateway)
  const status = await publicStatus(db, (await getJob(db,fixture.user,job.id))!)
  assert.equal(status.state,'verify_manual')
  assert.deepEqual(status.alternatives,['copy-left','copy-right'])
  assert.deepEqual(remote.counts(),{copies:1,writes:0})
}))

test('PostgreSQL: token mã hóa, làm mới giữ refresh token cũ, thu hồi yêu cầu kết nối lại',
  { skip: !url || !process.env.TOKEN_ENCRYPTION_KEY }, async () => withDb(async db => {
    const user = randomUUID()
    const subject = randomUUID()
    await db.query('INSERT INTO app_users(id) VALUES ($1)',[user])
    const original = 'test-refresh-token-' + randomUUID()
    await upsertDrive(db,user,{sub:subject},{access_token:'initial-access-value',refresh_token:original,expires_in:0})
    const stored = await row<{secret:string}>(db,'SELECT secret FROM drive_connections WHERE user_id=$1',[user])
    assert(stored?.secret)
    assert(!stored.secret.includes(original))
    assert(!stored.secret.includes('initial-access-value'))
    let requests = 0
    const refresh = async (parameters: Record<string, string>) => {
      assert.equal(parameters.refresh_token,original)
      requests++
      return {access_token:'renewed-' + requests,expires_in:0}
    }
    assert.equal((await driveAccess(db,user,subject,refresh)).access,'renewed-1')
    assert.equal((await driveAccess(db,user,subject,refresh)).access,'renewed-2')
    await assert.rejects(driveAccess(db,user,'different-account',refresh),/kết nối lại/)
    await assert.rejects(driveAccess(db,user,subject,async () => { throw new GoogleError(400,'invalid_grant') }),/kết nối lại/)
    assert.equal((await row<{revoked:boolean}>(db,'SELECT revoked FROM drive_connections WHERE user_id=$1',[user]))?.revoked,true)
    await assert.rejects(driveAccess(db,user,subject,refresh),/kết nối lại/)
    assert.equal(requests,2)
  }))

test('PostgreSQL: lô Premium giữ số theo thứ tự, xem trước lại khi tranh số và gửi lặp an toàn', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { batchRoutes } = await import('../src/server/batches.ts')
    const { InputError } = await import('../src/core/docs.ts')
    const fixture = await seed(db)
    const app = Fastify()
    const previous = process.env.LENEP_PREMIUM_ALL
    process.env.LENEP_PREMIUM_ALL = '1'
    const drive = fakeDrive(fixture, {})
    batchRoutes(db, app, async () => ({ id: fixture.user, email: null, local: true, google: false, authenticated_at: new Date() }),
      async () => ({ gateway: drive.gateway, subject: 'google-sub', email: null, access: 'fixture' }))
    app.setErrorHandler((error, _request, reply) => reply.code(error instanceof InputError ? 409 : 500)
      .send({ error: error instanceof Error ? error.message : String(error) }))
    const route = '/api/premium/batches'
    async function post(path: string, payload: object, code = 200) {
      const response = await app.inject({ method: 'POST', url: route + path, payload })
      assert.equal(response.statusCode, code, response.body)
      return response.json()
    }
    try {
      const created = await post('', { file: fixture.source, zone: 'Asia/Bangkok' })
      created.draft.title = 'HĐ {number_field}'
      created.draft.rows.push({ id: randomUUID(), cells: [] })
      const checked = await post('/' + created.id + '/draft', { revision: created.revision, draft: created.draft, review: true })
      assert.deepEqual(checked.review.rows.map((row: { title: string }) => row.title), ['HĐ 126', 'HĐ 127'])
      await enqueue(db, fixture.user, randomUUID(), { runId: await fixture.run(), mode: 'copy', title: 'Outside batch' })
      await post('/' + created.id + '/start', { review: checked.review.id }, 409)
      const count = await row<{ count: number }>(db, 'SELECT count(*)::int AS count FROM save_operations WHERE batch_id=$1', [created.id])
      assert.equal(count?.count, 0)
      const revised = await post('/' + created.id + '/draft', { revision: checked.revision, draft: checked.draft, review: true })
      assert.deepEqual(revised.review.rows.map((row: { title: string }) => row.title), ['HĐ 127', 'HĐ 128'])
      const submitted = await post('/' + created.id + '/start', { review: revised.review.id })
      const repeated = await post('/' + created.id + '/start', { review: revised.review.id })
      assert.deepEqual(submitted.jobs.map((job: { status: { id: string } }) => job.status.id),
        repeated.jobs.map((job: { status: { id: string } }) => job.status.id))
      assert.deepEqual(submitted.jobs.map((job: { status: { numbers: { number: string }[] } }) => job.status.numbers[0].number),
        ['127', '128'])
      await db.query('UPDATE document_batches SET paused=true WHERE id=$1', [created.id])
      assert.equal((await post('/' + created.id + '/resume', {})).paused, false)
      await db.query('UPDATE document_batches SET paused=true WHERE id=$1', [created.id])
      const retry = await post('/' + created.id + '/retry', {})
      assert.equal(retry.draft.rows.length, 2)
      await post('/' + created.id + '/retry', {}, 409)
      const voided = await db.query("SELECT phase FROM save_operations WHERE batch_id=$1", [created.id])
      assert.deepEqual(voided.rows.map(item => item.phase), ['void', 'void'])
    } finally {
      await app.close()
      if (previous === undefined) delete process.env.LENEP_PREMIUM_ALL
      else process.env.LENEP_PREMIUM_ALL = previous
    }
  }))

test('PostgreSQL: đọc vùng Sheets, giá trị đã tính và lỗi quyền theo tệp', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { batchRoutes } = await import('../src/server/batches.ts')
    const { InputError } = await import('../src/core/docs.ts')
    const fixture = await seed(db)
    const app = Fastify()
    const previous = process.env.LENEP_PREMIUM_ALL
    process.env.LENEP_PREMIUM_ALL = '1'
    let failure: GoogleError | undefined
    const properties = { sheetId: 7, title: "Dữ liệu A'B", gridProperties: { rowCount: 30, columnCount: 20 } }
    const gateway = {
      ...fakeDrive(fixture, {}).gateway,
      async spreadsheet(_id, range) {
        if (failure) throw failure
        if (range) assert.equal(range, "'Dữ liệu A''B'!A2:E3")
        return { properties: { title: 'Fixture Sheets' }, sheets: [{ properties, data: !range ? undefined : [{ rowData: [
          { values: ['Mã', 'Ngày', 'Phí', 'Ghi chú', 'Lỗi'].map(formattedValue => ({ formattedValue })) },
          { values: [{ formattedValue: '00125' }, { formattedValue: '03/04/2026', effectiveValue: { numberValue: 46115 },
            effectiveFormat: { numberFormat: { type: 'DATE' } } },
          { formattedValue: '1.250,50', effectiveValue: { numberValue: 1250.5 } }, {},
          { formattedValue: '#REF!', effectiveValue: { errorValue: { type: 'REF' } } }] },
        ] }] }] }
      },
    } satisfies Google
    batchRoutes(db, app, async () => ({ id: fixture.user, email: null, local: true, google: false, authenticated_at: new Date() }),
      async () => ({ gateway, subject: 'google-sub', email: null, access: 'fixture' }))
    app.setErrorHandler((error, _request, reply) => reply.code(error instanceof InputError ? 409 : error instanceof GoogleError ? error.status : 500)
      .send({ error: error instanceof Error ? error.message : String(error), reason: error instanceof GoogleError ? error.reason : undefined }))
    async function read(input: object, status = 200) {
      const result = await app.inject({ method: 'POST', url: '/api/premium/sheets', payload: { id: 'fixture_sheet', ...input } })
      assert.equal(result.statusCode, status, result.body)
      return result.json()
    }
    try {
      assert.deepEqual((await read({})).tabs, [properties])
      const result = await read({ tab: 7, range: 'a2:e3' })
      assert.deepEqual(result.cells[1], ['00125', { text: '03/04/2026', date: '2026-04-03' },
        { text: '1.250,50', value: '1250.5' }, '', { text: '#REF!', error: true }])
      await read({ tab: 7, range: 'A2:E500' }, 409)
      failure = new GoogleError(403, 'appNotAuthorizedToFile')
      assert.equal((await read({}, 403)).reason, 'picker_required')
      assert.equal((await read({ picked: true }, 403)).reason, 'google_read_unavailable')
      failure = new GoogleError(403, 'SERVICE_DISABLED')
      assert.match((await read({}, 409)).error, /Google Sheets API chưa được bật/)
    } finally {
      await app.close()
      if (previous === undefined) delete process.env.LENEP_PREMIUM_ALL
      else process.env.LENEP_PREMIUM_ALL = previous
    }
  }))

test('PostgreSQL: thanh toán Premium đối chiếu đúng tiền, chống webhook lặp và giữ hạn mức theo kỳ', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { billingRoutes, reconcilePayment } = await import('../src/server/billing.ts')
    const { grantPeriod, hasPremium, quotaForBatch, subscription } = await import('../src/server/entitlements.ts')
    const { tx } = await import('../src/server/db.ts')
    const { verifiedSignature, payosSignature } = await import('../src/server/payos.ts')
    const fixture = await seed(db)
    const secondUser = randomUUID()
    await db.query('INSERT INTO app_users(id) VALUES($1)', [secondUser])
    const app = Fastify()
    const setup = { LENEP_CHECKOUT_ENABLED: '1', LENEP_PREMIUM_PRICE_VND: '5000', LENEP_PREMIUM_TERM_DAYS: '30',
      LENEP_PREMIUM_QUOTA: '1', LENEP_SELLER_NAME: 'Fixture', LENEP_SUPPORT_EMAIL: 'fixture@example.invalid',
      LENEP_TERMS_URL: 'https://example.invalid/terms', LENEP_REFUND_URL: 'https://example.invalid/refund',
      LENEP_PRIVACY_URL: 'https://example.invalid/privacy' }
    const old = Object.entries(setup).map(([name]) => [name, process.env[name]] as const)
    Object.assign(process.env, setup)
    let lookups = 0, created = 0
    let online: { id: string; orderCode: number; amount: number; amountPaid: number; amountRemaining: number; status: string; url: string } | undefined
    billingRoutes(db, app, async request => ({
      id: request.headers['x-other'] ? secondUser : fixture.user, email: null, local: true, google: false, authenticated_at: new Date(),
    }), {
      async create(input) {
        created++
        online = { id: 'provider-1', orderCode: input.orderCode, amount: input.amount, amountPaid: 0,
          amountRemaining: input.amount, status: 'PENDING', url: 'https://pay.payos.vn/web/provider-1' }
        throw new Error('Response lost after provider created link')
      },
      async lookup() { lookups++; return online },
      validWebhook(data, signature) { return verifiedSignature(data, signature, 'test-checksum') },
    })
    const quote = { amount: 5000, days: 30, quota: 1, consent: true }
    try {
      const previous = process.env.LENEP_PREMIUM_ALL
      process.env.LENEP_PREMIUM_ALL = '1'
      try {
        const plans = (await app.inject({ url: '/api/billing/plans' })).json()
        assert.equal(plans.pilot, true)
        assert.equal(plans.checkout, false)
        const purchase = await app.inject({ method: 'POST', url: '/api/billing/orders', payload: quote })
        assert.notEqual(purchase.statusCode, 200)
        assert.equal(created, 0)
      } finally {
        if (previous === undefined) delete process.env.LENEP_PREMIUM_ALL
        else process.env.LENEP_PREMIUM_ALL = previous
      }
      const first = await app.inject({ method: 'POST', url: '/api/billing/orders', payload: quote })
      assert.equal(first.statusCode, 200, first.body)
      assert.equal(first.json().state, 'creating')
      const resumed = await app.inject({ method: 'POST', url: '/api/billing/orders', payload: quote })
      assert.equal(resumed.statusCode, 200, resumed.body)
      const order = resumed.json()
      assert.equal(order.id, first.json().id)
      assert.equal(order.checkout, 'https://pay.payos.vn/web/provider-1')
      assert.equal(created, 1)
      const foreign = await app.inject({ method: 'POST', url: '/api/billing/orders/' + order.id + '/check', headers: { 'x-other': '1' } })
      assert.notEqual(foreign.statusCode, 200)
      assert.equal(await hasPremium(db, fixture.user), false)
      online = { ...online!, amountPaid: 5000, amountRemaining: 0, status: 'PAID' }
      const data = { orderCode: order.code, currency: 'VND', paymentLinkId: 'provider-1', amount: 5000 }
      const webhook = '/api/billing/payos/webhook'
      const before = lookups
      const unsigned = await app.inject({ method: 'POST', url: webhook, payload: { data, signature: '0'.repeat(64) } })
      assert.equal(unsigned.statusCode, 401)
      assert.equal(lookups, before)
      const signed = { data, signature: payosSignature(data, 'test-checksum') }
      const deliveries = await Promise.all(Array.from({ length: 3 }, () => app.inject({ method: 'POST', url: webhook, payload: signed })))
      assert.ok(deliveries.every(result => result.statusCode === 200), deliveries.map(result => result.body).join(' | '))
      const paid = await row<{ count: number }>(db, 'SELECT count(*)::int AS count FROM premium_periods WHERE order_id=$1', [order.id])
      assert.equal(paid?.count, 1)
      const subscriptionBefore = await subscription(db, fixture.user)
      assert.equal(subscriptionBefore.current?.quota, 1)
      const operation = await enqueue(db, fixture.user, randomUUID(), { runId: await fixture.run(), mode: 'copy', title: 'Quota fixture' })
      const available = await Promise.allSettled([1, 2].map(() => tx(db, async client => {
        const period = await quotaForBatch(client, fixture.user, 1)
        await client.query("INSERT INTO premium_usage(operation_id,period_id,state) VALUES($1,$2,'reserved')", [operation.id, period])
      })))
      assert.equal(available.filter(item => item.status === 'fulfilled').length, 1)
      const denied = available.find(item => item.status === 'rejected')
      assert.ok(denied && /0 lượt/.test(String(denied.reason)))
      await tx(db, client => grantPeriod(client, fixture.user, 30, 2))
      const extended = await subscription(db, fixture.user)
      assert.ok(extended.expires! > subscriptionBefore.expires!)
      assert.equal(extended.current?.quota, 1)
      const mismatch = await row<{ id: string; order_code: number }>(db, `INSERT INTO billing_orders
        (id,user_id,plan,amount,term_days,quota,state,expires_at) VALUES($1,$2,'premium',5000,30,1,'pending',now()+interval '1 hour')
        RETURNING id,order_code`, [randomUUID(), secondUser])
      const flagged = await reconcilePayment(db, mismatch!.id, {
        id: 'different', orderCode: mismatch!.order_code, currency: 'VND', amount: 5000, amountPaid: 4000, amountRemaining: 1000, status: 'PAID',
      })
      assert.equal(flagged?.state, 'review')
      assert.equal(await hasPremium(db, secondUser), false)
      await db.query("UPDATE premium_periods SET starts_at=starts_at-interval '100 days',ends_at=ends_at-interval '100 days' WHERE user_id=$1", [fixture.user])
      assert.equal(await hasPremium(db, fixture.user), false)
    } finally {
      await app.close()
      for (const [name, value] of old) if (value === undefined) delete process.env[name]; else process.env[name] = value
    }
  }))

test('PostgreSQL: quản trị phân quyền, chống cấp kỳ lặp và lọc dữ liệu hỗ trợ', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { adminRoutes } = await import('../src/server/admin.ts')
    const { AdminError } = await import('../src/server/admin-access.ts')
    const { InputError } = await import('../src/core/docs.ts')
    const fixture = await seed(db)
    const operator = randomUUID(), finance = randomUUID(), support = randomUUID()
    for (const id of [operator, finance, support]) await db.query('INSERT INTO app_users(id,email) VALUES($1,$2)', [id, id + '@example.invalid'])
    await db.query("INSERT INTO admin_roles(user_id,role) VALUES($1,'owner'),($2,'finance'),($3,'support')", [operator, finance, support])
    const app = Fastify()
    let payment = { id: 'gateway-admin-fixture', orderCode: 0, amount: 10_000, amountPaid: 8_000, amountRemaining: 2_000, status: 'PAID' }
    adminRoutes(db, app, async request => ({
      id: String(request.headers['x-test-account'] ?? fixture.user), email: null, local: true, google: false,
      authenticated_at: new Date(Date.now() - (request.headers['x-stale'] ? 20 * 60_000 : 0)),
    }), { create: async () => payment, lookup: async () => payment, validWebhook: () => true })
    app.setErrorHandler((error, _req, reply) => reply.code(error instanceof AdminError ? error.status : error instanceof InputError ? 409 : 500)
      .send({ error: error instanceof Error ? error.message : String(error) }))
    const path = '/api/admin/'
    async function get(url: string, actor = operator, status = 200) {
      const reply = await app.inject({ method: 'GET', url: path + url, headers: { 'x-test-account': actor } })
      assert.equal(reply.statusCode, status, reply.body)
      return reply.json()
    }
    async function post(url: string, actor: string, payload: object, status = 200, stale = false) {
      const reply = await app.inject({ method: 'POST', url: path + url, payload,
        headers: { 'x-test-account': actor, ...(stale ? { 'x-stale': '1' } : {}) } })
      assert.equal(reply.statusCode, status, reply.body)
      return reply.json()
    }
    try {
      await get('overview', fixture.user, 403)
      assert.equal((await get('overview')).role, 'owner')
      for (const section of ['orders','accounts','batches','audit']) assert.equal((await get(section)).page, 1)
      const grantPath = 'accounts/' + fixture.user + '/grant'
      const grant = { days: 7, quota: 20, reason: 'Fixture', request: randomUUID(), confirm: true }
      await post(grantPath, support, grant, 403)
      await post(grantPath, operator, grant, 403, true)
      const [one, two] = await Promise.all([post(grantPath, operator, grant), post(grantPath, operator, grant)])
      assert.equal(one.period.id, two.period.id)
      await post(grantPath, operator, { ...grant, quota: 21 }, 409)
      const history = await get('accounts/' + fixture.user)
      assert.equal(history.periods.length, 1)
      const revokePath = 'accounts/' + fixture.user + '/periods/' + one.period.id + '/revoke'
      await post(revokePath, operator, { reason: 'Fixture revoke', request: randomUUID(), confirm: true })
      assert.ok((await get('accounts/' + fixture.user)).periods[0].revoked_at)
      const bill = (await row<{ id: string; order_code: number }>(db, `INSERT INTO billing_orders
        (id,user_id,plan,amount,term_days,quota,state,expires_at) VALUES($1,$2,'premium',10000,30,30,'review',now()+interval '1 hour')
        RETURNING id,order_code`, [randomUUID(), fixture.user]))!
      payment = { ...payment, orderCode: bill.order_code }
      const route = 'orders/' + bill.order_code
      assert.equal((await post(route + '/check', finance, {})).eligible, false)
      const accept = { action: 'accept', reason: 'Checked exact payment', state: 'review', confirm: true }
      await post(route + '/resolve', support, accept, 403)
      await post(route + '/resolve', finance, accept, 409)
      payment = { ...payment, amountPaid: 10_000, amountRemaining: 0 }
      await Promise.all([post(route + '/resolve', finance, accept), post(route + '/resolve', finance, accept)])
      const paid = await get(route)
      assert.equal(paid.order.state, 'paid')
      assert.equal(paid.events.filter((entry: { action: string }) => entry.action === 'operator_accepted').length, 1)
      assert.equal((await get(route, support)).events[0].detail, '')
      assert.ok(paid.period.id)
      await post(route + '/resolve', finance, { action: 'refund', state: 'paid', reference: 'BANK-FIXTURE', reason: 'Returned', confirm: true })
      assert.ok((await get(route)).period.revoked_at)
      const batch = randomUUID()
      await db.query('INSERT INTO document_batches(id,user_id,file_id,draft,day) VALUES($1,$2,$3,$4,$5)',
        [batch, fixture.user, fixture.source, JSON.stringify({ privatePayload: 'never exposed' }), '2026-11-30'])
      await post('batches/' + batch + '/note', support, { request: randomUUID(), note: 'Check Drive' })
      const batchDetails = await get('batches/' + batch, support)
      assert.equal(batchDetails.notes[0].detail, 'Check Drive')
      assert.doesNotMatch(JSON.stringify(batchDetails), /privatePayload|never exposed/)
      assert.ok((await get('audit?actor=' + finance)).items.length)
      const supportAudit = await get('audit', support)
      assert.ok(supportAudit.items.every((entry: { entity_kind: string }) => entry.entity_kind === 'batch'))
      await post('accounts/' + support + '/role', operator, { role: 'none', reason: 'Transfer', request: randomUUID(), confirm: true })
      await get('overview', support, 403)
    } finally { await app.close() }
  }))

test('PostgreSQL: đổi mật khẩu xác minh mật khẩu cũ, xoay phiên và chặn tài khoản Google không có mật khẩu', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { auth, AuthError } = await import('../src/server/auth.ts')
    const { InputError } = await import('../src/core/docs.ts')
    const app = Fastify()
    auth(db, app)
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof AuthError) return reply.code(401).send({ error: error.message })
      if (error instanceof InputError) return reply.code(409).send({ error: error.message })
      return reply.code(500).send({ error: error instanceof Error ? error.message : String(error) })
    })
    const email = `pw-${randomUUID()}@example.invalid`
    const firstPass = 'initial-password-123'
    const nextPass = 'updated-password-456'
    const extractCookie = (header: string | string[] | undefined) => {
      const value = Array.isArray(header) ? header[0] : header
      return value?.match(/lenep=([^;]+)/)?.[1] ?? ''
    }
    try {
      const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: firstPass } })
      assert.equal(reg.statusCode, 200, reg.body)
      const cookieA = extractCookie(reg.headers['set-cookie'])
      assert.ok(cookieA)

      const secondLogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: firstPass } })
      assert.equal(secondLogin.statusCode, 200)
      const cookieB = extractCookie(secondLogin.headers['set-cookie'])
      assert.ok(cookieB)

      const wrongCurrent = await app.inject({
        method: 'POST', url: '/api/auth/change-password',
        headers: { cookie: `lenep=${cookieA}` },
        payload: { currentPassword: 'wrong-password-999', newPassword: nextPass },
      })
      assert.equal(wrongCurrent.statusCode, 401)

      const tooShort = await app.inject({
        method: 'POST', url: '/api/auth/change-password',
        headers: { cookie: `lenep=${cookieA}` },
        payload: { currentPassword: firstPass, newPassword: 'short' },
      })
      assert.equal(tooShort.statusCode, 409)

      const samePass = await app.inject({
        method: 'POST', url: '/api/auth/change-password',
        headers: { cookie: `lenep=${cookieA}` },
        payload: { currentPassword: firstPass, newPassword: firstPass },
      })
      assert.equal(samePass.statusCode, 409)

      const changed = await app.inject({
        method: 'POST', url: '/api/auth/change-password',
        headers: { cookie: `lenep=${cookieA}` },
        payload: { currentPassword: firstPass, newPassword: nextPass },
      })
      assert.equal(changed.statusCode, 200, changed.body)
      const cookieC = extractCookie(changed.headers['set-cookie'])
      assert.ok(cookieC && cookieC !== cookieA)

      const sessA = (await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: `lenep=${cookieA}` } })).json()
      const sessB = (await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: `lenep=${cookieB}` } })).json()
      const sessC = (await app.inject({ method: 'GET', url: '/api/session', headers: { cookie: `lenep=${cookieC}` } })).json()
      assert.equal(sessA.user, null)
      assert.equal(sessB.user, null)
      assert.equal(sessC.user.email, email)

      const oldLogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: firstPass } })
      assert.equal(oldLogin.statusCode, 401)
      const newLogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: nextPass } })
      assert.equal(newLogin.statusCode, 200)

      const googleUserId = randomUUID()
      const googleToken = `google-sess-${randomUUID()}`
      const { createHash } = await import('node:crypto')
      await db.query('INSERT INTO app_users(id,email) VALUES ($1,$2)', [googleUserId, `g-${randomUUID()}@example.invalid`])
      await db.query('INSERT INTO website_sessions(digest,user_id) VALUES ($1,$2)',
        [createHash('sha256').update(googleToken).digest('base64url'), googleUserId])
      const googleAttempt = await app.inject({
        method: 'POST', url: '/api/auth/change-password',
        headers: { cookie: `lenep=${googleToken}` },
        payload: { currentPassword: firstPass, newPassword: nextPass },
      })
      assert.equal(googleAttempt.statusCode, 409)
    } finally { await app.close() }
  }))

test('PostgreSQL: xuất PDF cho tài liệu, bản lưu hoàn tất và gói ZIP theo lô', { skip: !url },
  async () => withDb(async db => {
    const { default: Fastify } = await import('fastify')
    const { documentRoutes } = await import('../src/server/documents.ts')
    const { batchRoutes } = await import('../src/server/batches.ts')
    const { InputError } = await import('../src/core/docs.ts')
    const fixture = await seed(db)
    const app = Fastify()
    const exported: string[] = []
    const drive = {
      ...fakeDrive(fixture, {}),
      gateway: {
        ...fakeDrive(fixture, {}).gateway,
        async exportPdf(id: string) {
          exported.push(id)
          return Buffer.from(`%PDF-${id}`, 'utf8')
        },
      },
    }
    const requireUser = async () => ({ id: fixture.user, email: null, local: true, google: false, authenticated_at: new Date() })
    documentRoutes(db, app, requireUser, async () => drive as never)
    batchRoutes(db, app, requireUser, async () => drive as never)
    app.setErrorHandler((error, _request, reply) => reply.code(error instanceof InputError ? 409 : 500)
      .send({ error: error instanceof Error ? error.message : String(error) }))

    try {
      const sourcePdf = await app.inject({ method: 'GET', url: `/api/documents/${fixture.source}/pdf` })
      assert.equal(sourcePdf.statusCode, 200, sourcePdf.body)
      assert.equal(sourcePdf.headers['content-type'], 'application/pdf')
      assert.equal(sourcePdf.body, `%PDF-${fixture.source}`)

      const queuedId = randomUUID()
      await enqueue(db, fixture.user, queuedId, { runId: await fixture.run('125', '126'), mode: 'copy', title: 'Chưa xong' })
      const notDone = await app.inject({ method: 'GET', url: `/api/save/${queuedId}/pdf` })
      assert.equal(notDone.statusCode, 409)

      const doneOp1 = randomUUID(), doneOp2 = randomUUID(), queuedOp = randomUUID(), batchId = randomUUID()
      const r1 = await fixture.run('126', '127'), r2 = await fixture.run('127', '128'), r3 = await fixture.run('128', '129')
      await db.query('INSERT INTO document_batches(id,user_id,file_id,draft,day,jobs) VALUES($1,$2,$3,$4,$5,$6)', [
        batchId, fixture.user, fixture.source,
        JSON.stringify({ version: 'v1', fields: [], source: 'web', columns: [], rows: [], bindings: {}, aliases: {}, folder: '', title: '', zone: 'Asia/Bangkok' }),
        '2026-12-02',
        JSON.stringify([{ id: 'row1', job: doneOp1 }, { id: 'row2', job: doneOp2 }, { id: 'row3', job: queuedOp }]),
      ])
      await db.query(`INSERT INTO save_operations(id,user_id,operation_key,run_id,intent,phase,target_id,batch_id) VALUES
        ($1,$4,$1,$5,$8,'done','target_1',$10),
        ($2,$4,$2,$6,$8,'done','target_2',$10),
        ($3,$4,$3,$7,$9,'queued',NULL,$10)`,
        [doneOp1, doneOp2, queuedOp, fixture.user, r1, r2, r3,
          JSON.stringify({ runId: r1, mode: 'copy', title: 'Hợp đồng A' }),
          JSON.stringify({ runId: r3, mode: 'copy', title: 'Hợp đồng B' }),
          batchId])

      const singlePdf = await app.inject({ method: 'GET', url: `/api/save/${doneOp1}/pdf` })
      assert.equal(singlePdf.statusCode, 200, singlePdf.body)
      assert.equal(singlePdf.headers['content-type'], 'application/pdf')
      assert.match(String(singlePdf.headers['content-disposition']), /filename\*=UTF-8''H%E1%BB%A3p%20%C4%91%E1%BB%93ng%20A\.pdf/)
      assert.equal(singlePdf.body, '%PDF-target_1')

      const zipRes = await app.inject({ method: 'GET', url: `/api/premium/batches/${batchId}/pdf-zip` })
      assert.equal(zipRes.statusCode, 200, zipRes.body)
      assert.equal(zipRes.headers['content-type'], 'application/zip')
      const zipBuf = zipRes.rawPayload
      const eocd = zipBuf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
      assert.equal(zipBuf.readUInt16LE(eocd + 8), 2)
      assert.ok(zipBuf.includes(Buffer.from('Hợp đồng A.pdf', 'utf8')))
      assert.ok(zipBuf.includes(Buffer.from('Hợp đồng A (2).pdf', 'utf8')))
      assert.ok(zipBuf.includes(Buffer.from('%PDF-target_1', 'utf8')))
      assert.ok(zipBuf.includes(Buffer.from('%PDF-target_2', 'utf8')))
      assert.ok(!exported.includes('null'))
    } finally { await app.close() }
  }))
