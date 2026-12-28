import { useQuery } from '@tanstack/react-query'
import { ChartColumn, ListChecks, Plus, Sprout } from 'lucide-react'
import { CampusMap } from '../../components/CampusMap.jsx'
import { IssueCard, IssueListSkeleton } from '../../components/issues/IssueCard.jsx'
import { ReactionButton } from '../../components/issues/ReactionButton.jsx'
import { ButtonLink, EmptyState, ErrorState } from '../../components/ui/index.js'
import { api, toQuery } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { useTitle } from '../../lib/useTitle.js'

export default function Home() {
  useTitle('Home')
  const { user } = useAuth()

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Home</h1>
      <FixesToCheck />
      <ButtonLink to="/report" icon={Plus} className="min-h-14 text-lg lg:hidden">
        Report a problem
      </ButtonLink>
      <div className="grid gap-10 lg:grid-cols-2">
        <MapSection />
        <DepartmentIssues user={user} />
      </div>
    </div>
  )
}

// Fixed issues the person still has to check. The HOD is waiting for these answers, so they come first.
function FixesToCheck() {
  const { data } = useQuery({ queryKey: ['issues', 'mine', 1], queryFn: () => api('/issues/mine') })
  const issues = (data?.items ?? []).filter((issue) => issue.needsCheck).slice(0, 3)
  if (issues.length === 0) return null
  return (
    <section className="rounded-xl border border-leaf bg-leaf-tint px-4 py-3">
      <h2 className="text-lg">Is it fixed?</h2>
      <ul className="divide-y divide-line">
        {issues.map((issue) => (
          <li key={issue.id} className="flex items-center gap-3 py-2">
            <p className="min-w-0 flex-1">{issue.description}</p>
            <ButtonLink to={`/issues/${issue.id}`} variant="secondary">
              Check
            </ButtonLink>
          </li>
        ))}
      </ul>
    </section>
  )
}

function MapSection() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['map'], queryFn: () => api('/public/map') })
  return (
    <section className="min-w-0">
      <h2 className="text-xl">Campus map</h2>
      <p className="mb-4 text-muted">Open issues in each block. Choose a block to see them.</p>
      {error ? (
        <ErrorState error={error} onRetry={refetch} title="The map did not load" />
      ) : (
        <CampusMap
          blocks={data?.blocks ?? []}
          loading={isPending}
          hrefFor={(block) => `/issues${toQuery({ block: block.block, status: 'open' })}`}
        />
      )}
    </section>
  )
}

function DepartmentIssues({ user }) {
  const query = { department: user.department?.id, status: 'open', sort: 'priority', limit: 5 }
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issues', 'department', query],
    queryFn: () => api('/issues', { query }),
  })
  return (
    <section className="min-w-0">
      <h2 className="text-xl">Open in your department</h2>
      <p className="mb-2 text-muted">
        Seen one of these? {user.role === 'faculty' ? 'Verify' : 'Me too'} moves it up the HOD’s list.
      </p>
      {isPending ? (
        <IssueListSkeleton rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} title="These issues did not load" />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Sprout} title="Nothing open here" action={<ButtonLink to="/report">Report a problem</ButtonLink>}>
          If you spot a leak, a light left on or an overflowing bin, report it.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {data.items.map((issue) => (
            <li key={issue.id}>
              <IssueCard issue={issue} showSupport={user.role === 'faculty'} action={<ReactionButton issue={issue} />} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <ButtonLink to="/issues" variant="secondary" icon={ListChecks}>
          All issues
        </ButtonLink>
        <ButtonLink to="/dashboard" variant="secondary" icon={ChartColumn}>
          Campus dashboard
        </ButtonLink>
      </div>
    </section>
  )
}
