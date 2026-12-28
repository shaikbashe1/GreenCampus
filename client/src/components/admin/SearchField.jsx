import { Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

// Waits for a pause in typing before it searches, and follows the address bar when that changes.
export function SearchField({ label, value, onChange, placeholder, className = '' }) {
  const id = useId()
  const [text, setText] = useState(value)
  const sent = useRef(value)

  useEffect(() => {
    if (value === sent.current) return
    sent.current = value
    setText(value)
  }, [value])

  useEffect(() => {
    const next = text.trim()
    if (next === sent.current) return undefined
    const timer = setTimeout(() => {
      sent.current = next
      onChange(next)
    }, 300)
    return () => clearTimeout(timer)
  }, [text, onChange])

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="relative">
        <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type="search"
          value={text}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          className="min-h-11 w-full rounded-lg border border-line-strong bg-surface py-2 pr-3 pl-10 text-base text-ink placeholder:text-muted"
        />
      </div>
    </div>
  )
}
