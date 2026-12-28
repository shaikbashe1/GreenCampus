import { useQuery } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { BadgeProgress } from '../../components/issues/BadgeProgress.jsx'
import { EmptyState, ErrorState, PageHeader, SkeletonList, StarRating } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { formatHours, percent } from '../../lib/format.js'

export default function Rankings() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['leaderboard'], queryFn: () => api('/leaderboard') })

  return (
    <>
      <PageHeader title="Rankings">Credit counts only when a report is resolved.</PageHeader>
      {isPending ? (
        <SkeletonList rows={5} className="h-16" label="Loading rankings" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} title="The rankings did not load" />
      ) : (
        <div className="flex flex-col gap-10">
          {data.me ? (
            <section>
              <h2 className="mb-3 text-xl">Your badges</h2>
              <BadgeProgress me={data.me} />
            </section>
          ) : null}
          <div className="grid items-start gap-10 lg:grid-cols-2">
            <section>
              <h2 className="mb-3 text-xl">Top students</h2>
              <Students students={data.students} />
            </section>
            <section>
              <h2 className="text-xl">Departments</h2>
              <p className="mb-3 text-muted">Ranked by share of issues resolved, then speed, then rating.</p>
              <Departments departments={data.departments} />
            </section>
          </div>
        </div>
      )}
    </>
  )
}

const Rank = ({ children }) => <span className="tabular w-8 shrink-0 font-display text-lg font-bold text-brand">{children}</span>

function Students({ students }) {
  if (students.length === 0) {
    return (
      <EmptyState icon={Trophy} title="No one is ranked yet">
        Students appear here once a problem they reported has been fixed.
      </EmptyState>
    )
  }
  return (
    <ol className="divide-y divide-line border-y border-line">
      {students.map((student) => (
        <li key={student.rank} className="flex items-center gap-2 py-3">
          <Rank>{student.rank}</Rank>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {student.name}
              {student.isMe ? ' (you)' : ''}
            </p>
            <p className="text-sm text-muted">{[student.department?.code, student.badge].filter(Boolean).join(', ')}</p>
          </div>
          <p className="tabular whitespace-nowrap">{student.resolved} resolved</p>
        </li>
      ))}
    </ol>
  )
}

function Departments({ departments }) {
  return (
    <ol className="divide-y divide-line border-y border-line">
      {departments.map((row) => (
        <li key={row.department.id} className="flex gap-2 py-3">
          <Rank>{row.rank}</Rank>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{row.department.name}</p>
            {row.total === 0 ? (
              <p className="text-sm text-muted">No issues yet</p>
            ) : (
              <p className="tabular flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                <span>
                  {percent(row.resolutionRate)} resolved ({row.resolved} of {row.total})
                </span>
                {row.averageResolutionHours === null ? null : <span>Fixed in {formatHours(row.averageResolutionHours)}</span>}
                {row.averageRating === null ? null : <StarRating stars={row.averageRating} />}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
