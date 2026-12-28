import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ScrollText } from 'lucide-react'
import { useCallback } from 'react'
import { SearchField } from '../../components/admin/SearchField.jsx'
import { auditWords } from '../../components/admin/auditWords.js'
import { useUrlFilters } from '../../components/admin/useUrlFilters.js'
import { Button, EmptyState, ErrorState, PageHeader, Pagination, SkeletonList } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { formatDateTime } from '../../lib/format.js'

export default function Audit() {
  const { filters, page, set, setPage, clear, active } = useUrlFilters(['q'])
  const search = useCallback((q) => set({ q }), [set])
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin', 'audit', filters, page],
    queryFn: () => api('/admin/audit', { query: { ...filters, page } }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="Audit log">A record of approvals, HOD changes, deletions and moved issues, newest first.</PageHeader>
      <SearchField
        className="mb-6 max-w-md"
        label="Search the log"
        placeholder="Name, department or issue ID"
        value={filters.q}
        onChange={search}
      />

      {isPending ? (
        <SkeletonList rows={6} className="h-14" label="Loading the audit log" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title={active ? 'Nothing in the log matches' : 'Nothing recorded yet'}
          action={
            active ? (
              <Button variant="secondary" onClick={clear}>
                Show the whole log
              </Button>
            ) : null
          }
        >
          {active ? 'Try a name, a department code or an issue ID such as GC-0001.' : 'The first approval or HOD change will appear here.'}
        </EmptyState>
      ) : (
        <>
          <ol className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.items.map((entry) => (
              <li key={entry.id} className="grid gap-x-4 px-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <time dateTime={entry.createdAt} className="text-sm leading-6 text-muted">
                  {formatDateTime(entry.createdAt)}
                </time>
                <div className="min-w-0 break-words">
                  <p>
                    <b>{entry.actorName ?? 'System'}</b> {auditWords(entry.action)} <b>{entry.target}</b>
                  </p>
                  {entry.note ? <p className="text-sm text-muted">{entry.note}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun="record" />
        </>
      )}
    </>
  )
}
