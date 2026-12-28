import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClipboardList, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { IssueCard, IssueListSkeleton } from '../../components/issues/IssueCard.jsx'
import { ButtonLink, EmptyState, ErrorState, PageHeader, Pagination } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'

const COUNTS = [
  { key: 'total', label: 'Reported' },
  { key: 'pending', label: 'Pending' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
]

export default function MyReports() {
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page')) || 1
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issues', 'mine', page],
    queryFn: () => api('/issues/mine', { query: { page } }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="My reports" />
      {isPending ? (
        <IssueListSkeleton rows={5} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} title="Your reports did not load" />
      ) : data.counts.total === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="You have not reported anything yet"
          action={
            <ButtonLink to="/report" icon={Plus}>
              Report a problem
            </ButtonLink>
          }
        >
          Take a photo, choose the place and send it. You can follow every step here until it is fixed.
        </EmptyState>
      ) : (
        <>
          <dl className="mb-2 grid grid-cols-4 gap-3 border-y border-line py-3">
            {COUNTS.map(({ key, label }) => (
              <div key={key} className="flex flex-col-reverse">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="tabular font-display text-xl font-bold text-brand">{data.counts[key]}</dd>
              </div>
            ))}
          </dl>
          <ul className="divide-y divide-line">
            {data.items.map((issue) => (
              <li key={issue.id}>
                <IssueCard
                  issue={issue}
                  action={issue.needsCheck ? <ButtonLink to={`/issues/${issue.id}`}>Is it fixed?</ButtonLink> : null}
                />
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            pages={data.pages}
            total={data.total}
            noun="report"
            onPage={(next) => {
              setParams({ page: String(next) })
              window.scrollTo(0, 0)
            }}
          />
        </>
      )}
    </>
  )
}
