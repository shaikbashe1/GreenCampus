import { MapPinned, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { PLAN, PRIORITY_STEPS, SITES } from '../config/campusMap.js'
import { plural } from '../lib/format.js'
import { EmptyState, Skeleton } from './ui/index.js'

// Step 0 means nothing is open. Steps 1 to 4 follow the summed priority of the open issues.
const STEPS = [
  { words: 'nothing open', fill: 'var(--map-0)', text: 'var(--on-map-low)' },
  { words: 'low priority', fill: 'var(--map-1)', text: 'var(--on-map-low)' },
  { words: 'moderate priority', fill: 'var(--map-2)', text: 'var(--on-map-low)' },
  { words: 'high priority', fill: 'var(--map-3)', text: 'var(--on-map-low)' },
  { words: 'highest priority', fill: 'var(--map-4)', text: 'var(--on-map-high)' },
]

const stepFor = ({ open, priority }) => (open === 0 ? 0 : 1 + PRIORITY_STEPS.filter((limit) => priority >= limit).length)

const describe = (block) => {
  const count = block.open === 0 ? 'nothing open' : plural(block.open, 'open issue')
  return `${block.block}: ${count}${block.high ? ', high severity or overdue' : ''}`
}

// One pin on the plan. The label hides on small screens, where the list below does the work.
function Pin({ block, site, href }) {
  const step = STEPS[stepFor(block)]
  const inside = (
    <>
      <span
        aria-hidden="true"
        className="inline-flex min-w-7 items-center justify-center gap-1 rounded-full border-2 border-[var(--surface)] px-1.5 py-0.5 text-sm font-bold shadow-sm transition-colors duration-500"
        style={{ background: step.fill, color: step.text }}
      >
        {block.open}
        {block.high ? <TriangleAlert size={13} className="text-urgent" /> : null}
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none hidden rounded bg-[var(--surface)]/85 px-1 text-sm font-semibold text-ink @md:inline"
      >
        {site.label}
      </span>
      <span className="sr-only">{describe(block)}</span>
    </>
  )
  const classes =
    'absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full p-1 outline-offset-2 focus-visible:outline-3 focus-visible:outline-focus'
  const position = { left: `${site.x}%`, top: `${site.y}%` }
  return href ? (
    <Link to={href} className={`${classes} hover:bg-[var(--surface)]/60`} style={position}>
      {inside}
    </Link>
  ) : (
    <span className={classes} style={position}>
      {inside}
    </span>
  )
}

// One row in the list under the plan. This is how the map works on a phone and with a screen reader.
function Row({ block, href }) {
  const step = STEPS[stepFor(block)]
  const inside = (
    <>
      <span
        aria-hidden="true"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-line text-sm font-bold"
        style={{ background: step.fill, color: step.text }}
      >
        {block.open}
      </span>
      <span className="flex-1 font-semibold">{block.block}</span>
      {block.high ? (
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-urgent">
          <TriangleAlert size={16} aria-hidden="true" />
          Urgent
        </span>
      ) : null}
      <span className="sr-only">{describe(block)}</span>
    </>
  )
  const classes = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left'
  return href ? (
    <Link to={href} className={`${classes} hover:bg-sunken`}>
      {inside}
    </Link>
  ) : (
    <span className={classes}>{inside}</span>
  )
}

/**
 * The campus plan with one pin per block, coloured by how pressing its open issues are.
 * `blocks` comes from GET /public/map. `hrefFor(block)` returns a path, or leave it out for counts only.
 */
export function CampusMap({ blocks, loading = false, hrefFor }) {
  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="w-full rounded-xl" style={{ aspectRatio: PLAN.aspect }} />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }
  if (!blocks?.length) {
    return (
      <EmptyState icon={MapPinned} title="The campus map is empty">
        Blocks appear here once places are added under Campus setup.
      </EmptyState>
    )
  }

  const placed = blocks.filter((block) => SITES[block.block])
  const elsewhere = blocks.filter((block) => !SITES[block.block])
  const href = (block) => (hrefFor ? hrefFor(block) : null)

  return (
    <div className="@container flex flex-col gap-3">
      <div
        className="relative overflow-hidden rounded-xl border border-line bg-sunken"
        style={{ aspectRatio: PLAN.aspect }}
      >
        <img src={PLAN.image} alt={PLAN.alt} className="size-full object-cover" loading="lazy" />
        {placed.map((block) => (
          <Pin key={block.block} block={block} site={SITES[block.block]} href={href(block)} />
        ))}
      </div>

      <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...placed, ...elsewhere].map((block) => (
          <li key={block.block}>
            <Row block={block} href={href(block)} />
          </li>
        ))}
      </ul>

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>Numbers are open issues.</span>
        <span className="inline-flex items-center gap-1.5">
          Nothing open
          <span aria-hidden="true" className="inline-flex overflow-hidden rounded border border-line">
            {STEPS.map((step) => (
              <span key={step.words} className="size-4" style={{ background: step.fill }} />
            ))}
          </span>
          Most pressing
        </span>
        <span className="inline-flex items-center gap-1 text-urgent">
          <TriangleAlert size={16} aria-hidden="true" />
          High severity or overdue
        </span>
      </p>
    </div>
  )
}

export default CampusMap
