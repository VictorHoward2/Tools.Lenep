import { useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { Block, Range } from '../core/docs.ts'
import type { Translate } from './field-editor.tsx'
import { blockText, markTokens, matchingMarks } from './mark-selection.ts'
import type { Match } from './mark-selection.ts'

export function MatchText({ match, limit }: { match: Pick<Match, 'before' | 'text' | 'after'>; limit?: number }) {
  const before = limit && match.before.length > limit ? '…' + match.before.slice(-limit) : match.before
  const after = limit && match.after.length > limit ? match.after.slice(0, limit) + '…' : match.after
  return <span className="match-context">{before}<mark>{match.text}</mark>{after}</span>
}

export function MarkSearch({ blocks, occupied, tr, choose }: {
  blocks: Block[]; occupied: Range[]; tr: Translate; choose: (match: Match) => boolean;
}) {
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [visible, setVisible] = useState(12)
  const search = useRef<HTMLDetailsElement>(null)
  const matches = useMemo(() => matchingMarks(blocks, submitted, occupied), [blocks, submitted, occupied])
  const unsupported = !!submitted && !matches.length && blocks.some(block =>
    !block.selectable && blockText(block).includes(submitted))
  return <details className="disclosure mark-search" ref={search}>
    <summary><Search size={16}/>{tr('Tìm chữ', 'Find text')}</summary>
    <div className="disclosure-body">
      <form className="mark-search-form" onSubmit={event => {
        event.preventDefault()
        setVisible(12)
        setSubmitted(query.trim())
      }}>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={tr('Nội dung cần tìm trong tab này', 'Text to find in this tab')}
          placeholder={tr('Nhập hoặc dán nội dung', 'Enter or paste text')}
          enterKeyHint="search" autoCapitalize="none" spellCheck={false}/>
        <button className="button subtle" disabled={!query.trim()}><Search size={16}/>{tr('Tìm', 'Find')}</button>
      </form>
      {submitted && <p className="muted" role="status">{matches.length
        ? tr(`Có ${matches.length} vị trí khớp trong tab này.`, `${matches.length} matches in this tab.`)
        : unsupported
          ? tr('Tìm thấy chữ trong vùng chưa hỗ trợ đánh dấu, chẳng hạn ô gộp hoặc bảng lồng.',
            'Text found in an area that cannot be marked, such as a merged cell or nested table.')
          : tr('Không có vị trí phù hợp chưa đánh dấu. Kiểm tra dấu và chữ hoa, chữ thường.',
            'No matching unmarked locations. Check capitalization and accents.')}</p>}
      {!!matches.length && <ul className="mark-matches">
        {matches.slice(0, visible).map(match => <li key={match.range.startIndex}>
          <button className="button subtle" type="button" onClick={() => {
            if (!choose(match)) return
            if (search.current) search.current.open = false
            setQuery(''); setSubmitted('')
          }}><MatchText match={match}/></button>
        </li>)}
      </ul>}
      {visible < matches.length && <button type="button" className="button subtle" onClick={() => setVisible(visible + 12)}>
        {tr('Hiện thêm kết quả', 'Show more matches')}
      </button>}
    </div>
  </details>
}

export function TapMark({ block, tr, choose, back }: {
  block: Block; tr: Translate; choose: (range: Range) => void; back: () => void;
}) {
  const [first, setFirst] = useState<number>()
  const [last, setLast] = useState<number>()
  const words = useMemo(() => markTokens(block), [block])
  const start = first === undefined ? undefined : words[Math.min(first, last ?? first)]
  const end = first === undefined ? undefined : words[Math.max(first, last ?? first)]
  const selected = start && end ? blockText(block).slice(start.index, end.index + end.segment.length) : ''
  return <div className="add-field">
    <p className="muted">{tr('Chạm từ đầu và từ cuối. Với một từ, chỉ cần chạm từ đó.',
      'Tap the first and last words. For a single word, tap it once.')}</p>
    <div className="mark-words" role="group" aria-label={tr('Chọn các từ trong đoạn', 'Choose words in the paragraph')}>
      {words.map(({ index, segment }, position) => <button className="button subtle" type="button" key={index}
        aria-pressed={!!start && !!end && index >= start.index && index <= end.index} onClick={() => {
          if (first === undefined || last !== undefined) { setFirst(position); setLast(undefined) }
          else setLast(position)
        }}>{segment}</button>)}
    </div>
    {selected && <div className="selection-summary" role="status"><strong>{selected}</strong></div>}
    <div className="auth-actions selection-actions">
      <button className="button primary" type="button" disabled={!start || !end} onClick={() => {
        if (start && end) choose({
          tabId: block.tabId, startIndex: block.start + start.index, endIndex: block.start + end.index + end.segment.length,
        })
      }}>{tr('Dùng phần đã chọn', 'Use selected text')}</button>
      <button className="button subtle" type="button" onClick={back}>{tr('Chọn đoạn khác', 'Pick another paragraph')}</button>
    </div>
  </div>
}
