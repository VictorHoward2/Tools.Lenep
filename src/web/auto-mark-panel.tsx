import { useState } from 'react'
import type { FieldDraft, FieldType } from '../core/fields.ts'
import type { Suggestion } from './auto-mark.ts'
import type { Translate } from './field-editor.tsx'
import { typeOptions } from './field-editor.tsx'

export type MarkChoice = { suggestion: Suggestion; fieldId: string; name: string; type: FieldType; dateFormat?: 'dmy' | 'mdy'; locale?: 'vi' | 'en' }

export function AutoMarkPanel({ suggestions, fields, remaining, busy, tr, apply, close, locate, adjust }: {
  suggestions: Suggestion[]; fields: FieldDraft[]; remaining: number; busy: boolean; tr: Translate
  apply: (choices: MarkChoice[]) => void; close: () => void; locate: (suggestion: Suggestion) => void
  adjust: (suggestion: Suggestion) => void
}) {
  const [checked, setChecked] = useState<string[]>([])
  const [choices, setChoices] = useState<Record<string, MarkChoice>>({})
  const id = (suggestion: Suggestion) => String(suggestion.range.startIndex)
  const chosen = checked.map(key => choices[key] ?? choice(suggestions.find(item => id(item) === key)!))
  const pendingFormat = chosen.some(item => (!item.fieldId || item.fieldId === 'group') &&
    (item.suggestion.ambiguity === 'date' && item.type === 'date' && !item.dateFormat ||
      item.suggestion.ambiguity === 'number' && (item.type === 'int' || item.type === 'float') && !item.locale))
  function choice(suggestion: Suggestion): MarkChoice {
    return { suggestion, fieldId: suggestion.fieldId ?? (suggestion.group ? 'group' : ''), name: suggestion.name, type: suggestion.data.type }
  }
  const reasons = {
    label: tr('Nhãn và giá trị', 'Label and value'), placeholder: tr('Chỗ giữ chỗ', 'Placeholder'),
    table: tr('Ô bảng', 'Table cell'), prose: tr('Trong câu', 'In a sentence'),
  }
  return <section className="auto-mark stack">
    <div className="auth-actions">
      <strong>{tr('Gợi ý vùng đánh dấu', 'Suggested occurrences')}</strong>
      <button type="button" className="button subtle" onClick={close}>{tr('Đóng', 'Close')}</button>
    </div>
    <p className="muted">{tr(`Đã chọn ${checked.length}. Có thể thêm tối đa ${remaining} vị trí.`,
      `${checked.length} selected. Up to ${remaining} occurrences can be added.`)}</p>
    {!suggestions.length && <p>{tr('Chưa tìm thấy vùng phù hợp trong tab này.', 'No eligible regions found in this tab.')}</p>}
    {[false, true].map(review => {
      const group = suggestions.filter(item => item.review === review)
      if (!group.length) return null
      return <details key={String(review)} className="disclosure" open>
        <summary>{review ? tr('Cần xem lại', 'Review needed') : tr('Đề xuất', 'Suggested')} · {group.length}</summary>
        <div className="disclosure-body stack">
          {!review && <button type="button" className="button subtle" onClick={() =>
            setChecked(current => [...new Set([...current, ...group.map(id)])])}>{tr('Chọn nhóm đề xuất', 'Select suggested group')}</button>}
          {group.map(item => {
            const key = id(item), selected = choices[key] ?? choice(item)
            function update(patch: Partial<MarkChoice>) {
              setChoices(current => ({ ...current, [key]: { ...selected, ...patch } }))
            }
            return <div key={key} className="auto-mark-result stack">
              <label className="match-choice"><input type="checkbox" checked={checked.includes(key)}
                onChange={event => setChecked(current => event.target.checked ? [...current, key] : current.filter(value => value !== key))}/>
                <strong>{item.text}</strong></label>
              <small>{item.reasons.map(reason => reasons[reason]).join(' · ')} · {item.context}</small>
              <div className="auth-actions">
                <button type="button" className="link-button" onClick={() => locate(item)}>{tr('Tới vị trí', 'Go to occurrence')}</button>
                <button type="button" className="link-button" onClick={() => adjust(item)}>{tr('Chỉnh vùng', 'Adjust region')}</button>
              </div>
              <label>{tr('Liên kết trường', 'Field link')}<select value={selected.fieldId} onChange={event => update({ fieldId: event.target.value })}>
                <option value="">{tr('Tạo trường riêng', 'Create separate field')}</option>
                {item.group && <option value="group">{tr('Gộp các vùng cùng gợi ý', 'Group matching suggestions')}</option>}
                {fields.map(field => <option key={field.id} value={field.id}>{field.name} · {field.code}</option>)}
              </select></label>
              {(!selected.fieldId || selected.fieldId === 'group') && <div className="form-grid">
                <label>{tr('Tên trường', 'Field name')}<input maxLength={80} value={selected.name}
                  onChange={event => update({ name: event.target.value })}/></label>
                <label>{tr('Kiểu', 'Type')}<select value={selected.type} onChange={event => update({ type: event.target.value as FieldType })}>
                  {typeOptions.map(([type, vi, en]) => <option key={type} value={type}>{tr(vi, en)}</option>)}
                </select></label>
                {selected.type === 'date' && <label>{tr('Thứ tự ngày', 'Date order')}<select value={selected.dateFormat ?? ''}
                  onChange={event => update({ dateFormat: event.target.value as MarkChoice['dateFormat'] })}>
                  <option value="">{item.ambiguity === 'date' ? tr('Chọn thứ tự ngày', 'Choose date order') : tr('Theo gợi ý', 'Use suggestion')}</option>
                  <option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option>
                </select></label>}
                {item.ambiguity === 'number' && (selected.type === 'int' || selected.type === 'float') &&
                  <label>{tr('Định dạng số', 'Number format')}<select value={selected.locale ?? ''}
                    onChange={event => update({ locale: (event.target.value || undefined) as MarkChoice['locale'] })}>
                    <option value="">{tr('Chọn định dạng', 'Choose a format')}</option>
                    <option value="vi">VI · 1.250,50</option><option value="en">EN · 1,250.50</option>
                  </select></label>}
              </div>}
            </div>
          })}
        </div>
      </details>
    })}
    <button type="button" className="button primary" disabled={busy || pendingFormat || !chosen.length || chosen.length > remaining}
      onClick={() => apply(chosen)}>{tr('Thêm vùng đã chọn', 'Add selected occurrences')}</button>
  </section>
}
