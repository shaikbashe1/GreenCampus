import { Check, Copy } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button } from '../ui/index.js'

// Read-only text with a Copy button. Browsers only allow copying on https or localhost,
// so over a plain address the text is selected and the person copies it by hand.
export function CopyField({ label, hint, value }) {
  const id = useId()
  const input = useRef(null)
  const [state, setState] = useState('idle')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setState('copied')
    } catch {
      input.current.focus()
      input.current.select()
      setState('selected')
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input
          ref={input}
          id={id}
          readOnly
          value={value}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onFocus={(event) => event.target.select()}
          className="min-h-11 w-full min-w-0 rounded-lg border border-line-strong bg-sunken px-3 text-base text-ink"
        />
        <Button variant="secondary" icon={state === 'copied' ? Check : Copy} onClick={copy} className="shrink-0">
          {state === 'copied' ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted">
        {state === 'selected' ? 'The link is selected. Press Ctrl+C, or hold it and choose Copy.' : ''}
      </p>
    </div>
  )
}
