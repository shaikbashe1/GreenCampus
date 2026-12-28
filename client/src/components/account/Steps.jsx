import { Check } from 'lucide-react'

// Two numbered steps. The number becomes a tick once the step is done.
export function Steps({ labels, current }) {
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2" aria-label="Sign-up steps">
      {labels.map((label, index) => {
        const number = index + 1
        const done = number < current
        const active = number === current
        return (
          <li key={label} aria-current={active ? 'step' : undefined} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true" className="mr-1 h-px w-6 bg-line-strong" /> : null}
            <span
              aria-hidden="true"
              className={`tabular inline-flex size-7 items-center justify-center rounded-full text-sm font-bold ${
                active || done ? 'bg-leaf text-on-leaf' : 'border border-line-strong text-muted'
              }`}
            >
              {done ? <Check size={16} strokeWidth={3} /> : number}
            </span>
            <span className={active ? 'font-semibold' : 'text-muted'}>
              <span className="sr-only">
                Step {number} of {labels.length}
                {done ? ', done' : ''}:{' '}
              </span>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
