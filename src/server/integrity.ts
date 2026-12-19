import { createHash } from 'node:crypto'
import { allTabs, ordered } from '../core/docs.ts'
import type { Range, Snapshot, Structure } from '../core/docs.ts'

const volatile = new Set(['contentUri', 'namedRangeId'])
const dictionaryKinds = new Map([
  ['lists', 'list'], ['inlineObjects', 'inline'], ['positionedObjects', 'positioned'],
  ['headers', 'header'], ['footers', 'footer'], ['footnotes', 'footnote'],
])
const referenceKinds = new Map([
  ['listId', 'list'], ['inlineObjectId', 'inline'], ['positionedObjectId', 'positioned'],
  ['positionedObjectIds', 'positioned'], ['footnoteId', 'footnote'],
  ['headerId', 'header'], ['footerId', 'footer'], ['headingId', 'heading'], ['bookmarkId', 'bookmark'],
  ['defaultHeaderId', 'header'], ['firstPageHeaderId', 'header'], ['evenPageHeaderId', 'header'],
  ['defaultFooterId', 'footer'], ['firstPageFooterId', 'footer'], ['evenPageFooterId', 'footer'],
  ['segmentId', 'segment'],
])

export function canonicalDocument(doc: Snapshot, { ignoreUnusedLists = false } = {}) {
  const tabs = allTabs(doc.tabs)
  const tabPaths = new Map(tabs.map(({ tab, path }) => [tab.tabProperties.tabId, path]))
  return tabs.map(({ tab, path }) => {
    const refs = new Map<string, Map<string, string>>()
    function reference(kind: string, id: string) {
      const known = refs.get(kind) ?? new Map<string, string>()
      refs.set(kind, known)
      if (!known.has(id)) known.set(id, kind + '-' + known.size)
      return known.get(id)!
    }
    function visit(value: unknown): unknown {
      if (Array.isArray(value)) return value.map(visit)
      if (!value || typeof value !== 'object') return value
      const result: Record<string, unknown> = {}
      const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b, 'en'))
      for (const [key, item] of entries) {
        if (volatile.has(key) || dictionaryKinds.has(key)) continue
        const kind = referenceKinds.get(key)
        const objectKind = key === 'objectId' && typeof item === 'string' ?
          (['inline', 'positioned'].find(type => refs.get(type)?.has(item)) ?? 'object') : undefined
        result[key] = key === 'tabId' && typeof item === 'string' ? tabPaths.get(item) ?? item :
          objectKind ? reference(objectKind, String(item)) :
          kind && typeof item === 'string' && item ? reference(kind, item) :
          kind && Array.isArray(item) ? item.map(id => reference(kind, id)) : visit(item)
      }
      // A copied tab may omit unused list definitions. Visit the other dictionaries first so list
      // references in headers, footers and footnotes also count before filtering definitions.
      const dictionaries = ignoreUnusedLists
        ? entries.toSorted(([a], [b]) => Number(a === 'lists') - Number(b === 'lists')) : entries
      for (const [key, item] of dictionaries) {
        const kind = dictionaryKinds.get(key)
        if (!kind) continue
        const objects = Object.entries(item)
        const known = refs.get(kind)
        const referenced = objects.filter(([id]) => known?.has(id))
        const usedListsOnly = ignoreUnusedLists && key === 'lists'
        if (usedListsOnly && !referenced.length) continue
        const others = usedListsOnly ? [] : objects.filter(([id]) => !known?.has(id))
        result[key] = [
          ...referenced.map(([id, object]) => [reference(kind, id), visit(object)])
            .sort(([a], [b]) => String(a).localeCompare(String(b), 'en')),
          ...others.map(([, object]) => visit(object))
            .sort((a, b) => ordered(a).localeCompare(ordered(b), 'en')),
        ]
      }
      return result
    }
    return { path, title: tab.tabProperties.title, contents: visit(tab.documentTab) }
  })
}

export function fingerprint(doc: Snapshot) {
  return createHash('sha256').update(ordered(canonicalDocument(doc))).digest('hex')
}

export function copyFingerprint(doc: Snapshot) {
  return createHash('sha256').update(ordered(canonicalDocument(doc, { ignoreUnusedLists: true }))).digest('hex')
}

export function frameFingerprint(doc: Snapshot, ranges: Range[], inheritTextStyles = false) {
  const rawTabs = allTabs(doc.tabs)
  const frame = canonicalDocument(doc).map((tab, index) => {
    const { tabProperties: { tabId }, documentTab } = rawTabs[index].tab
    const namedStyles = new Map(documentTab.namedStyles?.styles?.map(style => [style.namedStyleType, style.textStyle]))
    const tabRanges = ranges.filter(range => range.tabId === tabId)
    const approved = tabRanges.filter(range => range.startIndex < range.endIndex)
    function trim(value: unknown, mainBody: boolean, inherited?: Record<string, unknown>): unknown {
      if (Array.isArray(value)) {
        const result: unknown[] = []
        for (const item of value) {
          const last = result.at(-1)
          if (mainBody && item?.textRun && typeof item.textRun.content === 'string') {
            const { startIndex: start, endIndex: end, textRun: run } = item
            let remaining = run.content
            for (const range of approved.toReversed()) {
              if (start >= range.endIndex || end <= range.startIndex) continue
              remaining = remaining.slice(0, Math.max(0, range.startIndex - start)) +
                remaining.slice(Math.min(end, range.endIndex) - start)
            }
            if (!remaining) continue
            const textRun = { ...run, content: '' }
            if (inherited) textRun.textStyle = { ...inherited, ...run.textStyle }
            const properties = trim({ ...item, textRun }, mainBody)
            if (last && typeof last === 'object' && 'properties' in last &&
                'text' in last && ordered(last.properties) === ordered(properties)) {
              last.text = String(last.text) + remaining
            } else result.push({ properties, text: remaining })
          } else result.push(trim(item, mainBody, inherited))
        }
        return result
      }
      if (!value || typeof value !== 'object') return value
      return Object.fromEntries(Object.entries(value)
        .filter(([key]) => !['namedRanges', 'startIndex', 'endIndex'].includes(key))
        .map(([key, item]) => {
          if (inheritTextStyles && mainBody && key === 'paragraph') {
            const paragraph = item as NonNullable<Structure['paragraph']>
            const start = paragraph.elements[0]?.startIndex
            const end = paragraph.elements.at(-1)?.endIndex
            if (start != null && end != null && tabRanges.some(range =>
              (start < range.endIndex || start === range.startIndex) && end > range.startIndex)) {
              return [key, trim(item, mainBody, {
                ...namedStyles.get('NORMAL_TEXT'),
                ...namedStyles.get(paragraph.paragraphStyle?.namedStyleType),
              })]
            }
          }
          return [key, trim(item, mainBody || key === 'body', inherited)]
        }))
    }
    return trim(tab, false)
  })
  return createHash('sha256').update(ordered(frame)).digest('hex')
}
