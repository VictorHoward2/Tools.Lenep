import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { dateInputFormats, formatDateInput } from './date-input-format.ts'
import type { DateInputOrder } from './date-input-format.ts'

export function DateValueInput({ id, name, calendarLabel, value, text, order, invalid, error, onText, onDate }: {
  id?: string
  name: string
  calendarLabel: string
  value: string
  text?: string
  order: DateInputOrder
  invalid: boolean
  error?: string
  onText: (text: string) => void
  onDate: (value: string) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [fallback, setFallback] = useState(false)

  function openCalendar() {
    const input = picker.current
    if (input?.showPicker) {
      try { input.showPicker(); return } catch { /* Use the native control directly when opening it by script fails. */ }
    }
    setFallback(true)
  }

  return <div className="date-value-input">
    <input id={id} type="text" aria-label={name} aria-invalid={invalid} aria-describedby={error && id ? `${id}-error` : undefined}
      value={text ?? formatDateInput(value, order)} placeholder={dateInputFormats[order]} autoComplete="off"
      onChange={event => onText(event.target.value)} />
    <button className="button subtle date-picker-button" type="button" aria-label={calendarLabel} onClick={openCalendar}>
      <CalendarDays size={17} aria-hidden="true" />
    </button>
    <input className={fallback ? 'date-picker-fallback' : 'date-picker-source'} ref={picker} type="date" min="0001-01-01" max="9999-12-31"
      value={value} aria-label={calendarLabel} aria-hidden={!fallback} tabIndex={fallback ? undefined : -1}
      onChange={event => { onDate(event.target.value); setFallback(false) }} />
    {error && <span className="field-error" id={id && `${id}-error`}>{error}</span>}
  </div>
}
