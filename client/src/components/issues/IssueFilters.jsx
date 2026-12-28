import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { CATEGORIES, SEVERITIES, STATUSES, isStaff } from '../../lib/constants.js'
import { Button, Dialog, SelectField, TextField } from '../ui/index.js'
import { groupPlaces } from './places.js'

const MORE = ['department', 'severity', 'from', 'to', 'overdue', 'verified']

export const useLocations = () =>
  useQuery({ queryKey: ['locations'], queryFn: () => api('/locations'), staleTime: 5 * 60_000 })

function SearchBox({ value, onChange, className = '' }) {
  const id = useId()
  const [text, setText] = useState(value)
  const sent = useRef(value)

  // Follow outside changes, such as "Clear filters", without fighting the person typing.
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value
      setText(value)
    }
  }, [value])

  useEffect(() => {
    const next = text.trim()
    if (next === sent.current) return undefined
    const timer = setTimeout(() => {
      sent.current = next
      onChange(next)
    }, 350)
    return () => clearTimeout(timer)
  }, [text, onChange])

  return (
    <form
      role="search"
      className={`flex flex-col gap-1.5 ${className}`}
      onSubmit={(event) => {
        event.preventDefault()
        sent.current = text.trim()
        onChange(text.trim())
      }}
    >
      <label htmlFor={id} className="text-base font-semibold">
        Search
      </label>
      <div className="relative">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={id}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Tap leak, Lab 2, GC-0001"
          className="min-h-11 w-full rounded-lg border border-line-strong bg-surface py-2 pr-11 pl-10 text-base placeholder:text-muted"
        />
        {text ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              sent.current = ''
              setText('')
              onChange('')
            }}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-lg text-muted hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </form>
  )
}

function CheckOption({ label, checked, onChange }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 pr-3">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 accent-leaf" />
      {label}
    </label>
  )
}

// Every place, grouped by department and block. The first choice in a group covers the whole block.
function useLocationOptions(department) {
  const { data } = useLocations()
  const { user } = useAuth()
  return useMemo(() => {
    const own = user?.role === 'hod' ? user.department?.id : null
    const departments = (data?.departments ?? []).filter((item) => !own || item.id === own)
    const groups = []
    for (const item of departments) {
      if (department && item.id !== department) continue
      for (const [block, places] of groupPlaces(item.locations, 'block')) {
        groups.push({
          label: item.isCommonArea || block.startsWith(item.code) ? block : `${item.code}: ${block}`,
          options: [
            { value: `block:${block}`, label: `Anywhere in ${block}` },
            ...places.map((place) => ({ value: place.id, label: [place.floor, place.name].filter(Boolean).join(', ') })),
          ],
        })
      }
    }
    return { departments, groups }
  }, [data, department, user])
}

function useControls(state) {
  const { filters, set } = state
  const { user } = useAuth()
  const { departments, groups } = useLocationOptions(filters.department)
  const defaultSort = isStaff(user) ? 'priority' : 'newest'
  const today = new Date().toLocaleDateString('en-CA')

  return {
    category: (
      <SelectField
        label="Category"
        placeholder="All categories"
        options={CATEGORIES.map(({ value, label }) => ({ value, label }))}
        value={filters.category}
        onChange={(event) => set({ category: event.target.value })}
      />
    ),
    location: (
      <SelectField
        label="Location"
        placeholder="All locations"
        options={groups}
        value={filters.location || (filters.block ? `block:${filters.block}` : '')}
        onChange={({ target: { value } }) =>
          set(value.startsWith('block:') ? { block: value.slice(6), location: '' } : { location: value, block: '' })
        }
      />
    ),
    status: (
      <SelectField
        label="Status"
        placeholder="All statuses"
        options={[{ value: 'open', label: 'Open (not resolved yet)' }, ...STATUSES.map(({ value, label }) => ({ value, label }))]}
        value={filters.status}
        onChange={(event) => set({ status: event.target.value })}
      />
    ),
    sort: (
      <SelectField
        label="Sort by"
        options={[
          { value: 'priority', label: 'Highest priority' },
          { value: 'newest', label: 'Newest first' },
          { value: 'oldest', label: 'Oldest first' },
        ]}
        value={filters.sort || defaultSort}
        onChange={(event) => set({ sort: event.target.value === defaultSort ? '' : event.target.value })}
      />
    ),
    department: (
      <SelectField
        label="Department"
        placeholder="All departments"
        options={departments.map(({ id, name }) => ({ value: id, label: name }))}
        value={filters.department}
        onChange={(event) => set({ department: event.target.value, location: '', block: '' })}
      />
    ),
    severity: (
      <SelectField
        label="Severity"
        placeholder="All severities"
        options={SEVERITIES.map(({ value, label }) => ({ value, label }))}
        value={filters.severity}
        onChange={(event) => set({ severity: event.target.value })}
      />
    ),
    from: (
      <TextField
        label="Reported from"
        type="date"
        max={filters.to || today}
        value={filters.from}
        onChange={(event) => set({ from: event.target.value })}
      />
    ),
    to: (
      <TextField
        label="Reported until"
        type="date"
        min={filters.from || undefined}
        max={today}
        value={filters.to}
        onChange={(event) => set({ to: event.target.value })}
      />
    ),
    flags: (
      <div className="flex flex-wrap items-center gap-x-3">
        <CheckOption label="Overdue only" checked={filters.overdue === '1'} onChange={(on) => set({ overdue: on })} />
        <CheckOption label="Verified only" checked={filters.verified === '1'} onChange={(on) => set({ verified: on })} />
      </div>
    ),
  }
}

