import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { blocksFor } from '../src/core/docs.ts'
import type { FieldDraft, FieldInput } from '../src/core/fields.ts'
import type { PreviewRow, Selection, Snapshot } from '../src/core/docs.ts'
import { defaultField } from '../src/core/fields.ts'
import { exchange, google } from '../src/server/google.ts'
import { revision } from '../src/server/workflow.ts'

const outputPath = '.lenep/v1-google-evidence.json'
const evidence: Record<string, unknown> = { startedAt: new Date().toISOString() }
const base = process.env.LENEP_VERIFY_URL || 'http://127.0.0.1:5173/api/'
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Phép thử HTTP yêu cầu LENEP cục bộ.')
const link = (id: string) => 'https://docs.google.com/document/d/' + id + '/edit'
type Status = { id: string; state: string; active: boolean; outcome: string | null; target: string; numbers: {number: string; state: string}[] }
type Open = { id: string; revisionId: string; version: string | null; draft: { id: string }; missing: {name: string}[] }
type Preview = { id: string; operationKey: string; hasBlank: boolean; rows: PreviewRow[] }

function browserSession() {
  let cookie = ''
  return async function request<T>(path: string, body?: unknown, expected?: number): Promise<T> {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST', headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    })
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie')!.split(';')[0]
    const data = await response.json().catch(() => ({}))
    if (expected) assert.equal(response.status, expected, path + ': ' + (data.error ?? ''))
    else assert(response.ok, path + ': ' + response.status + ' ' + (data.error ?? ''))
    return data
  }
}

async function saveEvidence() {
  await mkdir('.lenep', { recursive: true, mode: 0o700 })
  await writeFile(outputPath, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600 })
}

