import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { useState } from 'react'
import { EmailDialog } from '../../components/admin/EmailDialog.jsx'
import { EMAIL_STATE_OPTIONS, EmailState } from '../../components/admin/EmailState.jsx'
import { Notice } from '../../components/admin/Notice.jsx'
import { useUrlFilters } from '../../components/admin/useUrlFilters.js'
import { Button, EmptyState, ErrorState, PageHeader, Pagination, SelectField, SkeletonList } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { formatDateTime } from '../../lib/format.js'

export default function Outbox() {
  const { filters, page, set, setPage, clear, active } = useUrlFilters(['state'])
  const [openId, setOpenId] = useState(null)
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin', 'outbox', filters, page],
    queryFn: () => api('/admin/outbox', { query: { ...filters, page } }),
    placeholderData: keepPreviousData,
    // Checks again while something is on its way out.
    refetchInterval: (query) => (query.state.data?.items.some((email) => email.state === 'queued') ? 3000 : false),
  })

  return (
    <>
      <PageHeader title="Email outbox">Every email is saved here, so nothing is lost when sending fails.</PageHeader>

      {data && !data.smtpReady ? (
        <Notice className="mb-6" title="Email sending is off">
          Emails are saved here instead of being sent. To switch sending on, fill in SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS in the .env
          file, then restart the server.
        </Notice>
      ) : null}

      <SelectField
        className="mb-6 max-w-xs"
        label="Show"
        placeholder="All emails"
        options={EMAIL_STATE_OPTIONS}
        value={filters.state}
        onChange={(event) => set({ state: event.target.value })}
      />

      {isPending ? (
        <SkeletonList rows={6} className="h-16" label="Loading emails" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Mail}
          title={active ? 'No emails in this state' : 'No emails yet'}
          action={
            active ? (
              <Button variant="secondary" onClick={clear}>
                Show all emails
              </Button>
            ) : null
          }
        >
          {active ? 'Choose another state to see the rest.' : 'Approvals, new issues and fixes write emails. They will appear here.'}
        </EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.items.map((email) => (
              <li key={email.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(email.id)}
                  className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-sunken lg:grid-cols-[8rem_minmax(0,1.6fr)_minmax(0,1fr)_9rem]"
                >
                  <EmailState state={email.state} />
                  <span className="font-semibold break-words">{email.subject}</span>
                  <span className="break-all text-muted">{email.to}</span>
                  <span className="text-sm text-muted">{formatDateTime(email.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun="email" />
        </>
      )}

      <EmailDialog id={openId} onClose={() => setOpenId(null)} />
    </>
  )
}
