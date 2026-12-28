import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SearchX, Sprout } from 'lucide-react'
import { IssueCard, IssueListSkeleton } from '../../components/issues/IssueCard.jsx'
import { IssueFilters } from '../../components/issues/IssueFilters.jsx'
import { useIssueFilters } from '../../components/issues/useIssueFilters.js'
import { Button, ButtonLink, EmptyState, ErrorState, PageHeader, Pagination } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { plural } from '../../lib/format.js'

export default function Browse() {
  // The filters live in the address bar. See components/issues/useIssueFilters.js.
  const state = useIssueFilters()
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issues', 'list', state.query],
    queryFn: () => api('/issues', { query: state.query }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="All issues">Everything reported on campus, and where each one stands.</PageHeader>
      <IssueFilters state={state} />
      {isPending ? (
        <IssueListSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} title="The issues did not load" />
      ) : data.items.length > 0 ? (
        <>
          <p aria-live="polite" className="border-b border-line pb-2 font-semibold">
            {plural(data.total, 'issue')}
          </p>
          <ul className="divide-y divide-line">
            {data.items.map((issue) => (
              <li key={issue.id}>
                <IssueCard issue={issue} />
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            pages={data.pages}
            total={data.total}
            noun="issue"
            onPage={(next) => {
              state.setPage(next)
              window.scrollTo(0, 0)
            }}
          />
        </>
      ) : state.activeCount ? (
        <EmptyState
          icon={SearchX}
          title="No issues match these filters"
          action={
            <Button variant="secondary" onClick={state.clear}>
              Clear filters
            </Button>
          }
        >
          Try a different word, or remove a filter.
        </EmptyState>
      ) : (
        <EmptyState icon={Sprout} title="Nothing has been reported yet" action={<ButtonLink to="/report">Report a problem</ButtonLink>}>
          Be the first to report something that wastes water, power or space on campus.
        </EmptyState>
      )}
    </>
  )
}
