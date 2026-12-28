import { ThumbsUp } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { plural, timeAgo } from '../../lib/format.js'
import { CategoryLabel, OverdueBadge, SampleTag, SeverityBadge, StatusBadge, VerifiedTick } from '../ui/index.js'

export const rowId = (issue) => `queue-${issue.id}`

const isSelected = (issue, selected) => Boolean(selected) && (issue.id === selected || issue.code === selected)

const Supports = ({ count }) =>
  count ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <ThumbsUp size={16} aria-hidden="true" />
      {count}
      <span className="sr-only">{count === 1 ? 'person has' : 'people have'} this problem too</span>
    </span>
  ) : null

// What matters next: overdue, when it is due, or when it was fixed.
function Timing({ issue }) {
  if (issue.status === 'resolved') return <span className="text-sm text-muted">Fixed {timeAgo(issue.resolvedAt)}</span>
  if (issue.overdue) return <OverdueBadge />
  return <span className="text-sm text-muted">Due {timeAgo(issue.dueAt)}</span>
}

const Facts = ({ issue }) => (
  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
    <span className="tabular">{issue.code}</span>
    <CategoryLabel category={issue.category} short />
    {issue.verified ? <VerifiedTick /> : null}
    <Supports count={issue.supportCount} />
    {issue.reopenCount ? <span>Reopened {issue.reopenCount === 1 ? 'once' : plural(issue.reopenCount, 'time')}</span> : null}
    {issue.isSample ? <SampleTag /> : null}
  </span>
)

const Priority = ({ value }) => (
  <span className="tabular font-display text-xl font-bold text-brand">
    <span className="sr-only">Priority </span>
    {value}
  </span>
)

// Wide screens. Columns drop away as the space beside the detail panel shrinks.
export function QueueTable({ issues, selected, hrefFor }) {
  const navigate = useNavigate()
  return (
    <div className="@container">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Issues in this view, with the one shown beside the table marked as selected</caption>
        <thead>
          <tr className="border-b border-line-strong text-sm text-muted">
            <th scope="col" className="py-2 pr-3 pl-3 font-semibold">
              Priority
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Issue
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Place
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Status
            </th>
            <th scope="col" className="hidden py-2 pr-3 font-semibold @min-[760px]:table-cell">
              Reported
            </th>
          </tr>
        </thead>
        <tbody>
          {issues.map((issue) => {
            const active = isSelected(issue, selected)
            return (
              <tr
                key={issue.id}
                onClick={(event) => {
                  if (event.target.closest('a')) return
                  navigate(hrefFor(issue))
                }}
                className={`cursor-pointer border-b border-line align-top ${active ? 'bg-leaf-tint' : 'hover:bg-sunken'}`}
              >
                <td className={`border-l-3 py-3 pr-2 pl-3 ${active ? 'border-leaf' : 'border-transparent'}`}>
                  <Priority value={issue.priority} />
                </td>
                <td className="py-3 pr-3">
                  <div className="flex items-start gap-3">
                    <img
                      src={issue.photo}
                      alt=""
                      loading="lazy"
                      className="hidden size-14 shrink-0 rounded-lg border border-line bg-sunken object-cover @min-[540px]:block"
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                      <Link
                        id={rowId(issue)}
                        to={hrefFor(issue)}
                        aria-current={active ? 'true' : undefined}
                        className="line-clamp-2 rounded-sm font-semibold break-words hover:underline"
                      >
                        {issue.description}
                      </Link>
                      <Facts issue={issue} />
                    </div>
                  </div>
                </td>
                <td className="py-3 pr-3">
                  <span className="block font-medium">{issue.location?.block}</span>
                  <span className="block text-sm text-muted">
                    {[issue.location?.floor, issue.location?.name].filter(Boolean).join(', ')}
                  </span>
                </td>
                <td className="py-3 pr-3">
                  <span className="flex flex-col items-start gap-1.5">
                    <StatusBadge status={issue.status} />
                    {issue.severity === 'high' && issue.status !== 'resolved' ? <SeverityBadge severity="high" /> : null}
                    <Timing issue={issue} />
                  </span>
                </td>
                <td className="hidden py-3 pr-3 text-sm whitespace-nowrap text-muted @min-[760px]:table-cell">
                  {timeAgo(issue.createdAt)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Phones and small windows. The whole row is one link.
export function QueueRows({ issues, hrefFor }) {
  return (
    <ul className="-mx-4 border-t border-line sm:mx-0">
      {issues.map((issue) => (
        <li key={issue.id} className="border-b border-line">
          <Link id={rowId(issue)} to={hrefFor(issue)} className="flex items-start gap-3 px-4 py-3 hover:bg-sunken sm:px-2">
            <span className="flex w-10 shrink-0 flex-col items-center">
              <Priority value={issue.priority} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="line-clamp-2 font-semibold break-words">{issue.description}</span>
              <span className="text-sm">{issue.location?.label}</span>
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge status={issue.status} />
                {issue.severity === 'high' && issue.status !== 'resolved' ? <SeverityBadge severity="high" /> : null}
                <Timing issue={issue} />
              </span>
              <Facts issue={issue} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
