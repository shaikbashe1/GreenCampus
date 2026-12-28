import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button, IconButton } from './Button.jsx'
import { FormError } from './Fields.jsx'

// A native dialog: focus stays inside, Escape closes it, and focus returns to the button that opened it.
export function Dialog({ open, onClose, title, children, wide = false }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-ink ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      {open ? (
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="pt-2 text-lg">
              {title}
            </h2>
            <IconButton icon={X} label="Close" onClick={onClose} className="text-muted hover:bg-sunken" />
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}

// Asks before something that cannot be undone. `onConfirm` may be async; errors are shown in the dialog.
export function ConfirmDialog({ open, onClose, title, children, confirmLabel, onConfirm, danger = false }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const close = () => {
    setError(null)
    onClose()
  }
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      close()
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onClose={close} title={title}>
      <div className="text-base">{children}</div>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={confirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  )
}
