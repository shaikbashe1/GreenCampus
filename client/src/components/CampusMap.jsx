import { MapPinned, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { PLAN, PRIORITY_STEPS, SITES } from '../config/campusMap.js'
import { plural } from '../lib/format.js'
import { BlockPopup } from './BlockPopup.jsx'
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

// A map marker like the ones in map apps: a drop-shaped pin whose tip sits on the block, with the open count inside.
function Pin({ block, site, order, selected, onSelect }) {
  const step = STEPS[stepFor(block)]
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-expanded={selected}
      className={`map-pin group absolute flex min-h-11 min-w-11 flex-col items-center justify-end rounded-lg outline-offset-2 focus-visible:outline-3 focus-visible:outline-focus ${selected ? 'z-20' : 'z-10 hover:z-20'}`}
      style={{ left: `${site.x}%`, top: `${site.y}%`, animationDelay: `${order * 60}ms` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none mb-1 hidden whitespace-nowrap rounded-md border border-line bg-surface px-1.5 text-sm font-semibold text-ink shadow-md @lg:inline"
      >
        {site.label}
      </span>
      <span
        aria-hidden="true"
        className={`relative block origin-bottom transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-110 ${selected ? '-translate-y-1.5 scale-125' : ''}`}
      >
        <svg width="34" height="44" viewBox="0 0 34 44" className="block drop-shadow-lg">
          <path
            d="M17 43C17 43 2 26.500 2 16.500a15 15 0 0 1 30 0C32 26.500 17 43 17 43Z"
            style={{ fill: step.fill, stroke: 'var(--surface)', strokeWidth: 2.5 }}
          />
        </svg>
        <span className="absolute inset-x-0 top-1.5 text-center text-sm font-bold" style={{ color: step.text }}>
          {block.open}
        </span>
        {block.high ? (
          <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-urgent-tint text-urgent shadow">
            <TriangleAlert size={13} />
          </span>
        ) : null}
      </span>
      {block.high ? <span aria-hidden="true" className="map-ping" /> : null}
      <span className="sr-only">{describe(block)}. Show the issues.</span>
    </button>
  )
}

// One row in the list under the plan. This is how the map works on a phone and with a screen reader.
function Row({ block, onSelect }) {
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
  return (
    <button type="button" onClick={onSelect} className={`${classes} hover:bg-sunken`}>
      {inside}
    </button>
  )
}

/**
 * The campus plan with one pin per block, coloured by how pressing its open issues are.
 * `blocks` comes from GET /public/map. `hrefFor(block)` returns a path, or leave it out for counts only.
 */
export function CampusMap({ blocks, loading = false, hrefFor }) {
  const [picked, setPicked] = useState(null)
  const mapRef = useRef(null)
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
  const current = blocks.find((block) => block.block === picked)
  const pickFromList = (name) => {
    setPicked(name)
    mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <div className="@container flex flex-col gap-3">
      <div ref={mapRef} className="relative">
        <div
          className="relative overflow-hidden rounded-xl border border-line bg-sunken"
          style={{ aspectRatio: PLAN.aspect }}
        >
          <img src={PLAN.image} alt={PLAN.alt} className="size-full object-cover" />
          {placed.map((block, order) => (
            <Pin
              key={block.block}
              block={block}
              site={SITES[block.block]}
              order={order}
              selected={picked === block.block}
              onSelect={() => setPicked(picked === block.block ? null : block.block)}
            />
          ))}
        </div>
        {current ? (
          <BlockPopup
            key={current.block}
            block={current}
            onRight={(SITES[current.block]?.x ?? 0) < 50}
            listHref={hrefFor ? hrefFor(current) : null}
            onClose={() => setPicked(null)}
          />
        ) : null}
      </div>

      <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...placed, ...elsewhere].map((block) => (
          <li key={block.block}>
            <Row block={block} onSelect={() => pickFromList(block.block)} />
          </li>
        ))}
      </ul>

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>Numbers are open issues. Tap a pin to see them.</span>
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
