import type { FieldDraft, FieldType } from '../core/fields.ts'
import type { Language } from '../core/words.ts'

export type Translate = (vi: string, en: string) => string
export const typeOptions: Array<[FieldType, string, string]> = [
  ['string', 'Văn bản', 'Text'], ['int', 'Số nguyên', 'Integer'], ['float', 'Số thập phân', 'Decimal'], ['date', 'Ngày', 'Date'],
]
const typeHelp: Record<FieldType, [string, string]> = {
  string: ['Dùng cho tên, mã và số điện thoại. Giữ số 0 ở đầu.', 'For names, codes and phone numbers. Keeps leading zeros.'],
  int: ['Dùng cho số không có phần lẻ, ví dụ 125.', 'For whole numbers, such as 125.'],
  float: ['Dùng cho số có phần lẻ, ví dụ 125,50.', 'For numbers with a fractional part, such as 125.50.'],
  date: ['Chọn định dạng khớp với ngày trong tài liệu.', 'Choose the date format used in the document.'],
}
const sources = {
  manual: ['Nhập thủ công', 'Manual entry'],
  reference: ['Tham chiếu trường', 'Reference a field'],
  formula: ['Công thức số', 'Numeric formula'],
  increment: ['Tự tăng +1', 'Increment +1'],
  today: ['Ngày hôm nay', 'Today'],
  dateAdd: ['Cộng ngày, tháng hoặc năm', 'Add days, months or years'],
  words: ['Đọc số thành chữ', 'Number to words'],
} as const
type Kind = keyof typeof sources
const kinds: Record<FieldType, Kind[]> = {
  string: ['manual', 'reference', 'words'], int: ['manual', 'reference', 'formula', 'increment'],
  float: ['manual', 'reference', 'formula'], date: ['manual', 'reference', 'today', 'dateAdd'],
}
const isNumber = (field: FieldDraft) => field.type === 'int' || field.type === 'float'
export function sourceLabel(field: FieldDraft, tr: Translate) {
  const [vi, en] = sources[field.source.kind]
  return tr(vi, en)
}

