import { CircleAlert, RotateCcw } from 'lucide-react'
import { Button } from './Button.jsx'

export const Skeleton = ({ className = 'h-4 w-full', ...props }) => (
  <span
    aria-hidden="true"
    className={`block animate-[gc-pulse_1.6s_ease-in-out_infinite] rounded-md bg-sunken ${className}`}
    {...props}
  />
)

// Placeholder rows for a list that is still loading.
export function SkeletonList({ rows = 4, className = 'h-24', label = 'Loading' }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={`w-full ${className}`} />
      ))}
    </div>
  )
}

// Always say what to do next: pass `action` as a Button or ButtonLink whenever there is something to do.
export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong px-5 py-8">
      {Icon ? <Icon size={28} className="text-brand" aria-hidden="true" /> : null}
      <div className="flex flex-col gap-1">
        <h2 className="text-lg">{title}</h2>
        {children ? <div className="max-w-prose text-muted">{children}</div> : null}
      </div>
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry, title = 'This did not load' }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-urgent bg-surface px-5 py-6">
      <div className="flex items-start gap-2">
        <CircleAlert size={22} className="mt-0.5 shrink-0 text-urgent" aria-hidden="true" />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-muted">{error?.message ?? 'Something went wrong. Try again in a moment.'}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" icon={RotateCcw} onClick={() => onRetry()}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}
