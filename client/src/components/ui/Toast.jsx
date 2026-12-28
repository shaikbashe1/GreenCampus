import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const nextId = useRef(1)

  const dismiss = useCallback((id) => setItems((list) => list.filter((item) => item.id !== id)), [])
  const show = useCallback(
    (tone, message) => {
      const id = nextId.current++
      setItems((list) => [...list.slice(-2), { id, tone, message }])
      setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 5000)
    },
    [dismiss],
  )
  const toast = useMemo(
    () => Object.assign((message) => show('done', message), { error: (message) => show('error', message) }),
    [show],
  )

  return (
    <ToastContext value={toast}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
      >
        {items.map(({ id, tone, message }) => {
          const Icon = tone === 'error' ? CircleAlert : CircleCheck
          return (
            <div
              key={id}
              className="pointer-events-auto flex w-full max-w-sm animate-[gc-rise_160ms_ease-out] items-center gap-3 rounded-lg border border-line-strong bg-surface py-1.5 pr-1 pl-4 shadow-lg md:w-auto md:min-w-72"
            >
              <Icon size={22} className={`shrink-0 ${tone === 'error' ? 'text-urgent' : 'text-resolved'}`} aria-hidden="true" />
              <span className="flex-1 py-1.5 font-medium">{message}</span>
              <button
                type="button"
                onClick={() => dismiss(id)}
                aria-label="Dismiss"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext>
  )
}

// const toast = useToast(); toast('Report sent'); toast.error(error.message)
export const useToast = () => useContext(ToastContext)