export function FieldEditor({ field, fields, onChange, tr }: {
  field: FieldDraft; fields: FieldDraft[]; onChange: (field: FieldDraft) => void; tr: Translate;
}) {
  const source = field.source
  const numeric = isNumber(field)
  const update = (patch: Partial<FieldDraft>) => onChange({ ...field, ...patch })
  const others = fields.filter(other => other.id !== field.id)
  const matches = (kind: Kind) => others.filter(other => kind === 'words' || numeric ?
    isNumber(other) : other.type === field.type)
  function changeKind(kind: Kind) {
    const id = matches(kind)[0]?.id ?? ''
    switch (kind) {
      case 'reference': return update({ source: { kind, fieldId: id } })
      case 'formula': return update({ source: { kind, expression: '' } })
      case 'words': return update({ source: { kind, fieldId: id, language: 'vi' } })
      case 'dateAdd': return update({ source: { kind, fieldId: id, amount: 12, unit: 'month' } })
      default: return update({ source: { kind } })
    }
  }
  return <fieldset className="field-settings">
    <legend>{tr('Quy tắc trường', 'Field rules')}</legend>
    <label>{tr('Tên trường', 'Field name')}<input value={field.name}
      maxLength={80} onChange={event => update({ name: event.target.value })}/></label>
    <div className="settings-grid">
      <label>{tr('Mã trường', 'Field code')}<input value={field.code} onChange={event => update({ code: event.target.value })}/></label>
      <label>{tr('Kiểu dữ liệu', 'Data type')}<select value={field.type} aria-describedby="field-type-help" onChange={event => update({
        type: event.target.value as FieldType, source: { kind: 'manual' }, currency: undefined,
        decimals: undefined, dateFormat: undefined, grouping: undefined,
      })}>{typeOptions.map(([value, vi, en]) => <option key={value} value={value}>{tr(vi, en)}</option>)}</select></label>
    </div>
    <p id="field-type-help" className="field-hint">{tr(...typeHelp[field.type])}</p>
    <label className="check"><input type="checkbox" checked={field.required} onChange={event => update({ required: event.target.checked })}/>
      {tr('Bắt buộc', 'Required')}</label>
    <label>{tr('Nguồn giá trị', 'Value source')}<select value={source.kind} onChange={event => changeKind(event.target.value as Kind)}>
      {kinds[field.type].map(kind => <option key={kind} value={kind}>{tr(sources[kind][0], sources[kind][1])}</option>)}
    </select></label>
    {source.kind === 'manual' && <p className="field-hint">
      {tr('Nhập giá trị mới ở bước Nhập dữ liệu.', 'Enter a new value in the Enter values step.')}
    </p>}
    {(source.kind === 'reference' || source.kind === 'words' || source.kind === 'dateAdd') &&
      <label>{tr('Trường nguồn', 'Source field')}<select value={source.fieldId} onChange={event => update({ source: { ...source, fieldId: event.target.value } })}>
        <option value="">{tr('Chọn trường', 'Select a field')}</option>
        {matches(source.kind).map(other => <option key={other.id} value={other.id}>{other.name} ({other.code})</option>)}
      </select></label>}
    {source.kind === 'formula' && <>
      <label>{tr('Biểu thức', 'Expression')}<input value={source.expression} maxLength={512} placeholder="ROUND(net + tax, 2)"
        onChange={event => update({ source: { ...source, expression: event.target.value } })}/></label>
      <div className="settings-grid">
        <select aria-label={tr('Chèn mã trường', 'Insert a field')} value="" onChange={event => update({
          source: { ...source, expression: source.expression + event.target.value },
        })}><option value="">{tr('Chèn trường', 'Insert field')}</option>
          {others.filter(isNumber).map(other => <option value={other.code} key={other.id}>{other.name} ({other.code})</option>)}</select>
        <select aria-label={tr('Chèn hàm', 'Insert a function')} value="" onChange={event => update({
          source: { ...source, expression: source.expression + event.target.value + '(' },
        })}><option value="">{tr('Chèn hàm', 'Insert function')}</option>
        {['SQRT', 'QUOTIENT', 'MOD', 'ROUND', 'FLOOR', 'CEIL', 'ABS'].map(fn => <option key={fn}>{fn}</option>)}</select>
      </div>
    </>}
    {source.kind === 'dateAdd' && <div className="settings-grid">
      <label>{tr('Số lượng', 'Amount')}<input type="number" min="-100000" max="100000" value={source.amount}
        onChange={event => update({ source: { ...source, amount: Number(event.target.value) } })}/></label>
      <label>{tr('Đơn vị', 'Unit')}<select value={source.unit} onChange={event => update({
        source: { ...source, unit: event.target.value as typeof source.unit },
      })}><option value="day">{tr('Ngày', 'Days')}</option><option value="month">{tr('Tháng', 'Months')}</option>
        <option value="year">{tr('Năm', 'Years')}</option></select></label></div>}
    {source.kind === 'words' && <>
      <div className="settings-grid">
        <label>{tr('Ngôn ngữ đọc', 'Spoken language')}<select value={source.language} onChange={event => update({ source: {
          ...source, language: event.target.value as Language,
        } })}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
        <label>{tr('Đọc theo', 'Read as')}<select value={source.currency ?? ''} onChange={event => update({ source: {
          ...source, currency: (event.target.value || undefined) as typeof source.currency,
        } })}><option value="">{tr('Số thường', 'Number')}</option><option value="VND">VND</option><option value="USD">USD</option></select></label>
      </div>
      {source.language === 'vi' && <>
        <div className="settings-grid">
          <select aria-label={tr('Cách đọc hàng trăm', 'Hundreds wording')} value={source.remainder ?? 'linh'} onChange={event => update({ source: {
            ...source, remainder: event.target.value as typeof source.remainder,
          } })}><option>linh</option><option>lẻ</option></select>
          <select aria-label={tr('Cách đọc hàng nghìn', 'Thousands wording')} value={source.thousands ?? 'nghìn'} onChange={event => update({ source: {
            ...source, thousands: event.target.value as typeof source.thousands,
          } })}><option>nghìn</option><option>ngàn</option></select>
          <select aria-label={tr('Cách đọc số bốn', 'Wording for four')} value={source.four ?? 'tư'} onChange={event => update({ source: {
            ...source, four: event.target.value as typeof source.four,
          } })}><option>tư</option><option>bốn</option></select>
        </div>
        {source.currency && <label className="check"><input type="checkbox" checked={!!source.exact}
          onChange={event => update({ source: { ...source, exact: event.target.checked } })}/>{tr('Đọc “chẵn” nếu không có phần lẻ', 'Say “chẵn” for whole amounts')}</label>}
      </>}
      <label className="check"><input type="checkbox" checked={!!source.capitalize} onChange={event => update({
        source: { ...source, capitalize: event.target.checked },
      })}/>{tr('Viết hoa chữ đầu', 'Capitalize first letter')}</label>
    </>}
    {numeric && <>
      <div className="settings-grid">
        <label>{tr('Định dạng số', 'Number format')}<select value={field.locale} onChange={event => update({ locale: event.target.value as Language })}>
          <option value="vi">1.500.000,50</option><option value="en">1,500,000.50</option></select></label>
        <label>{tr('Tiền tệ', 'Currency')}<select value={field.currency ?? ''} onChange={event => update({
          currency: (event.target.value || undefined) as FieldDraft['currency'],
        })}><option value="">{tr('Số thường', 'Number')}</option><option value="VND">VND</option><option value="USD">USD</option></select></label>
      </div>
      {!field.currency && <label>{tr('Số chữ số lẻ hiển thị', 'Displayed decimal places')}<input type="number" min="0" max="30"
        value={field.decimals ?? ''} onChange={event => update({ decimals: event.target.value === '' ? undefined : Number(event.target.value) })}/></label>}
      <label className="check"><input type="checkbox" checked={field.grouping !== false} onChange={event => update({ grouping: event.target.checked })}/>
        {tr('Phân nhóm hàng nghìn', 'Group thousands')}</label>
    </>}
    {field.type === 'date' && <label>{tr('Định dạng ngày', 'Date format')}<select value={field.dateFormat ?? 'iso'}
      onChange={event => update({ dateFormat: event.target.value as FieldDraft['dateFormat'] })}>
      <option value="iso">YYYY-MM-DD</option><option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option></select></label>}
    <div className="settings-grid"><label>{tr('Tiền tố', 'Prefix')}<input value={field.prefix} onChange={event => update({ prefix: event.target.value })}/></label>
      <label>{tr('Hậu tố', 'Suffix')}<input value={field.suffix} onChange={event => update({ suffix: event.target.value })}/></label></div>
  </fieldset>
}
