import { supportsRangeStyle } from '../core/docs.ts'
import type { Block, Range } from '../core/docs.ts'

export type Match = { block: Block; range: Range; before: string; text: string; after: string }

const wordCharacter = /[\p{L}\p{M}\p{N}_]/u
const graphemes = new Intl.Segmenter('vi', { granularity: 'grapheme' })
const words = new Intl.Segmenter('vi', { granularity: 'word' })

export function blockText(block: Block) {
  return block.runs.map(run => run.text).join('').replace(/\n$/, '')
}

export function overlaps(a: Range, b: Range) {
  return a.tabId === b.tabId && a.startIndex < b.endIndex && a.endIndex > b.startIndex
}

export function markTokens(block: Block) {
  return Array.from(words.segment(blockText(block))).filter(part => part.segment.trim())
}

export function inspectMark(block: Block, range: Range) {
  const text = blockText(block)
  const start = range.startIndex - block.start
  const end = range.endIndex - block.start
  if (!block.selectable || block.tabId !== range.tabId || start < 0 || end > text.length || start >= end) return
  const parts = graphemes.segment(text)
  if (parts.containing(start)?.index !== start || (end !== text.length && parts.containing(end)?.index !== end)) return
  const runs = block.runs.filter(run => run.start < range.endIndex && run.end > range.startIndex)
  if (!supportsRangeStyle(runs) || !text.slice(start, end).trim()) return
  return { text: text.slice(start, end), before: text.slice(0, start), after: text.slice(end) }
}

export function matchingMarks(blocks: Block[], text: string, occupied: Range[]): Match[] {
  if (!text.trim()) return []
  const startsWithWord = wordCharacter.test(Array.from(text)[0])
  const endsWithWord = wordCharacter.test(Array.from(text).at(-1)!)
  const startsWithDigit = /^\p{N}/u.test(text)
  const endsWithDigit = /\p{N}$/u.test(text)
  const matches: Match[] = []
  for (const block of blocks) {
    if (!block.selectable) continue
    const source = blockText(block)
    let start = source.indexOf(text)
    if (start === -1) continue
    const parts = graphemes.segment(source)
    while (start !== -1) {
      const end = start + text.length
      const range = { tabId: block.tabId, startIndex: block.start + start, endIndex: block.start + end }
      const before = parts.containing(start - 1)?.segment ?? ''
      const after = parts.containing(end)?.segment ?? ''
      const partialNumber = (startsWithDigit && /(?:[+−-]|\d[.,/:])$/.test(source.slice(Math.max(0, start - 2), start))) ||
        (endsWithDigit && /^[.,/:-]\d/.test(source.slice(end, end + 2)))
      const available = parts.containing(start)?.index === start && (end === source.length || parts.containing(end)?.index === end) &&
        !partialNumber && !(startsWithWord && wordCharacter.test(before)) && !(endsWithWord && wordCharacter.test(after)) &&
        !occupied.some(other => overlaps(range, other)) &&
        supportsRangeStyle(block.runs.filter(run => run.start < range.endIndex && run.end > range.startIndex))
      if (available) {
        matches.push({ block, range, text,
          before: (start > 32 ? '…' : '') + source.slice(Math.max(0, start - 32), start),
          after: source.slice(end, end + 32) + (end + 32 < source.length ? '…' : '') })
      }
      start = source.indexOf(text, available ? end : start + 1)
    }
  }
  return matches
}
