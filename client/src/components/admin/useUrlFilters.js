import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

// Keeps filters in the address bar, so a filtered list can be bookmarked, shared and reloaded.
// Changing any filter goes back to page 1 unless the change is the page itself.
export function useUrlFilters(names) {
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(names.map((name) => [name, params.get(name) ?? '']))
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1)

  const set = useCallback(
    (patch, { replace = true } = {}) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (!('page' in patch)) next.delete('page')
          for (const [name, value] of Object.entries(patch)) {
            if (value === '' || value === null || value === undefined || (name === 'page' && value === 1)) next.delete(name)
            else next.set(name, String(value))
          }
          return next
        },
        { replace, preventScrollReset: true },
      ),
    [setParams],
  )

  return {
    filters,
    page,
    set,
    setPage: (value) => {
      set({ page: value }, { replace: false })
      window.scrollTo({ top: 0 })
    },
    clear: () => set(Object.fromEntries(names.map((name) => [name, '']))),
    active: names.some((name) => filters[name]),
  }
}
