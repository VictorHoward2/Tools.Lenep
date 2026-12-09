import { z } from 'zod'
import { allTabs, documentLayoutFor, InputError } from '../core/docs.ts'
import type { Snapshot, Tab } from '../core/docs.ts'
import { marginKeys, pageMargins, pageSetupOf, samePageDimension, validPageSetup } from '../core/page-setup.ts'
import type { PageSetup } from '../core/page-setup.ts'

const schema = z.object({
  path: z.string(), widthPt: z.number(), heightPt: z.number(), backgroundColor: z.string(),
  marginTopPt: z.number(), marginBottomPt: z.number(), marginLeftPt: z.number(), marginRightPt: z.number(),
}).array()
export type PageChange = PageSetup & { path: string }
type Style = NonNullable<Tab['documentTab']['documentStyle']>
export type PageWrite = { page: PageChange; style: Style }

export function checkedPageChanges(input: unknown, snapshot: Snapshot) {
  const parsed = schema.safeParse(input ?? [])
  const tabs = new Map(allTabs(snapshot.tabs).map(({ tab, path }) => [path, tab]))
  if (!parsed.success || new Set(parsed.data.map(page => page.path)).size !== parsed.data.length ||
      parsed.data.some(page => !validPageSetup(page) || !tabs.has(page.path) || documentLayoutFor(tabs.get(page.path)!)?.pageless)) {
    throw new InputError('Thiết lập trang không hợp lệ. Hãy kiểm tra khổ giấy và lề.', 'Invalid page setup. Check the paper size and margins.')
  }
  return parsed.data.map(page => ({ ...page, backgroundColor: page.backgroundColor.toLowerCase() }))
}

export function pageWrites(snapshot: Snapshot, pages: PageChange[]) {
  const tabs = new Map(allTabs(snapshot.tabs).map(({ tab, path }) => [path, tab]))
  return pages.flatMap(page => {
    const tab = tabs.get(page.path)!
    const current = pageSetupOf(documentLayoutFor(tab))
    const style: Style = {}
    const pt = (magnitude: number) => ({ magnitude, unit: 'PT' })
    if (!samePageDimension(current.widthPt, page.widthPt) || !samePageDimension(current.heightPt, page.heightPt)) {
      const flipped = page.widthPt > page.heightPt
      style.pageSize = { width: pt(Math.min(page.widthPt, page.heightPt)), height: pt(Math.max(page.widthPt, page.heightPt)) }
      style.flipPageOrientation = flipped
    }
    for (const key of marginKeys) {
      if (Math.abs(current[key] - page[key]) > 0.001) style[pageMargins[key]] = pt(page[key])
    }
    if (current.backgroundColor !== page.backgroundColor) {
      const [red, green, blue] = [1, 3, 5].map(start => parseInt(page.backgroundColor.slice(start, start + 2), 16) / 255)
      style.background = { color: { color: { rgbColor: { red, green, blue } } } }
    }
    if (!Object.keys(style).length) return []
    const request = { updateDocumentStyle: { tabId: tab.tabProperties.tabId, documentStyle: style, fields: Object.keys(style).join(',') } }
    return [{ request, proof: { page, style } }]
  })
}

export function verifyPageWrites(snapshot: Snapshot, writes: PageWrite[]) {
  const tabs = new Map(allTabs(snapshot.tabs).map(({ tab, path }) => [path, tab]))
  for (const { page, style } of writes) {
    const tab = tabs.get(page.path)
    const actual = tab && documentLayoutFor(tab)
    const margins = marginKeys.filter(key => style[pageMargins[key]])
    if (!tab || !actual || actual.pageless ||
        (style.pageSize && (!samePageDimension(actual.widthPt, page.widthPt) || !samePageDimension(actual.heightPt, page.heightPt))) ||
        (style.background && pageSetupOf(actual).backgroundColor !== page.backgroundColor) ||
        margins.some(key => !samePageDimension(actual[key], page[key])) ||
        tab.documentTab.body.content.some(({ sectionBreak }) => margins.some(key => {
          const override = sectionBreak?.sectionStyle?.[pageMargins[key]]
          return override && !samePageDimension(override.magnitude, page[key])
        }))) {
      throw new InputError('Thiết lập trang sau khi lưu khác bản đã duyệt.', 'The saved page setup differs from the approved setup.')
    }
  }
}

export function maskPageWrites(snapshot: Snapshot, writes: PageWrite[]) {
  const changes = new Map(writes.map(write => [write.page.path, write.style]))
  function visit(tabs: Tab[], parent = ''): Tab[] {
    return tabs.map((tab, index) => {
      const path = `${parent}/${index}`
      const next = { ...tab, childTabs: tab.childTabs && visit(tab.childTabs, path) }
      const style = changes.get(path)
      if (!style) return next
      const documentStyle = { ...tab.documentTab.documentStyle }
      for (const key of Object.keys(style) as Array<keyof Style>) delete documentStyle[key]
      // Docs clears the affected section margins and can resize section columns as the usable width changes.
      const content = tab.documentTab.body.content.map(item => {
        const sectionStyle = item.sectionBreak?.sectionStyle
        if (!sectionStyle) return item
        const section = { ...sectionStyle }
        for (const key of marginKeys) if (style[pageMargins[key]]) delete section[pageMargins[key]]
        if ((style.marginLeft || style.marginRight || style.pageSize) && section.columnProperties) {
          section.columnProperties = section.columnProperties.map(({ width, ...column }) => column)
        }
        const { sectionStyle: _, ...sectionBreak } = item.sectionBreak!
        return { ...item, sectionBreak: Object.keys(section).length ? { ...sectionBreak, sectionStyle: section } : sectionBreak }
      })
      return { ...next, documentTab: { ...tab.documentTab, documentStyle, body: { ...tab.documentTab.body, content } } }
    })
  }
  return { ...snapshot, tabs: visit(snapshot.tabs) }
}
