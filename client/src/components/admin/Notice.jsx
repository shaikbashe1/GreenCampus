import { Info, TriangleAlert } from 'lucide-react'

// A short message inside a page. Use `urgent` only when something will not work until it is fixed.
export function Notice({ title, children, urgent = false, className = '' }) {
  const Icon = urgent ? TriangleAlert : Info
  return (
    <div
      className={`flex items-start gap-3 rounded-lg px-4 py-3 ${urgent ? 'bg-pending-tint text-pending' : 'border border-line bg-leaf-tint text-ink'} ${className}`}
    >
      <Icon size={22} aria-hidden="true" className={`mt-0.5 shrink-0 ${urgent ? '' : 'text-brand'}`} />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="max-w-prose">{children}</div>
      </div>
    </div>
  )
}
