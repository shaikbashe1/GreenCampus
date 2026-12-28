import { ChevronsLeftRight } from 'lucide-react'
import { useState } from 'react'

const TAG = 'pointer-events-none absolute top-3 rounded-md bg-surface px-2 py-0.5 text-sm font-semibold text-ink'

// Drag anywhere on the photo, or use the arrow keys. The hidden range input makes it a real slider
// for keyboards and screen readers; dragging is handled here because phones differ on range inputs.
export function BeforeAfter({ before, after }) {
  const [position, setPosition] = useState(50)

  const follow = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = ((event.clientX - box.left) / box.width) * 100
    setPosition(Math.round(Math.min(100, Math.max(0, share))))
  }

  return (
    <figure className="flex flex-col gap-2">
      <div
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          // A finger may only be starting to scroll, so on touch wait for a sideways move or a tap.
          if (event.pointerType === 'mouse') follow(event)
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}
        onClick={follow}
        className="relative aspect-4/3 w-full cursor-ew-resize touch-pan-y overflow-hidden rounded-xl border border-line bg-sunken select-none has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
      >
        <img src={after} alt="After the fix" draggable="false" className="absolute inset-0 size-full object-cover" />
        <img
          src={before}
          alt="Before the fix"
          draggable="false"
          className="absolute inset-0 size-full object-cover"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />
        <span className={`${TAG} left-3 ${position < 18 ? 'opacity-0' : ''}`}>Before</span>
        <span className={`${TAG} right-3 ${position > 82 ? 'opacity-0' : ''}`}>After</span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-surface"
          style={{ left: `${position}%` }}
        >
          <span className="absolute top-1/2 left-1/2 inline-flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line-strong bg-surface text-brand">
            <ChevronsLeftRight size={22} />
          </span>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          aria-label="Compare before and after"
          aria-valuetext={`${position}% before, ${100 - position}% after`}
          className="pointer-events-none absolute inset-0 size-full appearance-none opacity-0"
        />
      </div>
      <figcaption className="text-sm text-muted">Drag across the photo to compare.</figcaption>
    </figure>
  )
}
