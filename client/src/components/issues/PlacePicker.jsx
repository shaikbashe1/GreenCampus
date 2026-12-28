import { ChevronRight, MapPin } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ErrorState, FieldError, SkeletonList } from '../ui/index.js'
import { useLocations } from './IssueFilters.jsx'
import { groupPlaces } from './places.js'

// Asks one short question at a time: department, block, floor, room. Questions with a single answer
// are skipped. `value` is a location id; onChange gets the new id, or '' while it is being changed.
export function PlacePicker({ value, onChange, ownDepartment, error }) {
  const { data, error: loadError, isPending, refetch } = useLocations()
  const [path, setPath] = useState({ department: '', block: '', floor: '' })
  const question = useRef(null)
  const moved = useRef(false)

  // The person's own department first, then the rest, then common areas.
  const departments = useMemo(() => {
    const rank = (item) => (item.id === ownDepartment ? 0 : item.isCommonArea ? 2 : 1)
    return (data?.departments ?? []).filter((item) => item.locations.length).sort((a, b) => rank(a) - rank(b))
  }, [data, ownDepartment])

  const chosen = useMemo(() => {
    for (const department of departments) {
      const place = department.locations.find((item) => item.id === value)
      if (place) return { department, place }
    }
    return null
  }, [departments, value])

  useEffect(() => {
    if (moved.current) question.current?.focus()
    moved.current = false
  }, [path, value])

  if (isPending) return <SkeletonList rows={4} className="h-14" label="Loading places" />
  if (loadError) return <ErrorState error={loadError} onRetry={refetch} title="The list of places did not load" />

  if (chosen) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-leaf bg-leaf-tint py-2 pr-2 pl-4">
        <MapPin size={22} className="shrink-0 text-brand" aria-hidden="true" />
        <p ref={question} tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <span className="block font-semibold">{chosen.place.label}</span>
          <span className="block text-sm text-muted">{chosen.department.name}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            moved.current = true
            setPath({ department: '', block: '', floor: '' })
            onChange('')
          }}
          className="min-h-11 rounded-lg px-3 font-semibold text-brand hover:bg-surface"
        >
          Change
        </button>
      </div>
    )
  }

  const department = departments.find((item) => item.id === path.department)
  const blocks = department ? groupPlaces(department.locations, 'block') : []
  const block = blocks.length === 1 ? blocks[0] : blocks.find(([name]) => name === path.block)
  const floors = block ? groupPlaces(block[1], 'floor') : []
  const floor = floors.length === 1 ? floors[0] : floors.find(([name]) => name === path.floor)

  let level
  if (!department) {
    level = {
      title: 'Which department is it in?',
      options: departments.map((item) => ({
        key: item.id,
        label: item.name,
        hint: item.id === ownDepartment ? 'Your department' : item.isCommonArea ? 'Library, canteen, hostels, grounds' : null,
        choose: () => setPath({ department: item.id, block: '', floor: '' }),
      })),
    }
  } else if (!block) {
    level = {
      title: 'Which block?',
      options: blocks.map(([name]) => ({ key: name, label: name, choose: () => setPath({ ...path, block: name, floor: '' }) })),
    }
  } else if (!floor) {
    level = {
      title: 'Which floor?',
      options: floors.map(([name]) => ({ key: name, label: name, choose: () => setPath({ ...path, floor: name }) })),
    }
  } else {
    level = {
      title: 'Which room or spot?',
      options: floor[1].map((place) => ({ key: place.id, label: place.name, choose: () => onChange(place.id) })),
    }
  }

  // What has been answered so far. Tapping one goes back to that question.
  const trail = [
    department && { label: department.isCommonArea ? department.name : department.code, back: { department: '', block: '', floor: '' } },
    department && blocks.length > 1 && path.block && { label: path.block, back: { ...path, block: '', floor: '' } },
    block && floors.length > 1 && path.floor && { label: path.floor, back: { ...path, floor: '' } },
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-3">
      {trail.length ? (
        <nav aria-label="Place so far">
          <ol className="flex flex-wrap items-center gap-1">
            {trail.map(({ label, back }) => (
              <li key={label} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`${label}. Change this`}
                  onClick={() => {
                    moved.current = true
                    setPath(back)
                  }}
                  className="min-h-11 rounded-lg px-2 font-semibold text-brand underline decoration-line-strong underline-offset-4 hover:bg-leaf-tint"
                >
                  {label}
                </button>
                <ChevronRight size={18} className="text-muted" aria-hidden="true" />
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <h3 ref={question} tabIndex={-1} className="font-sans text-base font-semibold tracking-normal text-ink outline-none">
        {level.title}
      </h3>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {level.options.map(({ key, label, hint, choose }) => (
          <li key={key}>
            <button
              type="button"
              onClick={() => {
                moved.current = true
                choose()
              }}
              className={`flex h-full min-h-14 w-full flex-col justify-center rounded-lg border bg-surface px-3 py-2 text-left hover:bg-sunken ${error ? 'border-urgent' : 'border-line-strong'}`}
            >
              <span className="font-semibold">{label}</span>
              {hint ? <span className="text-sm text-muted">{hint}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <FieldError>{error}</FieldError>
    </div>
  )
}
