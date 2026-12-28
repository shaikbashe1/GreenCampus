import { CircleCheck, CircleX, Clock, MailX } from 'lucide-react'

const STATES = {
  sent: { label: 'Sent', icon: CircleCheck, tone: 'text-ink' },
  queued: { label: 'Waiting', icon: Clock, tone: 'text-pending' },
  failed: { label: 'Failed', icon: CircleX, tone: 'text-urgent' },
  not_sent: { label: 'Not sent', icon: MailX, tone: 'text-muted' },
}

export const EMAIL_STATE_OPTIONS = Object.entries(STATES).map(([value, { label }]) => ({ value, label }))

export function EmailState({ state }) {
  const { label, icon: Icon, tone } = STATES[state]
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${tone}`}>
      <Icon size={18} aria-hidden="true" />
      {label}
    </span>
  )
}
