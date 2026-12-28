import { Camera, ImagePlus, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { MAX_UPLOAD_BYTES, shrinkPhoto } from '../../lib/image.js'
import { Button } from './Button.jsx'
import { FieldError } from './Fields.jsx'

const hasTouch = () => window.matchMedia('(pointer: coarse)').matches

// value is always an array of File. `camera` is "environment" (back) or "user" (selfie).
export function PhotoInput({ label, hint, value, onChange, max = 1, error, camera = 'environment', previewClass = 'aspect-4/3' }) {
  const id = useId()
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const [problem, setProblem] = useState(null)
  const [working, setWorking] = useState(false)
  const touch = useMemo(hasTouch, [])

  const previews = useMemo(() => value.map((file) => ({ file, url: URL.createObjectURL(file) })), [value])
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews])

  const add = async (files) => {
    const chosen = [...files]
    if (chosen.length === 0) return
    setProblem(null)
    if (chosen.some((file) => !file.type.startsWith('image/'))) {
      setProblem('Choose a photo. Other file types are not accepted.')
      return
    }
    setWorking(true)
    const ready = await Promise.all(chosen.map(shrinkPhoto))
    setWorking(false)
    if (ready.some((file) => file.size > MAX_UPLOAD_BYTES)) {
      setProblem('That photo is larger than 5 MB. Choose a smaller one.')
      return
    }
    onChange(max === 1 ? ready.slice(0, 1) : [...value, ...ready].slice(0, max))
  }
  const pick = (event) => {
    add(event.target.files)
    event.target.value = ''
  }
  const message = problem ?? error
  const full = value.length >= max && max > 1

  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={[hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(' ') || undefined}
      className="flex flex-col gap-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (!full) add(event.dataTransfer.files)
      }}
    >
      <span id={`${id}-label`} className="text-base font-semibold">
        {label}
      </span>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}

      {previews.length ? (
        <ul className={`grid gap-2 ${max > 1 ? 'grid-cols-2 sm:grid-cols-3' : 'max-w-md grid-cols-1'}`}>
          {previews.map(({ url }, index) => (
            <li key={url} className={`relative overflow-hidden rounded-lg border border-line bg-sunken ${previewClass}`}>
              <img src={url} alt={`Preview of photo ${index + 1}`} className="size-full object-contain" />
              <button
                type="button"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => onChange(value.filter((_, position) => position !== index))}
                className="absolute top-1 right-1 inline-flex size-11 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink hover:bg-sunken"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {full ? null : (
        <div
          className={`flex flex-wrap items-center gap-2 rounded-lg ${previews.length ? '' : `border border-dashed p-4 ${message ? 'border-urgent' : 'border-line-strong'}`}`}
        >
          {touch ? (
            <Button variant={previews.length ? 'secondary' : 'primary'} icon={Camera} busy={working} onClick={() => cameraRef.current.click()}>
              {!previews.length ? 'Take photo' : max > 1 ? 'Take another photo' : 'Retake photo'}
            </Button>
          ) : null}
          <Button
            variant={touch || previews.length ? 'secondary' : 'primary'}
            icon={ImagePlus}
            busy={working && !touch}
            onClick={() => galleryRef.current.click()}
          >
            {previews.length ? (max > 1 ? 'Add another photo' : 'Change photo') : touch ? 'Choose from gallery' : 'Choose photo'}
          </Button>
          {!touch && !previews.length ? <span className="text-sm text-muted">or drop it here</span> : null}
        </div>
      )}
      <input ref={cameraRef} type="file" accept="image/*" capture={camera} onChange={pick} className="hidden" tabIndex={-1} aria-hidden="true" />
      <input ref={galleryRef} type="file" accept="image/*" multiple={max > 1} onChange={pick} className="hidden" tabIndex={-1} aria-hidden="true" data-photo-input />
      <FieldError id={`${id}-error`}>{message}</FieldError>
    </div>
  )
}
