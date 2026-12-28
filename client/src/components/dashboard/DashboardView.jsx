import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, toQuery } from '../../lib/api.js'
import { STATUSES, categoryOf } from '../../lib/constants.js'
import { formatHours, percent, plural } from '../../lib/format.js'
import { CampusMap } from '../CampusMap.jsx'
import { Button, CategoryLabel, EmptyState, ErrorState, Skeleton, SkeletonList, StarRating } from '../ui/index.js'
import { STATUS_COLORS, Section } from './parts.jsx'
import { StatusBars } from './StatusBars.jsx'
import { TrendChart } from './TrendChart.jsx'

const ROW = 'grid gap-px overflow-hidden rounded-xl border border-line bg-line'

function Figure({ label, icon: Icon, color, value, to }) {
  const content = (
    <>
      <span className="flex items-center gap-1.5">
        {Icon ? <Icon size={18} aria-hidden="true" style={{ color }} /> : null}
        {label}
      </span>
      <span className="font-display text-2xl font-bold">{value}</span>
    </>
  )
  const look = 'flex min-h-24 flex-col justify-between gap-2 bg-surface px-4 py-3'
  return to ? (
    <Link to={to} className={`${look} hover:bg-sunken focus-visible:-outline-offset-2`}>
      {content}
    </Link>
  ) : (
    <div className={look}>{content}</div>
  )
}

// Total, Pending, In Progress and Resolved as one connected row. hrefFor(status?) makes each number a link.
function StatusRow({ counts, totalLabel, hrefFor }) {
  return (
    <div className={`${ROW} grid-cols-2 md:grid-cols-4`}>
      <Figure label={totalLabel} value={counts.total} to={hrefFor()} />
      {STATUSES.map(({ value, label, icon }) => (
        <Figure key={value} label={label} icon={icon} color={STATUS_COLORS[value]} value={counts[value]} to={hrefFor(value)} />
      ))}
    </div>
  )
}

function SdgList({ sdg, hrefFor }) {
  return (
    <ul className="divide-y divide-line">
      {sdg.map(({ goal, name, category, total, resolved }) => (
        <li key={goal} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <Link to={hrefFor(category)} className="inline-flex min-h-11 items-center font-semibold hover:underline">
              SDG {goal}: {name}
            </Link>
            <span className="text-sm text-muted">
              {total ? `${resolved} of ${total} resolved (${percent(resolved / total)})` : 'No reports yet'}
            </span>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-sunken">
            <div className="h-full bg-resolved" style={{ width: percent(total ? resolved / total : 0) }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function Ratings({ average, ratings }) {
  if (!average) return <p className="text-muted">No ratings yet. They appear when a reporter confirms a fix and rates it.</p>
  return (
    <>
      <p className="mb-2 flex flex-wrap items-center gap-x-3">
        Overall <StarRating stars={average.stars} count={average.count} />
      </p>
      <ul className="divide-y divide-line">
        {ratings.map(({ department, stars, count }) => (
          <li key={department.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-1">
            {department.name}
            <StarRating stars={stars} count={count} />
          </li>
        ))}
      </ul>
    </>
  )
}

const DashboardSkeleton = () => (
  <div className="flex flex-col gap-6">
    <Skeleton className="h-48 w-full md:h-24" />
    <SkeletonList rows={5} className="h-11" label="Loading the dashboard" />
  </div>
)

// The whole dashboard. listPath is the page that opens when someone clicks a number, bar or map block.
export function DashboardView({ listPath }) {
  const [days, setDays] = useState(30)
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['dashboard', days],
    queryFn: () => api(`/dashboard?days=${days}`),
    placeholderData: keepPreviousData,
  })
  const campus = data?.scope === 'campus'
  const map = useQuery({ queryKey: ['map'], queryFn: () => api('/public/map'), enabled: campus })

  if (isPending) return <DashboardSkeleton />
  if (!data) return <ErrorState error={error} onRetry={refetch} />
  if (data.totals.total === 0) {
    return (
      <EmptyState icon={ClipboardList} title="No issues to show yet">
        Numbers and charts appear here as soon as the first problem is reported.
      </EmptyState>
    )
  }

  const list = (filters) => `${listPath}${toQuery(filters)}`
  const { totals, mine } = data

  return (
    <div className="flex flex-col gap-8">
      <StatusRow counts={totals} totalLabel="Total complaints" hrefFor={(status) => list({ status })} />

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Issues by category">
          <StatusBars
            caption="Issues by category and status"
            nameColumn="Category"
            rows={data.byCategory.map(({ category, ...counts }) => ({
              ...counts,
              name: categoryOf(category).label,
              label: <CategoryLabel category={category} short />,
              hrefFor: (status) => list({ category, status }),
            }))}
          />
        </Section>

        <div className="flex flex-col gap-8">
          <Section title="How the work is going">
            <div className={`${ROW} grid-cols-2`}>
              <Figure label="Average time to fix" value={formatHours(data.averageResolutionHours)} />
              <Figure label="Overdue now" value={totals.overdue} to={list({ overdue: 1 })} />
            </div>
          </Section>
          <Section title="Ratings">
            <Ratings average={data.averageRating} ratings={data.ratings} />
          </Section>
        </div>
      </div>

      {mine ? (
        <Section title="Your reports">
          {mine.total ? (
            <StatusRow counts={mine} totalLabel="Reported by you" hrefFor={() => '/my-reports'} />
          ) : (
            <p className="text-muted">
              You have not reported anything yet.{' '}
              <Link to="/report" className="font-semibold text-brand underline">
                Report a problem
              </Link>
            </p>
          )}
        </Section>
      ) : null}

      {campus ? (
        <Section title="Campus map">
          {map.error && !map.data ? (
            <ErrorState error={map.error} onRetry={map.refetch} />
          ) : (
            <CampusMap
              blocks={map.data?.blocks}
              loading={map.isPending}
              hrefFor={(block) => list({ block: block.block, department: block.department.id, status: 'open' })}
            />
          )}
        </Section>
      ) : null}

      <div className={`grid gap-8 ${campus ? 'lg:grid-cols-2' : ''}`}>
        {campus ? (
          <Section title="Issues by department">
            <StatusBars
              caption="Issues by department and status"
              nameColumn="Department"
              rows={data.byDepartment.map(({ department, ...counts }) => ({
                ...counts,
                name: department.name,
                label: department.isCommonArea ? department.name : department.code,
                hrefFor: (status) => list({ department: department.id, status }),
              }))}
            />
          </Section>
        ) : null}
        <Section title={`Last ${days} days`}>
          <div className="mb-3 flex flex-wrap gap-2 print:hidden">
            {[7, 30, 90].map((range) => (
              <Button key={range} variant={days === range ? 'primary' : 'secondary'} aria-pressed={days === range} onClick={() => setDays(range)}>
                {range} days
              </Button>
            ))}
          </div>
          <TrendChart trend={data.trend} hrefForDay={(day) => list({ from: day, to: day })} />
        </Section>
      </div>

      <Section title="Progress on the Sustainable Development Goals">
        <p className="text-muted">
          Each category supports one goal. {plural(totals.resolved, 'resolved issue')} so far.
        </p>
        <SdgList sdg={data.sdg} hrefFor={(category) => list({ category })} />
      </Section>
    </div>
  )
}

export default DashboardView