async function main() {
  const raw = process.argv.includes('--from-test-config') ? await readFile('_/thongso.md', 'utf8') : ''
  function config(env: string, label: string) {
    return process.env[env] || raw.match(new RegExp('^[ \\t]*' + label + ':[ \\t]*(\\S+)', 'm'))?.[1]
  }
  const client_id = config('GOOGLE_CLIENT_ID', 'Client ID')
  const client_secret = config('GOOGLE_CLIENT_SECRET', 'Client secret')
  const refresh_token = config('GOOGLE_REFRESH_TOKEN', 'Refresh token')
  assert(client_id && client_secret && refresh_token, 'Thiếu cấu hình OAuth cho fixture')
  const folder = process.env.LENEP_VERIFY_FOLDER_ID || new URL(
    JSON.parse(await readFile('.lenep/google-evidence.json', 'utf8')).folder,
  ).pathname.split('/').at(-1)!
  const token = await exchange({ client_id, client_secret, refresh_token, grant_type: 'refresh_token' })
  const gateway = google(token.access_token)
  const lenep = browserSession()
  await lenep('connect/test', {})
  const account = await lenep<{user: {email: string}; account: string}>('session')
  assert(account.user.email && account.account)
  const independent = browserSession()
  try {
    await independent('auth/register', { email: account.user.email, password: randomUUID() + '-verification' })
    evidence.accountIsolation = 'Google sign-in and a local-password account with the same email remained separate.'
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith('auth/register: 401')) throw error
    await independent('auth/register', { email: randomUUID() + '@example.invalid', password: randomUUID() + '-verification' })
    evidence.accountIsolation = 'A separate password account had an empty list. Same-email registration had already been tested.'
  }
  assert.deepEqual(await independent('documents'), [])
  assert.equal((await independent<{account:string; user: {google: boolean}}>('session')).user.google, false)

  const file = await gateway.create('LENEP v1 · Hợp đồng nghiệm thu', 'application/vnd.google-apps.document', folder)
  evidence.source = link(file.id)
  await saveEvidence()
  const blank = await gateway.get(file.id)
  const tabId = blank.tabs[0].tabProperties.tabId
  const sample = [
    'HỢP ĐỒNG V1', 'Số hợp đồng: 125 | Mã đối chiếu: 125', 'Khách hàng: An', 'Đại diện: An',
    'Ngày ký: 2025-01-31', 'Hết hạn: 2026-01-31', 'Phí: 0', 'Thuế: 0', 'Tổng USD: 0',
    'Bằng chữ: Không', 'Ghi chú: [Giữ nguyên] | Hết dòng.', 'Điều khoản cố định.',
  ].join('\n')
  await gateway.batch(file.id, revision(blank), [
    { updateDocumentTabProperties: { tabProperties: { tabId, title: 'Hợp đồng' }, fields: 'title' } },
    { addDocumentTab: { tabProperties: { title: 'Phụ lục', index: 1 } } },
    { insertText: { location: { tabId, index: 1 }, text: sample } },
  ])
  const initialized = await gateway.get(file.id)
  const appendix = initialized.tabs[1].tabProperties.tabId
  await gateway.batch(file.id, revision(initialized), [
    { insertText: { location: { tabId: appendix, index: 1 }, text: 'Phụ lục v1 · kiểm tra nguyên vẹn.' } },
  ])
  const live = await gateway.get(file.id)
  const opened = await lenep<Open>('open', { url: link(file.id), timeZone: 'Asia/Bangkok', newDraft: true })
  const contract = defaultField(randomUUID(), 'Số hợp đồng', 'contract')
  const customer = defaultField(randomUUID(), 'Khách hàng', 'customer')
  const signing = defaultField(randomUUID(), 'Ngày ký', 'signed')
  const expiration = defaultField(randomUUID(), 'Hết hạn', 'due')
  const net = defaultField(randomUUID(), 'Phí', 'net')
  const tax = defaultField(randomUUID(), 'Thuế', 'tax')
  const amount = defaultField(randomUUID(), 'Tổng USD', 'total')
  const words = defaultField(randomUUID(), 'Bằng chữ', 'amount_words')
  const note = defaultField(randomUUID(), 'Ghi chú', 'note')
  const fields: FieldDraft[] = [
    { ...contract, type: 'int', source: { kind: 'increment' } }, customer,
    { ...signing, type: 'date', dateFormat: 'dmy' }, { ...expiration, type: 'date', dateFormat: 'dmy',
      source: { kind: 'dateAdd', fieldId: signing.id, unit: 'month', amount: 12 } },
    { ...net, type: 'float', decimals: 2, locale: 'en' }, { ...tax, type: 'float', decimals: 2, locale: 'en' },
    { ...amount, type: 'float', currency: 'USD', locale: 'en',
      source: { kind: 'formula', expression: 'ROUND(net, 2) + ROUND(tax, 2)' } },
    { ...words, source: { kind: 'words', fieldId: amount.id, language: 'en', currency: 'USD', capitalize: true } },
    { ...note, required: false, prefix: '[', suffix: ']' },
  ]
  const selections: Selection[] = [
    [contract, 'Số hợp đồng: ', '125'], [customer, 'Khách hàng: ', 'An'], [customer, 'Đại diện: ', 'An'],
    [signing, 'Ngày ký: ', '2025-01-31'], [expiration, 'Hết hạn: ', '2026-01-31'],
    [net, 'Phí: ', '0'], [tax, 'Thuế: ', '0'], [amount, 'Tổng USD: ', '0'],
    [words, 'Bằng chữ: ', 'Không'], [note, 'Ghi chú: ', '[Giữ nguyên]'],
  ].map(([field, prefix, text]) => {
    const typed = field as FieldDraft
    const start = sample.indexOf(prefix as string) + (prefix as string).length + 1
    return { field: typed.name, fieldId: typed.id, range: { tabId, startIndex: start, endIndex: start + (text as string).length } }
  })
  const marked = await lenep<Open>('mark', {
    id: file.id, draftId: opened.draft.id, revisionId: live.revisionId, selections, fields,
  })
  const inputs: Array<[string, FieldInput]> = [
    [customer.id, { intent: 'set', value: 'Công ty Ánh Dương' }],
    [signing.id, { intent: 'set', value: '2025-01-31' }],
    [net.id, { intent: 'set', value: '125.10' }],
    [tax.id, { intent: 'set', value: '0.20' }],
  ]
  await lenep('draft', { id: file.id, draftId: marked.draft.id, version: marked.version, inputs })
  const preview = await lenep<Preview>('preview', { id: file.id, draftId: marked.draft.id, inputs })
  const data = new Map(preview.rows.map(row => [row.field, row.after]))
  assert.equal(data.get(amount.name), '125.30')
  assert.equal(data.get(expiration.name), '31/01/2026')
  assert.equal(data.get(words.name), 'One hundred twenty-five US dollars and thirty cents')
  assert.equal(data.get(contract.name), '126')
  async function wait(job: Status) {
    for (let i = 0; job.active && i < 50; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000))
      job = await lenep<Status>('save/' + job.id)
    }
    assert.equal(job.state, 'done', 'worker: ' + job.state + ', ' + job.outcome)
    return job
  }
  const intent = { runId: preview.id, key: preview.operationKey, mode: 'copy', title: 'LENEP v1 · Kết quả nghiệm thu', folder }
  const request = await lenep<Status>('save', intent)
  const duplicate = await lenep<Status>('save', intent)
  assert.equal(request.id, duplicate.id)
  await lenep('save', { ...intent, title: intent.title + ' khác' }, 409)
  const first = await wait(request)
  assert.deepEqual(first.numbers.map(item => [item.number, item.state]), [['126', 'committed']])
  evidence.first = { result: link(first.target), rows: preview.rows, numbers: first.numbers }
  await saveEvidence()

  await lenep('history/adopt', { id: first.id })
  const adopted = await lenep<Open>('open', { url: first.target, newDraft: true })
  const reuse = await lenep<{draft: {id: string; inputs: Array<[string, FieldInput]>}; skipped: string[]}>('history/reuse',
    { id: first.id, target: first.target, timeZone: 'Asia/Bangkok' })
  assert.equal(reuse.draft.inputs.length, inputs.length)
  const second = await lenep<Preview>('preview', { id: first.target, draftId: reuse.draft.id })
  const same = await wait(await lenep<Status>('save', {
    runId: second.id, key: second.operationKey, mode: 'existing', title: 'LENEP v1 · Kết quả nghiệm thu',
  }))
  assert.equal(first.target, same.target)
  assert.deepEqual(same.numbers.map(item => item.number), ['127'])
  function body(snap: Snapshot, index: number) {
    return blocksFor(snap.tabs[index]).flatMap(block => block.runs.map(run => run.text)).join('')
  }
  const written = await gateway.get(same.target)
  const finalText = body(written, 0)
  assert.match(finalText, /Số hợp đồng: 127 \| Mã đối chiếu: 125/)
  assert.match(finalText, /Khách hàng: Công ty Ánh Dương/)
  assert.match(finalText, /Đại diện: Công ty Ánh Dương/)
  assert.match(finalText, /Ghi chú: \[Giữ nguyên\]/)
  assert.match(body(written, 1), /Phụ lục v1 · kiểm tra nguyên vẹn/)
  evidence.inPlace = { result: link(same.target), rows: second.rows, numbers: same.numbers }
  await saveEvidence()

  const next = await lenep<Open>('open', { url: same.target, newDraft: true })
  assert.notEqual(next.version, adopted.version)
  const empty = await lenep<Preview>('preview', { id: same.target, draftId: next.draft.id,
    inputs: [...inputs, [note.id, { intent: 'blank' }]] })
  assert(empty.hasBlank)
  await lenep('save', { runId: empty.id, key: empty.operationKey, mode: 'existing', title: 'Mẫu' }, 409)
  const blankCopy = await wait(await lenep<Status>('save', {
    runId: empty.id, key: empty.operationKey, mode: 'copy', title: 'LENEP v1 · Bản kiểm tra xuất trống', folder,
  }))
  assert.match(body(await gateway.get(blankCopy.target), 0), /Ghi chú:  \| Hết dòng/)
  await lenep('history/adopt', { id: blankCopy.id })
  const reopened = await lenep<Open>('open', { url: blankCopy.target, newDraft: true })
  assert.deepEqual(reopened.missing.map(item => item.name), [note.name])
  evidence.blank = { result: link(blankCopy.target), markAgain: reopened.missing.map(item => item.name) }
  evidence.status = 'passed'
  await saveEvidence()
  console.log('LENEP v1: đã kiểm chứng tài khoản độc lập, 3 lượt lưu, sao chép, ghi trực tiếp, công thức, tiền, ngày, xuất trống và lịch sử trên Google thật.')
}

try { await main() } catch (error) {
  evidence.status = 'failed'
  evidence.error = error instanceof Error ? error.message : 'unknown'
  await saveEvidence()
  console.error(evidence.error)
  process.exitCode = 1
}
