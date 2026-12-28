import { Suspense, useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import { SkeletonList } from '../components/ui/index.js'

export const SkipLink = () => (
  <a
    href="#content"
    className="sr-only z-50 rounded-lg bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
  >
    Skip to content
  </a>
)

// The page area. On navigation it scrolls to the top and moves focus, so screen readers notice the new page.
export function PageArea({ className = '' }) {
  const ref = useRef(null)
  const first = useRef(true)
  const { pathname } = useLocation()
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [pathname])
  return (
    <main id="content" ref={ref} tabIndex={-1} className={`outline-none ${className}`}>
      <Suspense fallback={<SkeletonList rows={4} label="Loading page" />}>
        <Outlet />
      </Suspense>
    </main>
  )
}
