import { cloneElement, useEffect, useId, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'

export function FieldHelp({ label, help, children, check = false }: {
  label: string; help: string; children: ReactElement<{ id?: string }>; check?: boolean
}) {
  const id = useId()
  const control = cloneElement(children, { id })
  return <div className={'help-field' + (check ? ' help-check' : '')}>
    {check && control}
    <div className="help-field-label"><label htmlFor={id}>{label}</label><HelpButton label={label} help={help}/></div>
    {!check && control}
  </div>
}

function HelpButton({ label, help }: { label: string; help: string }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [mode, setMode] = useState<'closed' | 'hover' | 'pinned'>('closed')
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const clear = () => window.clearTimeout(timer.current)

  function locate() {
    const button = trigger.current?.getBoundingClientRect()
    if (!button) return
    const width = Math.min(288, window.innerWidth - 24)
    const height = popup.current?.offsetHeight ?? 96
    const left = button.left - width - 6
    const right = button.right + 6
    const side = left >= 12 ? left : right + width <= window.innerWidth - 12 ? right : undefined
    if (side !== undefined) {
      setPosition({ left: side, top: Math.max(12, Math.min(button.top, window.innerHeight - height - 12)) })
      return
    }
    const preferred = button.bottom + 6 + height <= window.innerHeight - 12 ? button.bottom + 6 : button.top - height - 6
    setPosition({
      left: Math.max(12, Math.min(button.left, window.innerWidth - width - 12)),
      top: Math.max(12, preferred),
    })
  }

  const visible = mode !== 'closed'
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!visible) return
    locate()
    function dismiss(event: PointerEvent) {
      if (!(event.target instanceof Node) || trigger.current?.contains(event.target) || popup.current?.contains(event.target)) return
      setMode('closed')
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { window.clearTimeout(timer.current); setMode('closed') }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    window.addEventListener('scroll', locate, true)
    window.addEventListener('resize', locate)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('scroll', locate, true)
      window.removeEventListener('resize', locate)
    }
  }, [visible, help])

  function showSoon() {
    clear()
    if (mode !== 'closed') return
    timer.current = window.setTimeout(() => { locate(); setMode('hover') }, 350)
  }
  function hideSoon() {
    clear()
    if (mode !== 'hover') return
    timer.current = window.setTimeout(() => setMode('closed'), 140)
  }

  return <>
    <button ref={trigger} className="field-help-trigger" type="button" aria-label={label}
      aria-expanded={visible} aria-describedby={visible ? id : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') showSoon() }}
      onPointerLeave={hideSoon} onFocus={showSoon} onBlur={hideSoon}
      onKeyDown={event => { if (event.key === 'Escape') { clear(); setMode('closed') } }}
      onClick={() => { clear(); locate(); setMode(mode === 'pinned' ? 'closed' : 'pinned') }}>
      <Info aria-hidden="true" size={16}/>
    </button>
    {visible && createPortal(<span ref={popup} id={id} role="tooltip" className="field-help-popup" data-mode={mode}
      style={position} onPointerEnter={clear} onPointerLeave={hideSoon}>{help}</span>, document.body)}
  </>
}
