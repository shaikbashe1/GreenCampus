import { Link, useSearchParams } from 'react-router'

// The URL values each quick view replaces. Everything else, such as category, stays as chosen.
const VIEW_KEYS = ['status', 'overdue', 'view', 'page', 'issue']
const VIEWS = [
  { key: 'open', label: 'Open', values: { status: 'open' } },
  { key: 'pending', label: 'Pending', values: { status: 'pending' } },
  { key: 'in_progress', label: 'In Progress', values: { status: 'in_progress' } },
  { key: 'resolved', label: 'Resolved', values: { status: 'resolved' } },
  { key: 'overdue', label: 'Overdue', values: { overdue: '1' } },
  { key: 'all', label: 'All', values: { view: 'all' } },
]

export function currentView(params) {
  const status = params.get('status')
  // Overdue issues are always open, so both spellings mean the same view.
  if (params.get('overdue') === '1') return !status || status === 'open' ? 'overdue' : null
  if (!status) return 'all'
  return VIEWS.some((view) => view.key === status) ? status : null
}

export function QueueViews() {
  const [params] = useSearchParams()
  const active = currentView(params)
  const hrefFor = (values) => {
    const next = new URLSearchParams(params)
    VIEW_KEYS.forEach((key) => next.delete(key))
    Object.entries(values).forEach(([key, value]) => next.set(key, value))
    return `?${next}`
  }
  return (
    <nav aria-label="Queue views" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 border-b border-line">
        {VIEWS.map(({ key, label, values }) => (
          <li key={key}>
            <Link
              to={hrefFor(values)}
              aria-current={active === key ? 'page' : undefined}
              className={`-mb-px inline-flex min-h-11 items-center border-b-3 px-3 whitespace-nowrap ${
                active === key ? 'border-leaf font-bold text-brand' : 'border-transparent font-medium text-muted hover:text-ink'
              }`}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
