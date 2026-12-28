import { ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import { useState } from 'react'
import { Dialog, IconButton } from '../ui/index.js'

// The first photo is large, the rest are thumbnails. Any of them opens full size.
export function IssuePhotos({ photos = [], alt = 'Photo of the problem' }) {
  const [open, setOpen] = useState(null)
  if (photos.length === 0) return null
  const name = (index) => (photos.length > 1 ? `${alt}, ${index + 1} of ${photos.length}` : alt)
  const step = (by) => setOpen((index) => (index + by + photos.length) % photos.length)

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen(0)}
        aria-label={`Open full size: ${name(0)}`}
        className="group relative aspect-4/3 w-full overflow-hidden rounded-xl border border-line bg-sunken"
      >
        <img src={photos[0]} alt={name(0)} className="size-full object-cover" />
        <span
          aria-hidden="true"
          className="absolute right-3 bottom-3 inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink"
        >
          <Expand size={18} />
        </span>
      </button>
      {photos.length > 1 ? (
        <ul className="grid grid-cols-3 gap-2">
          {photos.slice(1).map((photo, index) => (
            <li key={photo}>
              <button
                type="button"
                onClick={() => setOpen(index + 1)}
                aria-label={`Open full size: ${name(index + 1)}`}
                className="aspect-4/3 w-full overflow-hidden rounded-lg border border-line bg-sunken"
              >
                <img src={photo} alt={name(index + 1)} loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open === null ? '' : name(open)} wide>
        {open === null ? null : (
          <>
            <img src={photos[open]} alt={name(open)} className="max-h-[70dvh] w-full rounded-lg object-contain" />
            {photos.length > 1 ? (
              <div className="flex justify-center gap-2">
                <IconButton icon={ChevronLeft} label="Previous photo" onClick={() => step(-1)} className="border border-line-strong hover:bg-sunken" />
                <IconButton icon={ChevronRight} label="Next photo" onClick={() => step(1)} className="border border-line-strong hover:bg-sunken" />
              </div>
            ) : null}
          </>
        )}
      </Dialog>
    </div>
  )
}
