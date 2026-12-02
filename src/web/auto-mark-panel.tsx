import { useState } from 'react'
import type { FieldDraft, FieldType } from '../core/fields.ts'
import type { Suggestion } from './auto-mark.ts'
import type { Translate } from './field-editor.tsx'
import { typeOptions } from './field-editor.tsx'

export type MarkChoice = { suggestion: Suggestion; fieldId: string; name: string; type: FieldType; dateFormat?: 'dmy' | 'mdy'; locale?: 'vi' | 'en' }

function needsFormat(choice: MarkChoice) {
  return (!choice.fieldId || choice.fieldId === 'group') &&
    (choice.suggestion.ambiguity === 'date' && choice.type === 'date' && !choice.dateFormat ||
      choice.suggestion.ambiguity === 'number' && (choice.type === 'int' || choice.type === 'float') && !choice.locale)
}

export function AutoMarkPanel({ suggestions, fields, remaining, busy, tr, apply, close, locate, adjust }: {
  suggestions: Suggestion[]; fields: FieldDraft[]; remaining: number; busy: boolean; tr: Translate
  apply: (choices: MarkChoice[]) => void; close: () => void; locate: (suggestion: Suggestion) => void
  adjust: (suggestion: Suggestion) => void
}) {
  const [checked, setChecked] = useState<string[]>([])
  const [choices, setChoices] = useState<Record<string, MarkChoice>>({})
  const [expanded, setExpanded] = useState('')
  const id = (suggestion: Suggestion) => String(suggestion.range.startIndex)
  const chosen = checked.map(key => choices[key] ?? choice(suggestions.find(item => id(item) === key)!))
  const pendingFormat = chosen.some(needsFormat)
  function choice(suggestion: Suggestion): MarkChoice {
    return { suggestion, fieldId: suggestion.fieldId ?? (suggestion.group ? 'group' : ''), name: suggestion.name, type: suggestion.data.type }
  }
  return <section className="auto-mark stack">
    {!suggestions.length && <p className="muted">{tr('Chưa tìm thấy phần chữ phù hợp trong tab này.', 'No text to suggest in this tab.')}</p>}
    {[false, true].map(review => {
      const group = suggestions.filter(item => item.review === review)
      if (!group.length) return null
      return <section key={String(review)} className="auto-mark-group">
        <div className="auto-mark-group-head">
          <h3>{review ? tr('Cần kiểm tra', 'Needs review') : tr('Có thể thêm', 'Ready to add')}</h3>
          {!review && <button type="button" className="link-button" onClick={() =>
            setChecked(current => [...new Set([...current, ...group.map(id)])])}>{tr('Chọn tất cả', 'Select all')}</button>}
        </div>
          {group.map(item => {
            const key = id(item), selected = choices[key] ?? choice(item)
            const included = checked.includes(key)
            const label = fields.find(field => field.id === selected.fieldId)?.name ?? selected.name
            function update(patch: Partial<MarkChoice>) {
              setChoices(current => ({ ...current, [key]: { ...selected, ...patch } }))
            }
            return <div key={key} className="auto-mark-result">
              <div className="auto-mark-row">
                <label className="match-choice" title={item.context}><input type="checkbox" checked={included}
                  onChange={event => {
                    const include = event.target.checked
                    setChecked(current => include ? [...current, key] : current.filter(value => value !== key))
                    if (include && needsFormat(selected)) setExpanded(key)
                  }}/>
                  <span><strong>{item.text}</strong>{label !== item.text && <small>{label}</small>}</span></label>
                <button type="button" className="link-button" aria-expanded={expanded === key}
                  aria-label={expanded === key
                    ? tr(`Thu gọn gợi ý "${label}" (${item.text})`, `Collapse suggestion "${label}" (${item.text})`)
                    : tr(`Chỉnh gợi ý "${label}" (${item.text})`, `Edit suggestion "${label}" (${item.text})`)}
                  aria-controls={'mark-suggestion-' + key} onClick={() => setExpanded(expanded === key ? '' : key)}>
                  {expanded === key ? tr('Thu gọn', 'Collapse') : tr('Chỉnh', 'Edit')}</button>
              </div>
              <div id={'mark-suggestion-' + key} className="auto-mark-settings" hidden={expanded !== key}>
                <p className="muted">{item.context}</p>
                <div className="auth-actions">
                  <button type="button" className="link-button" onClick={() => locate(item)}>{tr('Tới vị trí', 'Go to occurrence')}</button>
                  <button type="button" className="link-button" onClick={() => adjust(item)}>{tr('Đổi phần chữ', 'Change selected text')}</button>
                </div>
                <label>{tr('Dùng trường', 'Use field')}<select value={selected.fieldId} onChange={event => update({ fieldId: event.target.value })}>
                  <option value="">{tr('Tạo trường mới', 'Create a new field')}</option>
                  {item.group && <option value="group">{tr('Dùng chung cho các vị trí giống nhau', 'Share across matching locations')}</option>}
                  {fields.map(field => <option key={field.id} value={field.id}>{field.name}</option>)}
                </select></label>
                {(!selected.fieldId || selected.fieldId === 'group') && <div className="settings-grid mark-basics">
                  <label>{tr('Tên trường', 'Field name')}<input maxLength={80} value={selected.name}
                    onChange={event => update({ name: event.target.value })}/></label>
                  <label>{tr('Loại dữ liệu', 'Data type')}<select value={selected.type} onChange={event => update({ type: event.target.value as FieldType })}>
                    {typeOptions.map(([type, vi, en]) => <option key={type} value={type}>{tr(vi, en)}</option>)}
                  </select></label>
                  {selected.type === 'date' && <label>{tr('Cách đọc ngày', 'Date order')}<select value={selected.dateFormat ?? ''}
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
            </div>
          })}
      </section>
    })}
    {pendingFormat && <p className="muted" role="status">{tr('Chọn cách đọc ngày hoặc số cho các vị trí đang chọn.', 'Confirm the date or number format for the selected locations.')}</p>}
    {chosen.length > remaining && <p className="muted" role="status">{tr(`Có thể thêm tối đa ${remaining} vị trí.`, `You can add up to ${remaining} locations.`)}</p>}
    <div className="auto-mark-bar stack">
      {!!suggestions.length && (
        <small className="muted" role="status">
          {chosen.length
            ? tr(`Đã chọn ${chosen.length} vị trí`, `${chosen.length} locations selected`)
            : tr('Chọn các vị trí bên trên để thêm vào mẫu.', 'Select suggested locations above to add.')}
        </small>
      )}
      <div className="auth-actions selection-actions">
        {!!suggestions.length && <button type="button" className="button primary" disabled={busy || pendingFormat || !chosen.length || chosen.length > remaining}
          onClick={() => apply(chosen)}>{chosen.length ? tr(`Thêm ${chosen.length} vị trí`, `Add ${chosen.length} locations`) :
            tr('Thêm vị trí đã chọn', 'Add selected locations')}</button>}
        <button type="button" className="button subtle" onClick={close}>{tr('Đóng', 'Close')}</button>
      </div>
    </div>
  </section>
}
