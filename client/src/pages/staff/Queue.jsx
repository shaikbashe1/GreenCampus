import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, Download, SearchX } from 'lucide-react'
import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { IssueFilters } from '../../components/issues/IssueFilters.jsx'
import { useIssueFilters } from '../../components/issues/useIssueFilters.js'
import { IssuePanel } from '../../components/staff/IssuePanel.jsx'
import { QueueRows, QueueTable } from '../../components/staff/QueueList.jsx'
import { QueueViews, currentView } from '../../components/staff/QueueViews.jsx'
import { useMediaQuery } from '../../components/staff/useMediaQuery.js'
import { Button, ButtonLink, EmptyState, ErrorState, PageHeader, Pagination, SkeletonList } from '../../components/ui/index.js'
import { api, toQuery } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'

const EMPTY = {
  open: ['No open issues. Nice work.', 'New reports appear here as soon as someone sends one, most urgent first.'],
  pending: ['Nothing is waiting to start', 'New reports appear here until you press Start work.'],
  in_progress: ['No work in progress', 'Issues appear here after you press Start work.'],
  resolved: ['Nothing resolved yet', 'Issues appear here after you mark them resolved with a photo of the fix.'],
  overdue: ['Nothing is overdue', 'Open issues appear here once they pass their due time.'],
  all: ['No reports yet', 'Reports from students and faculty will appear here.'],
}

// Changes some values in the address and keeps the rest. A blank value removes it.
function useAddress() {
  const [params, setParams] = useSearchParams()
  const change = useCallback(
    (patch, options) =>
      setParams((current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      }, options),
    [setParams],
  )
  return [params, change]
}

// The shared filters, adjusted for the queue. Status and overdue are chosen with the quick views, so they do
// not count as extra filters. Any change closes the open issue, because it may not match any more.
function useQueueFilters() {
  const state = useIssueFilters()
  const { set: setFilters, clear: clearFilters, filters } = state
  const set = useCallback(
    (patch) => {
      // Choosing "All statuses" has to be remembered, or the queue would go back to open issues.
      const view = 'status' in patch ? { view: patch.status ? '' : 'all' } : {}
      setFilters({ ...patch, ...view, issue: '' })
    },
    [setFilters],
  )
  const activeCount = state.activeCount - (filters.status ? 1 : 0) - (filters.overdue ? 1 : 0)
  return { ...state, set, clear: clearFilters, activeCount }
}

export default function Queue() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const wide = useMediaQuery('(min-width: 1100px)')
  const [params, changeAddress] = useAddress()
  const state = useQueueFilters()
  const selected = params.get('issue')
  const isAdmin = user.role === 'campus_admin'

  // Opening the queue without choosing anything shows the open work.
  const { status, overdue } = state.filters
  const showOpen = !status && !overdue && state.activeCount === 0 && !params.has('view')
  useEffect(() => {
    if (showOpen) changeAddress({ status: 'open' }, { replace: true })
  }, [showOpen, changeAddress])
  const query = showOpen ? { ...state.query, status: 'open' } : state.query

  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['issues', 'queue', query],
    queryFn: ({ signal }) => api('/issues', { query, signal }),
    placeholderData: keepPreviousData,
  })

  // On a wide screen, open the first issue. Its code goes in the address at once, so a new report arriving
  // at the top of the list can never swap the issue someone is working on.
  const first = wide && !selected && !isPlaceholderData ? data?.items[0]?.code : undefined
  useEffect(() => {
    if (first) changeAddress({ issue: first }, { replace: true })
  }, [first, changeAddress])

  const hrefFor = (issue) => {
    const next = new URLSearchParams(params)
    next.set('issue', issue.code)
    return `?${next}`
  }

  // Take a duplicate or spam report off the list at once, then close its details.
  const onHidden = (issue) => {
    queryClient.setQueriesData({ queryKey: ['issues'] }, (old) =>
      old?.items ? { ...old, items: old.items.filter((item) => item.id !== issue.id) } : old,
    )
    changeAddress({ issue: '' })
  }

  const panel = selected ? (
    <IssuePanel id={selected} narrow={!wide} onBack={() => changeAddress({ issue: '' })} onHidden={onHidden} />
  ) : null

  // On a phone or small window the details take the whole page.
  if (panel && !wide) return panel

  const [emptyTitle, emptyText] = EMPTY[currentView(params)] ?? EMPTY.all
  let results
  if (isPending) results = <SkeletonList rows={6} className="h-20" label="Loading the queue" />
  else if (error) results = <ErrorState error={error} onRetry={refetch} />
  else if (data.items.length === 0 && state.activeCount > 0) {
    results = (
      <EmptyState
        icon={SearchX}
        title="No issues match these filters"
        action={
          <Button variant="secondary" onClick={state.clear}>
            Clear filters
          </Button>
        }
      >
        Remove a filter, or look in another view such as All.
      </EmptyState>
    )
  } else if (data.items.length === 0) {
    results = (
      <EmptyState icon={ClipboardCheck} title={emptyTitle}>
        {emptyText}
      </EmptyState>
    )
  } else {
    const List = wide ? QueueTable : QueueRows
    results = (
      <div>
        <List issues={data.items} selected={selected} hrefFor={hrefFor} />
        <Pagination page={data.page} pages={data.pages} total={data.total} onPage={state.setPage} noun="issue" />
      </div>
    )
  }

  const { page: _page, ...exportQuery } = query
  return (
    <>
      <PageHeader
        title="Queue"
        actions={
          <ButtonLink variant="secondary" icon={Download} to={`/api/issues/export.csv${toQuery(exportQuery)}`} reloadDocument download>
            Export CSV
          </ButtonLink>
        }
      >
        {isAdmin ? 'Reports from every department.' : `Problems in ${user.department?.name ?? 'your department'}.`}
      </PageHeader>

      <IssueFilters state={state} showDepartment={isAdmin} />
      <QueueViews />

      {wide ? (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(21rem,25rem)] items-start gap-6">
          {results}
          <section
            aria-label="Issue details"
            className="sticky top-[4.75rem] max-h-[calc(100dvh-5.75rem)] overflow-y-auto rounded-xl border border-line bg-surface"
          >
            {panel ?? <p className="p-5 text-muted">Choose an issue to see its photos, reporter and timeline here.</p>}
          </section>
        </div>
      ) : (
        <div className="mt-4">{results}</div>
      )}
    </>
  )
}
