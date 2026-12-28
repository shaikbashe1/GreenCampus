import { BadgeCheck, TimerOff, TriangleAlert } from 'lucide-react'
import { categoryOf, severityOf, statusOf } from '../../lib/constants.js'

const PILL = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold'

export function StatusBadge({ status }) {
  const { label, icon: Icon, tone } = statusOf(status)
  return (
    <span className={`${PILL} ${tone}`}>
      <Icon size={16} aria-hidden="true" />
      {label}
    </span>
  )
}

// Only high severity uses the urgent colour. Low and medium stay plain text.
export function SeverityBadge({ severity }) {
  const { label } = severityOf(severity)
  if (severity !== 'high') return <span className="whitespace-nowrap text-sm text-muted">{label} severity</span>
  return (
    <span className={`${PILL} bg-urgent-tint text-urgent`}>
      <TriangleAlert size={16} aria-hidden="true" />
      High severity
    </span>
  )
}

export const OverdueBadge = () => (
  <span className={`${PILL} bg-urgent-tint text-urgent`}>
    <TimerOff size={16} aria-hidden="true" />
    Overdue
  </span>
)

export const VerifiedTick = () => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-brand">
    <BadgeCheck size={18} aria-hidden="true" />
    Verified
  </span>
)

export const SampleTag = () => (
  <span className="inline-flex whitespace-nowrap rounded-md border border-line-strong px-1.5 text-sm text-muted">Sample</span>
)

export function CategoryLabel({ category, short = false, className = '' }) {
  const { label, short: shortLabel, icon: Icon } = categoryOf(category)
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <Icon size={18} className="shrink-0 text-brand" aria-hidden="true" />
      {short ? shortLabel : label}
    </span>
  )
}
