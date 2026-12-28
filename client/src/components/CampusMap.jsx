import { MapPinned, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { BLOCKS, COLUMNS, PATHS, PRIORITY_STEPS, ROWS, TREES } from '../config/campusMap.js'
import { plural } from '../lib/format.js'
import { EmptyState } from './ui/index.js'

// Step 0 means nothing is open. Steps 1 to 4 follow the summed priority of the open issues.
const STEPS = [
  { words: 'nothing open', fill: 'var(--map-0)', text: 'text-[var(--on-map-low)]' },
  { words: 'low priority', fill: 'var(--map-1)', text: 'text-[var(--on-map-low)]' },
  { words: 'moderate priority', fill: 'var(--map-2)', text: 'text-[var(--on-map-low)]' },
  // The third green is mid-toned in both themes, so its text is dark in both.
  { words: 'high priority', fill: 'var(--map-3)', text: 'text-[var(--on-map-low)] dark:text-[var(--on-map-high)]' },
  { words: 'highest priority', fill: 'var(--map-4)', text: 'text-[var(--on-map-high)]' },
]

const stepFor = ({ open, priority }) =>
  open === 0 ? 0 : 1 + PRIORITY_STEPS.filter((limit) => priority >= limit).length

const span = ({ x, y, w = 1, h = 1 }) => [`${x} / span ${w}`, `${y} / span ${h}`]

// Both arrangements travel as CSS variables, and a container query picks one. The map therefore follows the
// width of the column it sits in, not the width of the window.
const PLACED = '[grid-column:var(--pc)] [grid-row:var(--pr)] @xl:[grid-column:var(--wc)] @xl:[grid-row:var(--wr)]'
function placement({ phone, wide }) {
  const [pc, pr] = span(phone)
  const [wc, wr] = span(wide)
  return { '--pc': pc, '--pr': pr, '--wc': wc, '--wr': wr }
}

const GRID =
  'grid [grid-template-columns:repeat(var(--columns),minmax(0,1fr))] [grid-template-rows:repeat(var(--phone-rows),1.125rem)] @xl:[grid-template-rows:repeat(var(--wide-rows),1.875rem)]'
const GRID_STYLE = { '--columns': COLUMNS, '--phone-rows': ROWS.phone, '--wide-rows': ROWS.wide }

const EDGE = 'border-[color-mix(in_srgb,currentColor_22%,transparent)]'

const Tree = () => (
  <svg viewBox="0 0 20 20" className="m-auto size-4 text-line-strong opacity-50 @xl:size-5">
    <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M10 4.5v11M4.5 10h11M6.2 6.2l7.6 7.6M13.8 6.2l-7.6 7.6" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" />
  </svg>
)

// Walkways and trees. They sit behind the blocks and mean nothing on their own.
function OpenGround() {
  return (
    <div aria-hidden="true" className={`absolute inset-3 @xl:inset-4 ${GRID}`} style={GRID_STYLE}>
      {Object.entries({ phone: '@xl:hidden', wide: 'hidden @xl:flex' }).flatMap(([size, visible]) => [
        ...PATHS[size].map((item) => {
          const [gridColumn, gridRow] = span(item)
          return (
            <span
              key={`path-${size}-${gridColumn}-${gridRow}`}
              className={`flex bg-paper ${item.w > item.h ? '-mx-3 @xl:-mx-4' : ''} ${visible}`}
              style={{ gridColumn, gridRow }}
            />
          )
        }),
        ...TREES[size].map((item) => {
          const [gridColumn, gridRow] = span(item)
          return (
            <span key={`tree-${size}-${gridColumn}-${gridRow}`} className={`flex ${visible}`} style={{ gridColumn, gridRow }}>
              <Tree />
            </span>
          )
        }),
      ])}
    </div>
  )
}

// A running track or parking bays, drawn in the tile's own text colour.
function ShapeDrawing({ shape }) {
  if (shape === 'ground') {
    return (
      <span
        aria-hidden="true"
        className="absolute inset-y-4 right-4 left-1/4 hidden rounded-full border border-current opacity-25 [@container_(min-height:8rem)]:block"
      />
    )
  }
  if (shape === 'parking') {
    return (
      <span aria-hidden="true" className="absolute top-0 right-3.5 hidden h-7 w-20 justify-between opacity-30 [@container_(min-width:10rem)]:flex">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className="w-px bg-current" />
        ))}
      </span>
    )
  }
  return null
}

