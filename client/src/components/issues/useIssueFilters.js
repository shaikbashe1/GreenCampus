import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

const KEYS = [
  'category',
  'status',
  'location',
  'block',
  'department',
  'severity',
  'from',
  'to',
  'q',
  'overdue',
  'verified',
  'sort',
]

// Keeps the issue filters in the address bar, so a filtered list can be shared, reloaded and returned to.
// Other values in the address, such as the issue open in the queue, are left alone.
export function useIssueFilters() {
  const [params, setParams] = useSearchParams()

  const filters = useMemo(() => Object.fromEntries(KEYS.map((key) => [key, params.get(key) ?? ''])), [params])
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  // set({ category: 'water', block: '' }) changes several at once. Blank or false removes a filter.
  const set = useCallback(
    (patch) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(patch)) {
            if (value === '' || value === false || value === null || value === undefined) next.delete(key)
            else next.set(key, value === true ? '1' : String(value))
          }
          next.delete('page')
          return next
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  )

  // Removes every filter but keeps the chosen order.
  const clear = useCallback(
    () => set(Object.fromEntries(KEYS.filter((key) => key !== 'sort').map((key) => [key, '']))),
    [set],
  )

  const setPage = useCallback(
    (next) =>
      setParams((current) => {
        const copy = new URLSearchParams(current)
        if (next > 1) copy.set('page', String(next))
        else copy.delete('page')
        return copy
      }),
    [setParams],
  )

  const query = useMemo(() => {
    const chosen = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
    return page > 1 ? { ...chosen, page } : chosen
  }, [filters, page])

  const activeCount = KEYS.filter((key) => key !== 'sort' && filters[key] !== '').length

  return { filters, query, set, clear, activeCount, page, setPage }
}