// state comes from useIssueFilters(). Leave showDepartment off for an HOD, who only has one.
export function IssueFilters({ state, showDepartment = true }) {
  const { filters, set, clear, activeCount } = state
  const controls = useControls(state)
  const [dialogOpen, setDialogOpen] = useState(false)
  const moreActive = MORE.filter((key) => filters[key] !== '').length
  const [expanded, setExpanded] = useState(moreActive > 0)
  const moreId = useId()
  const hiddenOnPhone = activeCount - (filters.q ? 1 : 0)
  const search = useMemo(() => (q) => set({ q }), [set])

  return (
    <section aria-label="Search and filters" className="mb-4">
      <div className="flex items-end gap-2 lg:hidden">
        <SearchBox value={filters.q} onChange={search} className="min-w-0 flex-1" />
        <Button
          variant="secondary"
          icon={SlidersHorizontal}
          onClick={() => setDialogOpen(true)}
          aria-label={hiddenOnPhone ? `Filters, ${hiddenOnPhone} on` : 'Filters'}
        >
          Filters
          {hiddenOnPhone ? <span className="tabular">({hiddenOnPhone})</span> : null}
        </Button>
      </div>

      <div className="hidden flex-col gap-3 lg:flex">
        <div className="grid grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))] items-end gap-3">
          <SearchBox value={filters.q} onChange={search} />
          {controls.category}
          {controls.location}
          {controls.status}
          {controls.sort}
        </div>
        {expanded ? (
          <div id={moreId} className="flex flex-wrap items-end gap-3 [&>div]:min-w-44">
            {showDepartment ? controls.department : null}
            {controls.severity}
            {controls.from}
            {controls.to}
            {controls.flags}
          </div>
        ) : null}
        <div className="flex items-center gap-1">
          <Button
            variant="quiet"
            aria-expanded={expanded}
            aria-controls={expanded ? moreId : undefined}
            onClick={() => setExpanded((value) => !value)}
            className="-ml-4"
          >
            <ChevronDown size={20} aria-hidden="true" className={`transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`} />
            {expanded ? 'Fewer filters' : `More filters${moreActive ? ` (${moreActive} on)` : ''}`}
          </Button>
          {activeCount ? (
            <Button variant="quiet" icon={X} onClick={clear}>
              Clear filters
            </Button>
          ) : null}
        </div>
      </div>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="Filters">
        <div className="flex flex-col gap-4">
          {controls.category}
          {controls.location}
          {controls.status}
          {showDepartment ? controls.department : null}
          {controls.severity}
          <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2">
            {controls.from}
            {controls.to}
          </div>
          {controls.flags}
          {controls.sort}
        </div>
        <div className="sticky bottom-0 -mx-5 -mb-5 flex gap-2 border-t border-line bg-surface px-5 py-3">
          <Button variant="secondary" className="flex-1" onClick={clear} disabled={!activeCount}>
            Clear filters
          </Button>
          <Button className="flex-1" onClick={() => setDialogOpen(false)}>
            Show issues
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
