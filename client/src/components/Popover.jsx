import { useEffect, useRef, useState } from 'react'

// A small panel attached to a button. Closes on Escape, on a click outside and when focus leaves.
// trigger: (props, open) => element. children: (close) => content.
export function Popover({ trigger, children, className = '' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => !ref.current?.contains(event.target) && setOpen(false)
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div
      ref={ref}
      className="relative"
      onBlur={(event) => event.relatedTarget && !ref.current.contains(event.relatedTarget) && setOpen(false)}
    >
      {trigger({ ref: buttonRef, 'aria-expanded': open, onClick: () => setOpen((value) => !value) }, open)}
      {open ? (
        <div className={`z-40 rounded-xl border border-line-strong bg-surface text-ink shadow-lg ${className}`}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  )
}
