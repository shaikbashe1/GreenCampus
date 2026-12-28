import { useQuery } from '@tanstack/react-query'
import { ImageOff, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api.js'
import { plural, timeAgo } from '../lib/format.js'
import { ButtonLink, CategoryLabel, ErrorState, OverdueBadge, SeverityBadge, Skeleton, StatusBadge } from './ui/index.js'

const TABS = [
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
]

function Entry({ issue, order }) {
  return (
    <li className="map-entry" style={{ animationDelay: `${Math.min(order, 8) * 45}ms` }}>
      <Link to={`/issues/${issue.code}`} className="flex gap-3 rounded-xl border border-line p-2 hover:bg-sunken">
        {issue.photo ? (
          <img src={issue.photo} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-sunken text-muted">
            <ImageOff size={20} aria-hidden="true" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <CategoryLabel category={issue.category} className="text-sm font-semibold" />
          <span className="line-clamp-2 text-sm">{issue.description}</span>
          <span className="text-sm text-muted">
            {[issue.location?.label, timeAgo(issue.createdAt)].filter(Boolean).join(' · ')}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={issue.status} />
            {issue.severity === 'high' ? <SeverityBadge severity="high" /> : null}
            {issue.overdue ? <OverdueBadge /> : null}
          </span>
        </span>
      </Link>
    </li>
  )
}

function Issues({ block, status }) {
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issues', 'map', block, status],
    queryFn: () => api(`/issues?block=${encodeURIComponent(block)}&status=${status}&limit=50`),
  })
  if (isPending) return <Skeleton className="h-24 w-full shrink-0" />
  if (error) return <ErrorState error={error} onRetry={refetch} />
  if (!data.items.length) {
    return (
      <p className="py-4 text-center text-muted">
        {status === 'open' ? 'Nothing open here. Report a problem if you see one.' : 'Nothing has been resolved here yet.'}
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-2">
      {data.items.map((issue, order) => (
        <Entry key={issue.id} issue={issue} order={order} />
      ))}
    </ul>
  )
}

// The card that opens from a pin. A sheet from the bottom on phones, a side panel over the map on wider screens.
export function BlockPopup({ block, listHref, onRight, onClose }) {
  const [status, setStatus] = useState('open')
  const closeRef = useRef(null)
  const signedIn = Boolean(listHref)

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      role="dialog"
      aria-label={`Issues at ${block.block}`}
      className={`map-popup fixed inset-x-0 bottom-0 z-50 flex max-h-[75vh] flex-col rounded-t-2xl border border-line bg-surface shadow-2xl md:absolute md:inset-y-3 md:bottom-3 md:z-20 md:max-h-none md:w-96 md:rounded-2xl ${onRight ? 'md:left-auto md:right-3' : 'md:left-3 md:right-auto'}`}
    >
      <div className="flex items-start gap-3 border-b border-line p-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{block.block}</h3>
          <p className="text-sm text-muted">
            {block.open ? plural(block.open, 'open issue') : 'Nothing open'}
            {block.high ? ' · needs attention' : ''}
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-sunken"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {signedIn ? (
        <div className="flex gap-2 px-3 pt-3">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={status === tab.id}
              onClick={() => setStatus(tab.id)}
              className={`min-h-11 flex-1 rounded-lg font-semibold ${status === tab.id ? 'bg-leaf text-on-leaf' : 'bg-sunken text-muted'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {signedIn ? (
          <Issues block={block.block} status={status} />
        ) : (
          <p className="py-4 text-center text-muted">Sign in to see the issues reported here.</p>
        )}
      </div>

      <div className="flex gap-2 border-t border-line p-3">
        {signedIn ? (
          <>
            <ButtonLink to="/report" icon={Plus} className="flex-1">
              Report here
            </ButtonLink>
            <ButtonLink to={listHref} variant="secondary" className="flex-1">
              View all
            </ButtonLink>
          </>
        ) : (
          <ButtonLink to="/login" className="flex-1">
            Sign in
          </ButtonLink>
        )}
      </div>
    </div>
  )
}
