import { FieldHelp } from './field-help.tsx'
import type { FocusEvent } from 'react'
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

function selectValue(event: FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget
  requestAnimationFrame(() => { if (document.activeElement === input) input.select() })
}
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
    <div className="settings-grid">
      <FieldHelp label={tr('Tên trường', 'Field name')}
      help={tr("Tên hiển thị khi nhập dữ liệu và xem trước, ví dụ Khách hàng.",
        "The name shown when entering values and reviewing changes, such as Customer.")}><input value={field.name}
      maxLength={80} onFocus={selectValue} onChange={event => update({ name: event.target.value })}/></FieldHelp>
      <FieldHelp label={tr('Kiểu dữ liệu', 'Data type')} help={tr(...typeHelp[field.type])}><select value={field.type} onChange={event => update({
        type: event.target.value as FieldType, source: { kind: 'manual' }, currency: undefined,
        decimals: undefined, dateFormat: undefined, grouping: undefined,
      })}>{typeOptions.map(([value, vi, en]) => <option key={value} value={value}>{tr(vi, en)}</option>)}</select></FieldHelp>
    </div>
    <FieldHelp check label={tr('Bắt buộc', 'Required')}
      help={tr("Bật để yêu cầu có giá trị trước khi xem trước. Tắt để cho phép giữ nội dung hoặc xuất trống.",
        "Turn on to require a value before previewing. Turn off to allow keeping the current content or exporting a blank.")}><input type="checkbox" checked={field.required} onChange={event => update({ required: event.target.checked })}/></FieldHelp>
    <FieldHelp label={tr('Nguồn giá trị', 'Value source')}
      help={tr("Chọn cách LENEP lấy giá trị, chẳng hạn nhập tay, dùng trường khác hoặc tính theo công thức.",
        "Choose how LENEP gets the value, such as manual entry, another field or a formula.")}><select value={source.kind} onChange={event => changeKind(event.target.value as Kind)}>
      {kinds[field.type].map(kind => <option key={kind} value={kind}>{tr(sources[kind][0], sources[kind][1])}</option>)}
    </select></FieldHelp>
    {(source.kind === 'reference' || source.kind === 'words' || source.kind === 'dateAdd') &&
      <FieldHelp label={tr('Trường nguồn', 'Source field')}
        help={tr("Chọn trường mà quy tắc hiện tại sẽ lấy dữ liệu từ đó.",
          "Choose the field that supplies the value for this rule.")}><select value={source.fieldId} onChange={event => update({ source: { ...source, fieldId: event.target.value } })}>
        <option value="">{tr('Chọn trường', 'Select a field')}</option>
        {matches(source.kind).map(other => <option key={other.id} value={other.id}>{other.name} ({other.code})</option>)}
      </select></FieldHelp>}
    {source.kind === 'formula' && <>
      <FieldHelp label={tr('Biểu thức', 'Expression')}
        help={tr("Viết phép tính bằng mã trường, số và hàm. Ví dụ ROUND(net + tax, 2).",
          "Write a calculation using field codes, numbers and functions, such as ROUND(net + tax, 2).")}><input value={source.expression} maxLength={512} placeholder="ROUND(net + tax, 2)"
        onChange={event => update({ source: { ...source, expression: event.target.value } })}/></FieldHelp>
      <div className="settings-grid">
        <FieldHelp label={tr('Chèn mã trường', 'Insert a field')}
          help={tr("Thêm mã của một trường số vào cuối biểu thức.",
            "Append the code of a numeric field to the expression.")}><select value="" onChange={event => update({
          source: { ...source, expression: source.expression + event.target.value },
        })}><option value="">{tr('Chèn trường', 'Insert field')}</option>
          {others.filter(isNumber).map(other => <option value={other.code} key={other.id}>{other.name} ({other.code})</option>)}</select></FieldHelp>
        <FieldHelp label={tr('Chèn hàm', 'Insert a function')}
          help={tr("Thêm tên hàm và dấu mở ngoặc vào biểu thức. Điền đối số và đóng ngoặc sau đó.",
            "Append a function and its opening parenthesis. Then enter the arguments and close the parenthesis.")}><select value="" onChange={event => update({
          source: { ...source, expression: source.expression + event.target.value + '(' },
        })}><option value="">{tr('Chèn hàm', 'Insert function')}</option>
        {['SQRT', 'QUOTIENT', 'MOD', 'ROUND', 'FLOOR', 'CEIL', 'ABS'].map(fn => <option key={fn}>{fn}</option>)}</select></FieldHelp>
      </div>
    </>}
    {source.kind === 'dateAdd' && <div className="settings-grid">
      <FieldHelp label={tr('Số lượng', 'Amount')}
        help={tr("Số đơn vị cộng vào ngày nguồn. Dùng số âm để lùi ngày.",
          "How many units to add to the source date. Use a negative number to go backward.")}><input type="number" min="-100000" max="100000" value={source.amount}
        onChange={event => update({ source: { ...source, amount: Number(event.target.value) } })}/></FieldHelp>
      <FieldHelp label={tr('Đơn vị', 'Unit')}
        help={tr("Chọn số lượng được tính theo ngày, tháng hay năm.",
          "Choose whether the amount is measured in days, months or years.")}><select value={source.unit} onChange={event => update({
        source: { ...source, unit: event.target.value as typeof source.unit },
      })}><option value="day">{tr('Ngày', 'Days')}</option><option value="month">{tr('Tháng', 'Months')}</option>
        <option value="year">{tr('Năm', 'Years')}</option></select></FieldHelp></div>}
    {source.kind === 'words' && <>
      <div className="settings-grid">
        <FieldHelp label={tr('Ngôn ngữ đọc', 'Spoken language')}
          help={tr("Chọn ngôn ngữ của phần số được viết thành chữ.",
            "Choose the language used to spell out the number.")}><select value={source.language} onChange={event => update({ source: {
          ...source, language: event.target.value as Language,
        } })}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></FieldHelp>
        <FieldHelp label={tr('Đọc theo', 'Read as')}
          help={tr("Đọc như số thông thường hoặc kèm đơn vị tiền tệ. Tiền tệ phải khớp với trường nguồn.",
            "Read as a plain number or an amount in words. The currency must match the source field.")}><select value={source.currency ?? ''} onChange={event => update({ source: {
          ...source, currency: (event.target.value || undefined) as typeof source.currency,
        } })}><option value="">{tr('Số thường', 'Number')}</option><option value="VND">VND</option><option value="USD">USD</option></select></FieldHelp>
      </div>
      {source.language === 'vi' && <>
        <div className="settings-grid">
          <FieldHelp label={tr('Cách đọc hàng trăm', 'Hundreds wording')}
            help={tr("Chọn “linh” hoặc “lẻ”, ví dụ một trăm linh năm.",
              "Choose the Vietnamese wording linh or lẻ for a missing tens digit.")}><select value={source.remainder ?? 'linh'} onChange={event => update({ source: {
            ...source, remainder: event.target.value as typeof source.remainder,
          } })}><option>linh</option><option>lẻ</option></select></FieldHelp>
          <FieldHelp label={tr('Cách đọc hàng nghìn', 'Thousands wording')}
            help={tr("Chọn “nghìn” hoặc “ngàn” khi đọc số.",
              "Choose the Vietnamese word nghìn or ngàn for thousands.")}><select value={source.thousands ?? 'nghìn'} onChange={event => update({ source: {
            ...source, thousands: event.target.value as typeof source.thousands,
          } })}><option>nghìn</option><option>ngàn</option></select></FieldHelp>
          <FieldHelp label={tr('Cách đọc số bốn', 'Wording for four')}
            help={tr("Chọn “tư” hoặc “bốn” trong cách đọc như hai mươi tư.",
              "Choose tư or bốn for numbers such as twenty-four in Vietnamese.")}><select value={source.four ?? 'tư'} onChange={event => update({ source: {
            ...source, four: event.target.value as typeof source.four,
          } })}><option>tư</option><option>bốn</option></select></FieldHelp>
        </div>
        {source.currency && <FieldHelp check label={tr('Đọc “chẵn” nếu không có phần lẻ', 'Say “chẵn” for whole amounts')}
          help={tr("Thêm chữ “chẵn” sau số tiền tiếng Việt nếu kết quả không có đơn vị lẻ.",
            "Append “chẵn” to the Vietnamese amount in words when there are no fractional currency units.")}><input type="checkbox" checked={!!source.exact}
          onChange={event => update({ source: { ...source, exact: event.target.checked } })}/></FieldHelp>}
      </>}
      <FieldHelp check label={tr('Viết hoa chữ đầu', 'Capitalize first letter')}
        help={tr("Viết hoa ký tự đầu tiên của kết quả đọc số.",
          "Capitalize the first character of the amount in words.")}><input type="checkbox" checked={!!source.capitalize} onChange={event => update({
        source: { ...source, capitalize: event.target.checked },
      })}/></FieldHelp>
    </>}
    <details className="disclosure">
      <summary>{tr('Mã trường và định dạng', 'Field code and formatting')}</summary>
      <div className="disclosure-body">
        <FieldHelp label={tr('Mã trường', 'Field code')}
          help={tr("Mã duy nhất dùng để tham chiếu trong công thức, ví dụ customer hoặc net. Dùng chữ cái không dấu, số và dấu gạch dưới, bắt đầu bằng chữ hoặc dấu gạch dưới.",
            "A unique code for formulas, such as customer or net. Use letters, digits and underscores, starting with a letter or underscore.")}><input value={field.code}
            onFocus={selectValue} autoCapitalize="none" spellCheck={false} onChange={event => update({ code: event.target.value })}/></FieldHelp>
        {numeric && <>
          <div className="settings-grid">
            <FieldHelp label={tr('Định dạng số', 'Number format')}
              help={tr("Chọn dấu phân nhóm và dấu thập phân kiểu Việt hoặc Anh.",
                "Choose Vietnamese or English grouping and decimal separators.")}><select value={field.locale} onChange={event => update({ locale: event.target.value as Language })}>
              <option value="vi">1.500.000,50</option><option value="en">1,500,000.50</option></select></FieldHelp>
            <FieldHelp label={tr('Tiền tệ', 'Currency')}
              help={tr("Chọn cách làm tròn tiền tệ. VND dùng 0 chữ số lẻ và USD dùng 2.",
                "Choose currency rounding. VND uses zero decimal places and USD uses two.")}><select value={field.currency ?? ''} onChange={event => update({
              currency: (event.target.value || undefined) as FieldDraft['currency'],
            })}><option value="">{tr('Số thường', 'Number')}</option><option value="VND">VND</option><option value="USD">USD</option></select></FieldHelp>
          </div>
          {!field.currency && <FieldHelp label={tr('Số chữ số lẻ hiển thị', 'Displayed decimal places')}
            help={tr("Đặt số chữ số sau dấu thập phân. Để trống nếu muốn hiển thị giá trị theo độ chính xác hiện có.",
              "Set the number of digits after the decimal separator. Leave empty to display the existing precision.")}><input type="number" min="0" max="30"
            value={field.decimals ?? ''} onChange={event => update({ decimals: event.target.value === '' ? undefined : Number(event.target.value) })}/></FieldHelp>}
          <FieldHelp check label={tr('Phân nhóm hàng nghìn', 'Group thousands')}
            help={tr("Thêm dấu phân cách mỗi ba chữ số, ví dụ 1.500.000.",
              "Insert a separator every three digits, such as 1,500,000.")}><input type="checkbox" checked={field.grouping !== false} onChange={event => update({ grouping: event.target.checked })}/></FieldHelp>
        </>}
        {field.type === 'date' && <FieldHelp label={tr('Định dạng ngày', 'Date format')}
        help={tr("Chọn thứ tự ngày, tháng và năm trong tài liệu đầu ra.",
          "Choose the order of day, month and year in the output.")}><select value={field.dateFormat ?? 'iso'}
        onChange={event => update({ dateFormat: event.target.value as FieldDraft['dateFormat'] })}>
        <option value="iso">YYYY-MM-DD</option><option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option></select></FieldHelp>}
        <div className="settings-grid"><FieldHelp label={tr('Tiền tố', 'Prefix')}
        help={tr("Chữ hoặc ký hiệu đặt trước giá trị khi ghi vào tài liệu.",
          "Text or symbols placed before the value in the document.")}><input value={field.prefix} onChange={event => update({ prefix: event.target.value })}/></FieldHelp>
        <FieldHelp label={tr('Hậu tố', 'Suffix')}
          help={tr("Chữ hoặc ký hiệu đặt sau giá trị, ví dụ khoảng trắng và kg.",
            "Text or symbols placed after the value, such as a space followed by kg.")}><input value={field.suffix} onChange={event => update({ suffix: event.target.value })}/></FieldHelp></div>
      </div>
    </details>
  </fieldset>
}
