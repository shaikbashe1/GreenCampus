import { Ban, CircleCheck, CircleX, Clock } from 'lucide-react'

const STATES = {
  active: { label: 'Active', icon: CircleCheck, tone: 'text-ink' },
  pending_approval: { label: 'Waiting for approval', icon: Clock, tone: 'text-pending' },
  rejected: { label: 'Not approved', icon: CircleX, tone: 'text-ink' },
  deactivated: { label: 'Deactivated', icon: Ban, tone: 'text-muted' },
}

export const ACCOUNT_STATE_OPTIONS = Object.entries(STATES).map(([value, { label }]) => ({ value, label }))

export function AccountState({ status }) {
  const { label, icon: Icon, tone } = STATES[status]
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${tone}`}>
      <Icon size={18} aria-hidden="true" />
      {label}
    </span>
  )
}
