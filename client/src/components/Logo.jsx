import { Leaf } from 'lucide-react'

// A leaf on a green tile.
export function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight ${className}`}>
      <span className="inline-flex size-9 items-center justify-center rounded-xl bg-leaf text-on-leaf">
        <Leaf size={22} aria-hidden="true" />
      </span>
      GreenCampus
    </span>
  )
}
