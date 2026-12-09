import assert from 'node:assert/strict'
import { test } from 'node:test'
import { documentLayoutFor } from '../src/core/docs.ts'
import type { Snapshot, Tab } from '../src/core/docs.ts'
import { pageSetupOf, paperSizes, ptPerCm } from '../src/core/page-setup.ts'
import { checkedPageChanges } from '../src/server/page-setup.ts'
import { prepareWrite, verifyWrite } from '../src/server/workflow.ts'

const pt = (magnitude: number) => ({ magnitude, unit: 'PT' })
const [width, height] = paperSizes.A4
function tab(tabId: string): Tab {
  return { tabProperties: { tabId, title: 'Mẫu thử' }, documentTab: {
    documentStyle: { pageSize: { width: pt(width), height: pt(height) }, marginLeft: pt(1.18 * 72), marginTop: pt(72) },
    body: { content: [{ sectionBreak: { sectionStyle: { marginLeft: pt(68) } } }, {
      startIndex: 1, endIndex: 4,
      paragraph: { elements: [{ startIndex: 1, endIndex: 4, textRun: { content: 'AB\n' } }] },
    }] },
  } }
}
function fixture(): Snapshot {
  return { documentId: 'fake-copy', revisionId: 'rev-1', title: 'Mẫu thử', tabs: [tab('copy-main'), tab('copy-second')] }
}

test('Page setup uses exact centimetres and the target copy tab ID', () => {
  const snapshot = fixture()
  const setup = { ...pageSetupOf(documentLayoutFor(snapshot.tabs[1])), path: '/1', widthPt: height, heightPt: width,
    marginLeftPt: 3 * ptPerCm, marginTopPt: 2 * ptPerCm, backgroundColor: '#f0f0f0' }
  const pages = checkedPageChanges([setup], snapshot)
  const plan = prepareWrite(snapshot, [], new Map(), pages)
  const update = plan.requests[0].updateDocumentStyle as { tabId: string; documentStyle: NonNullable<Tab['documentTab']['documentStyle']>; fields: string }
  assert.equal(update.tabId, 'copy-second')
  assert.equal(update.fields, 'pageSize,flipPageOrientation,marginTop,marginLeft,background')
  assert.deepEqual(update.documentStyle.marginLeft, pt(3 * ptPerCm))
  assert.deepEqual(update.documentStyle.marginTop, pt(2 * ptPerCm))
  assert.throws(() => verifyWrite(snapshot, plan.proof), /Thiết lập trang/)

  const written = structuredClone(snapshot)
  const target = written.tabs[1].documentTab
  Object.assign(target.documentStyle!, update.documentStyle)
  delete target.body.content[0].sectionBreak!.sectionStyle
  assert.equal(documentLayoutFor(written.tabs[1])?.widthPt, height)
  assert.doesNotThrow(() => verifyWrite(written, JSON.parse(JSON.stringify(plan.proof))))
  written.tabs[0].documentTab.documentStyle!.marginTop = pt(60)
  assert.throws(() => verifyWrite(written, plan.proof), /Phần khung/)
})

test('Page setup ignores unchanged settings and rejects invalid or repeated tab settings', () => {
  const snapshot = fixture()
  const page = { ...pageSetupOf(documentLayoutFor(snapshot.tabs[0])), path: '/0' }
  const unchanged = prepareWrite(snapshot, [], new Map(), checkedPageChanges([page], snapshot))
  assert.deepEqual(unchanged.requests, [])
  assert.equal(unchanged.proof.pageWrites, undefined)
  assert.throws(() => checkedPageChanges([page, page], snapshot), /Thiết lập trang/)
  assert.throws(() => checkedPageChanges([{ ...page, marginLeftPt: width }], snapshot), /Thiết lập trang/)
  snapshot.tabs[0].documentTab.documentStyle!.documentFormat = { documentMode: 'PAGELESS' }
  assert.equal(documentLayoutFor(snapshot.tabs[0])?.widthPt, undefined)
  assert.throws(() => checkedPageChanges([page], snapshot), /Thiết lập trang/)
})