// The number moves only when it changes, never when the page first opens.
function Count({ value }) {
  const [initial] = useState(value)
  return (
    <span key={value} className={`block ${value === initial ? '' : 'animate-[gc-rise_320ms_ease-out]'}`}>
      {value}
    </span>
  )
}

const UrgentMark = () => (
  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-urgent-tint text-urgent">
    <TriangleAlert size={16} strokeWidth={2.4} aria-hidden="true" />
  </span>
)

function Tile({ block, label, shape, href }) {
  const step = stepFor(block)
  const { fill, text, words } = STEPS[step]
  const look = `relative flex size-full flex-col justify-between overflow-hidden rounded-md border px-2.5 py-1.5 transition-colors duration-700 [@container_(max-height:4rem)]:flex-row [@container_(max-height:4rem)]:items-center [@container_(min-height:6rem)]:py-2.5 [@container_(min-width:9rem)]:px-3.5 ${EDGE} ${text}`
  const content = (
    <>
      <span className="sr-only">
        {`${block.block}: ${block.open === 0 ? 'no open issues' : `${plural(block.open, 'open issue')}, ${words}`}${block.high ? ', includes high severity or overdue work' : ''}`}
      </span>
      <ShapeDrawing shape={shape} />
      <span aria-hidden="true" className="relative text-sm leading-tight font-semibold [@container_(min-width:9rem)]:text-base">
        {label}
      </span>
      <span aria-hidden="true" className="relative flex items-center justify-between gap-2 [@container_(max-height:4rem)]:flex-row-reverse">
        <span className="font-display text-xl leading-none font-bold [@container_(min-height:5rem)]:text-2xl [@container_(min-height:5rem)]:leading-none">
          <Count value={block.open} />
        </span>
        {block.high ? <UrgentMark /> : null}
      </span>
    </>
  )
  return href ? (
    <Link to={href} style={{ backgroundColor: fill }} className={`${look} hover:border-current hover:ring-1 hover:ring-current`}>
      {content}
    </Link>
  ) : (
    <div style={{ backgroundColor: fill }} className={look}>
      {content}
    </div>
  )
}

function Legend() {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
      <li>Numbers are open issues</li>
      <li className="flex items-center gap-2">
        Nothing open
        <span aria-hidden="true" className="flex overflow-hidden rounded-sm border border-line-strong">
          {STEPS.map(({ fill, words }) => (
            <span key={words} className="h-3.5 w-5" style={{ backgroundColor: fill }} />
          ))}
        </span>
        Most pressing
      </li>
      <li className="flex items-center gap-2">
        <UrgentMark />
        High severity or overdue
      </li>
    </ul>
  )
}

// A plan of the campus. Each block shows its open issues and gets a stronger green as their priority adds up.
// blocks: from GET /public/map. hrefFor(block): a path to open, or leave it out for a map that only shows.
export function CampusMap({ blocks, loading = false, hrefFor, label = 'Open issues by campus block' }) {
  if (!loading && blocks?.length === 0) {
    return (
      <EmptyState icon={MapPinned} title="The map has no blocks yet">
        Blocks appear here as soon as the campus admin adds places.
      </EmptyState>
    )
  }

  const byName = new Map((blocks ?? []).map((block) => [block.block, block]))
  const planned = Object.entries(BLOCKS).filter(([name]) => loading || byName.has(name))
  const others = (blocks ?? []).filter((block) => !BLOCKS[block.block])

  return (
    <div className="@container" role={loading ? 'status' : undefined}>
      {loading ? <span className="sr-only">Loading the campus map</span> : null}
      <div className="relative overflow-hidden rounded-xl border border-line bg-sunken p-3 @xl:p-4">
        <OpenGround />
        <ul aria-label={label} aria-hidden={loading || undefined} className={`relative ${GRID}`} style={GRID_STYLE}>
          {planned.map(([name, spot]) => (
            <li key={name} className={`[container-type:size] ${PLACED}`} style={placement(spot)}>
              {loading ? (
                <span className="block size-full animate-[gc-pulse_1.6s_ease-in-out_infinite] rounded-md border border-line bg-surface" />
              ) : (
                <Tile block={byName.get(name)} label={spot.label} shape={spot.shape} href={hrefFor?.(byName.get(name))} />
              )}
            </li>
          ))}
        </ul>
      </div>
      {others.length ? (
        <ul aria-label="Other blocks" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
          {others.map((block) => (
            <li key={`${block.department?.id}-${block.block}`} className="h-20 [container-type:size]">
              <Tile block={block} label={block.block} href={hrefFor?.(block)} />
            </li>
          ))}
        </ul>
      ) : null}
      <Legend />
    </div>
  )
}

export default CampusMap
