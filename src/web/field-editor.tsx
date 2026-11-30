import { FieldHelp } from './field-help.tsx'
import type { FocusEvent } from 'react'
import type { FieldDraft, FieldType } from '../core/fields.ts'
import type { Language } from '../core/words.ts'

export type Translate = (vi: string, en: string) => string
export const typeOptions: Array<[FieldType, string, string]> = [
  ['string', 'Văn bản', 'Text'], ['int', 'Số nguyên', 'Whole number'], ['float', 'Số có phần lẻ', 'Decimal'], ['date', 'Ngày', 'Date'],
]
const sources = {
  manual: ['Nhập tay', 'Type a value'],
  reference: ['Lấy từ trường khác', 'Use another field'],
  formula: ['Tính theo công thức', 'Calculate with a formula'],
  increment: ['Tăng thêm 1', 'Increase by 1'],
  today: ['Ngày hiện tại', 'Use today’s date'],
  dateAdd: ['Tính từ một ngày khác', 'Calculate from another date'],
  words: ['Viết số thành chữ', 'Spell out a number'],
} as const
type Kind = keyof typeof sources
const kinds: Record<FieldType, Kind[]> = {
  string: ['manual', 'reference', 'words'], int: ['manual', 'reference', 'formula', 'increment'],
  float: ['manual', 'reference', 'formula'], date: ['manual', 'reference', 'today', 'dateAdd'],
}
const isNumber = (field: FieldDraft) => field.type === 'int' || field.type === 'float'
const formulaFunctions = [
  {
    name: 'SQRT', syntax: 'SQRT(x)', title: ['Căn bậc hai', 'Square root'],
    note: ['x phải từ 0 trở lên.', 'x must be zero or positive.'], example: 'SQRT(81) = 9',
  },
  {
    name: 'QUOTIENT', syntax: 'QUOTIENT(a, b)', title: ['Chia lấy phần nguyên', 'Integer quotient'],
    note: ['Chia a cho b rồi bỏ phần lẻ. b phải khác 0.', 'Divide a by b and discard the fractional part. b must be nonzero.'],
    example: 'QUOTIENT(-7, 3) = -2',
  },
  {
    name: 'MOD', syntax: 'MOD(a, b)', title: ['Chia lấy phần dư', 'Remainder'],
    note: ['Lấy phần dư khi chia a cho b. b phải khác 0. Phần dư khác 0 có cùng dấu với a.',
      'Return the remainder of a divided by a nonzero b. A nonzero remainder has the same sign as a.'],
    example: 'MOD(-7, 3) = -1',
  },
  {
    name: 'ROUND', syntax: 'ROUND(x, n)', title: ['Làm tròn', 'Round'],
    note: ['n là số chữ số sau dấu thập phân. Bỏ n để làm tròn đến số nguyên. Dùng n âm để làm tròn đến hàng chục, hàng trăm… Giá trị ở đúng giữa được làm tròn ra xa 0.',
      'n is the number of decimal places. Omit n to round to a whole number. Use a negative n to round to tens, hundreds, and so on. Midpoints round away from zero.'],
    example: 'ROUND(12.345, 2) = 12.35',
  },
  {
    name: 'FLOOR', syntax: 'FLOOR(x)', title: ['Làm tròn xuống', 'Round down'],
    note: ['Lấy số nguyên lớn nhất nhỏ hơn hoặc bằng x.', 'Return the largest integer less than or equal to x.'],
    example: 'FLOOR(-2.3) = -3',
  },
  {
    name: 'CEIL', syntax: 'CEIL(x)', title: ['Làm tròn lên', 'Round up'],
    note: ['Lấy số nguyên nhỏ nhất lớn hơn hoặc bằng x.', 'Return the smallest integer greater than or equal to x.'],
    example: 'CEIL(-2.3) = -2',
  },
  {
    name: 'ABS', syntax: 'ABS(x)', title: ['Giá trị tuyệt đối', 'Absolute value'],
    note: ['Lấy khoảng cách từ x đến 0.', 'Return the distance from x to zero.'], example: 'ABS(-7) = 7',
  },
] as const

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
  return <div className="field-settings" role="group" aria-label={tr('Thiết lập trường đang chọn', 'Selected field settings')}>
    <div className="settings-grid mark-basics">
      <label>{tr('Tên trường', 'Field name')}<input value={field.name} maxLength={80} onFocus={selectValue}
        onChange={event => update({ name: event.target.value })}/></label>
      <label>{tr('Loại dữ liệu', 'Data type')}<select value={field.type} onChange={event => update({
          type: event.target.value as FieldType, source: { kind: 'manual' }, currency: undefined,
          decimals: undefined, dateFormat: undefined, grouping: undefined,
        })}>{typeOptions.map(([value, vi, en]) => <option key={value} value={value}>{tr(vi, en)}</option>)}</select></label>
    </div>
    <label className="mark-required"><input type="checkbox" checked={field.required}
      onChange={event => update({ required: event.target.checked })}/>{tr('Bắt buộc', 'Required')}</label>
    <details className="disclosure mark-disclosure">
      <summary>{tr('Cách điền', 'How to fill')} <small>{sourceLabel(field, tr)}</small></summary>
      <div className="disclosure-body">
        <FieldHelp label={tr('Điền bằng', 'Fill with')}
          help={tr("Chọn cách LENEP lấy giá trị, chẳng hạn nhập tay, dùng trường khác hoặc tính theo công thức.",
            "Choose how LENEP gets the value, such as manual entry, another field or a formula.")}><select value={source.kind} onChange={event => changeKind(event.target.value as Kind)}>
          {kinds[field.type].map(kind => <option key={kind} value={kind}>{tr(sources[kind][0], sources[kind][1])}</option>)}
        </select></FieldHelp>
        {(source.kind === 'reference' || source.kind === 'words' || source.kind === 'dateAdd') &&
          <FieldHelp label={tr('Lấy dữ liệu từ', 'Get data from')}
            help={tr("Chọn trường mà quy tắc hiện tại sẽ lấy dữ liệu từ đó.",
              "Choose the field that supplies the value for this rule.")}><select value={source.fieldId} onChange={event => update({ source: { ...source, fieldId: event.target.value } })}>
            <option value="">{tr('Chọn trường', 'Select a field')}</option>
            {matches(source.kind).map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
          </select></FieldHelp>}
        {source.kind === 'formula' && <>
          <FieldHelp label={tr('Công thức', 'Formula')}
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
            {formulaFunctions.map(fn => <option key={fn.name} value={fn.name}>{fn.name} · {tr(fn.title[0], fn.title[1])}</option>)}</select></FieldHelp>
          </div>
          <details className="disclosure mark-disclosure formula-help">
            <summary>{tr('Cách dùng các hàm', 'Function reference')}</summary>
            <div className="disclosure-body">
              <p className="muted">{tr('Dùng dấu chấm cho số thập phân và dấu phẩy để ngăn cách đối số.',
                'Use a decimal point for decimals and commas to separate arguments.')}</p>
              <dl>{formulaFunctions.map(fn => <div key={fn.name}>
                <dt><code>{fn.syntax}</code> · {tr(fn.title[0], fn.title[1])}</dt>
                <dd>{tr(fn.note[0], fn.note[1])} <code className="formula-example">{fn.example}</code></dd>
              </div>)}</dl>
            </div>
          </details>
        </>}
        {source.kind === 'dateAdd' && <div className="settings-grid">
          <FieldHelp label={tr('Số ngày, tháng hoặc năm', 'Days, months or years')}
            help={tr("Số đơn vị cộng vào ngày nguồn. Dùng số âm để lùi ngày.",
              "How many units to add to the source date. Use a negative number to go backward.")}><input type="number" min="-100000" max="100000" value={source.amount}
            onChange={event => update({ source: { ...source, amount: Number(event.target.value) } })}/></FieldHelp>
          <FieldHelp label={tr('Tính theo', 'Count in')}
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
      </div>
    </details>
    <details className="disclosure mark-disclosure">
      <summary>{tr('Định dạng và mã trường', 'Formatting and field code')}</summary>
      <div className="disclosure-body">
        {numeric && <>
          <div className="settings-grid">
            <FieldHelp label={tr('Cách viết số', 'Number format')}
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
          <FieldHelp check label={tr('Tách hàng nghìn', 'Group thousands')}
            help={tr("Thêm dấu phân cách mỗi ba chữ số, ví dụ 1.500.000.",
              "Insert a separator every three digits, such as 1,500,000.")}><input type="checkbox" checked={field.grouping !== false} onChange={event => update({ grouping: event.target.checked })}/></FieldHelp>
        </>}
        {field.type === 'date' && <FieldHelp label={tr('Định dạng ngày', 'Date format')}
        help={tr("Chọn thứ tự ngày, tháng và năm trong tài liệu đầu ra.",
          "Choose the order of day, month and year in the output.")}><select value={field.dateFormat ?? 'iso'}
        onChange={event => update({ dateFormat: event.target.value as FieldDraft['dateFormat'] })}>
        <option value="iso">YYYY-MM-DD</option><option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option></select></FieldHelp>}
        <div className="settings-grid"><FieldHelp label={tr('Chữ đứng trước', 'Text before')}
        help={tr("Chữ hoặc ký hiệu đặt trước giá trị khi ghi vào tài liệu.",
          "Text or symbols placed before the value in the document.")}><input value={field.prefix} onChange={event => update({ prefix: event.target.value })}/></FieldHelp>
        <FieldHelp label={tr('Chữ đứng sau', 'Text after')}
          help={tr("Chữ hoặc ký hiệu đặt sau giá trị, ví dụ khoảng trắng và kg.",
            "Text or symbols placed after the value, such as a space followed by kg.")}><input value={field.suffix} onChange={event => update({ suffix: event.target.value })}/></FieldHelp></div>
        <FieldHelp label={tr('Mã trường', 'Field code')}
          help={tr("Mã dùng trong công thức hoặc tên bản sao khi xuất lô, ví dụ customer hoặc net. Dùng chữ cái không dấu, số và dấu gạch dưới.",
            "The code used in formulas or batch file names, such as customer or net. Use letters, digits and underscores.")}><input value={field.code}
            onFocus={selectValue} autoCapitalize="none" spellCheck={false} onChange={event => update({ code: event.target.value })}/></FieldHelp>
      </div>
    </details>
  </div>
}
