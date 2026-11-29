import { createHash } from 'node:crypto'
import { allTabs, ordered } from '../core/docs.ts'
import type { Snapshot } from '../core/docs.ts'

const volatile = new Set(['contentUri', 'namedRangeId', 'tabId'])
const dictionaryKinds = new Map([
  ['lists', 'list'], ['inlineObjects', 'inline'], ['positionedObjects', 'positioned'],
  ['headers', 'header'], ['footers', 'footer'], ['footnotes', 'footnote'],
])
const referenceKinds = new Map([
  ['listId', 'list'], ['inlineObjectId', 'inline'], ['positionedObjectId', 'positioned'],
  ['positionedObjectIds', 'positioned'], ['footnoteId', 'footnote'],
  ['defaultHeaderId', 'header'], ['firstPageHeaderId', 'header'], ['evenPageHeaderId', 'header'],
  ['defaultFooterId', 'footer'], ['firstPageFooterId', 'footer'], ['evenPageFooterId', 'footer'],
  ['segmentId', 'segment'],
])

export function canonicalDocument(doc: Snapshot) {
  return allTabs(doc.tabs).map(({ tab, path }) => {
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
        result[key] = kind && typeof item === 'string' && item ? reference(kind, item) :
          kind && Array.isArray(item) ? item.map(id => reference(kind, id)) : visit(item)
      }
      for (const [key, item] of entries) {
        const kind = dictionaryKinds.get(key)
        if (!kind) continue
        const objects = Object.entries(item)
        const known = refs.get(kind)
        const referenced = objects.filter(([id]) => known?.has(id))
        const others = objects.filter(([id]) => !known?.has(id))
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
