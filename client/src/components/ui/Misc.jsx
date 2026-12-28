import { ChevronLeft, ChevronRight, Star, UserRound } from 'lucide-react'
import { useId } from 'react'
import { useTitle } from '../../lib/useTitle.js'
import { Button } from './Button.jsx'

// Every page starts with this. It also sets the browser tab title.
export function PageHeader({ title, children, actions }) {
  useTitle(title)
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl md:text-2xl">{title}</h1>
        {children ? <div className="mt-1 max-w-prose text-muted">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  )
}

// A plain white surface with a hairline border. Use it to group, not to decorate.
export const Panel = ({ as: Tag = 'section', className = '', children, ...props }) => (
  <Tag className={`rounded-2xl border border-line bg-surface shadow-[0_4px_20px_-12px_rgb(19_67_43/0.18)] ${className}`} {...props}>
    {children}
  </Tag>
)

export function Pagination({ page, pages, total, onPage, noun = 'result' }) {
  if (!total) return null
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        {total} {total === 1 ? noun : `${noun}s`}
        {pages > 1 ? `, page ${page} of ${pages}` : ''}
      </p>
      {pages > 1 ? (
        <div className="flex gap-2">
          <Button variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </Button>
          <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next
            <ChevronRight size={20} aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </nav>
  )
}

export function Avatar({ photo, name, size = 'size-11' }) {
  if (photo) return <img src={photo} alt="" className={`${size} shrink-0 rounded-full border border-line object-cover`} />
  const initials = (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
  return (
    <span aria-hidden="true" className={`${size} inline-flex shrink-0 items-center justify-center rounded-full bg-leaf-tint text-sm font-semibold text-brand`}>
      {initials || <UserRound size={20} />}
    </span>
  )
}

const STARS = [1, 2, 3, 4, 5]

export function StarRating({ stars, count }) {
  const rounded = Math.round(stars)
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="sr-only">
        {stars} out of 5 stars{count ? ` from ${count} ${count === 1 ? 'rating' : 'ratings'}` : ''}
      </span>
      <span aria-hidden="true" className="inline-flex">
        {STARS.map((star) => (
          <Star key={star} size={18} className={star <= rounded ? 'fill-current text-brand' : 'text-line-strong'} />
        ))}
      </span>
      <span aria-hidden="true" className="tabular text-sm text-muted">
        {stars}
        {count ? ` (${count})` : ''}
      </span>
    </span>
  )
}

export function StarInput({ value, onChange, legend = 'Rate the work' }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1 text-base font-semibold">{legend}</legend>
      <div className="flex">
        {STARS.map((star) => (
          <label
            key={star}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg has-focus-visible:outline-3 has-focus-visible:outline-focus"
          >
            <input type="radio" name={name} value={star} checked={value === star} onChange={() => onChange(star)} className="sr-only" />
            <Star size={30} className={star <= value ? 'fill-current text-brand' : 'text-line-strong'} aria-hidden="true" />
            <span className="sr-only">
              {star} {star === 1 ? 'star' : 'stars'}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
