import { ImageOff, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { plural, timeAgo } from '../../lib/format.js'
import { CategoryLabel, OverdueBadge, SampleTag, StatusBadge, VerifiedTick } from '../ui/index.js'

export function Thumbnail({ src, className = 'size-20' }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken) {
    return (
      <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-lg bg-sunken text-muted`}>
        <ImageOff size={22} aria-hidden="true" />
      </span>
    )
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className={`${className} shrink-0 rounded-lg border border-line bg-sunken object-cover`}
    />
  )
}

export const placeLabel = (issue) =>
  [issue.location?.label ?? issue.department?.name, issue.exactSpot].filter(Boolean).join(', ')

// One row in a list. The whole row opens the issue; `action` is a separate button on top of it.
// Put these inside <ul className="divide-y divide-line">.
export function IssueCard({ issue, action, showSupport = true }) {
  return (
    <article className="group relative flex gap-3 py-4 sm:gap-4">
      <Thumbnail src={issue.photo} className="size-18 sm:size-20" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-base font-semibold tracking-normal text-ink">
            <Link
              to={`/issues/${issue.id}`}
              className="line-clamp-2 rounded-sm group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 after:absolute after:inset-0"
            >
              {issue.description}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-sm text-muted">{placeLabel(issue)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <StatusBadge status={issue.status} />
            {issue.overdue ? <OverdueBadge /> : null}
            <CategoryLabel category={issue.category} short />
            {issue.verified ? <VerifiedTick /> : null}
            {showSupport && issue.supportCount ? (
              <span className="tabular inline-flex items-center gap-1 whitespace-nowrap text-muted">
                <ThumbsUp size={16} aria-hidden="true" />
                <span aria-hidden="true">{issue.supportCount}</span>
                <span className="sr-only">{plural(issue.supportCount, 'person', 'people')} tapped Me too</span>
              </span>
            ) : null}
            <time dateTime={issue.createdAt} className="whitespace-nowrap text-muted">
              {timeAgo(issue.createdAt)}
            </time>
            {issue.isSample ? <SampleTag /> : null}
          </div>
        </div>
        {action ? <div className="relative z-10 shrink-0 self-start sm:self-center">{action}</div> : null}
      </div>
    </article>
  )
}

export function IssueCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-[gc-pulse_1.6s_ease-in-out_infinite] gap-4 py-4">
      <span className="size-18 shrink-0 rounded-lg bg-sunken sm:size-20" />
      <span className="flex flex-1 flex-col gap-2.5 pt-1">
        <span className="h-4 w-3/4 rounded-md bg-sunken" />
        <span className="h-3.5 w-1/2 rounded-md bg-sunken" />
        <span className="h-5 w-2/3 rounded-md bg-sunken" />
      </span>
    </div>
  )
}

export function IssueListSkeleton({ rows = 4 }) {
  return (
    <div role="status" className="divide-y divide-line">
      <span className="sr-only">Loading issues</span>
      {Array.from({ length: rows }, (_, index) => (
        <IssueCardSkeleton key={index} />
      ))}
    </div>
  )
}
