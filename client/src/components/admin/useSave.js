import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../ui/index.js'

const FIRST_PROBLEM = '[aria-invalid="true"], [role="group"][aria-describedby$="-error"] button'

// Saves a form in the campus setup screens. It keeps the server's message for each field,
// moves focus to the first field that needs fixing, and refreshes the lists that changed.
// done: the toast text, or a function that receives the response and returns it.
export function useSave(save, { refresh = [], done, onDone } = {}) {
  const form = useRef(null)
  const toast = useToast()
  const queryClient = useQueryClient()
  const [fixed, setFixed] = useState({})

  const mutation = useMutation({
    mutationFn: save,
    onMutate: () => setFixed({}),
    onSuccess: (data, variables) => {
      const message = typeof done === 'function' ? done(data, variables) : done
      if (message) toast(message)
      onDone?.(data, variables)
    },
    onSettled: () => refresh.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
  })
  const { error } = mutation

  useEffect(() => {
    if (error) form.current?.querySelector(FIRST_PROBLEM)?.focus()
  }, [error])

  return {
    form,
    submit: mutation.mutate,
    busy: mutation.isPending,
    message: error?.message,
    // A message disappears as soon as the person starts correcting that field.
    errors: Object.fromEntries(Object.entries(error?.fields ?? {}).filter(([name]) => !fixed[name])),
    touch: (name) => setFixed((current) => ({ ...current, [name]: true })),
    reset: mutation.reset,
  }
}
