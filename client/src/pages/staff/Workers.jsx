import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Wrench } from 'lucide-react'
import { useState } from 'react'
import { Button, EmptyState, ErrorState, FormError, PageHeader, Panel, SelectField, SkeletonList, TextField, useToast } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'

const TRADES = ['plumber', 'electrician', 'cleaner', 'gardener', 'general'].map((value) => ({
  value,
  label: value[0].toUpperCase() + value.slice(1),
}))
const BLANK = { name: '', email: '', phone: '', trade: '' }

export default function Workers() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState(BLANK)
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['issues', 'workers'], queryFn: () => api('/workers') })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['issues', 'workers'] })

  const add = useMutation({
    mutationFn: () => api('/workers', { method: 'POST', body: form }),
    onSuccess: () => {
      setForm(BLANK)
      toast('Worker added')
      refresh()
    },
  })
  const change = useMutation({
    mutationFn: ({ id, method, body }) => api(`/workers/${id}`, { method, body }),
    onError: (problem) => toast.error(problem.message),
    onSettled: refresh,
  })
  const field = (name) => ({
    value: form[name],
    error: add.error?.fields?.[name],
    onChange: (event) => setForm({ ...form, [name]: event.target.value }),
  })

  return (
    <>
      <PageHeader title="Workers">
        Plumbers, electricians and others who fix things. They need no account: each task reaches them by email as a private link.
      </PageHeader>
      <Panel className="mb-6 p-4">
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            add.mutate()
          }}
        >
          <TextField label="Name" {...field('name')} />
          <SelectField label="Kind of work" placeholder="Choose" options={TRADES} {...field('trade')} />
          <TextField label="Email" type="email" {...field('email')} />
          <TextField label="Mobile number" inputMode="numeric" {...field('phone')} />
          <div className="flex flex-col gap-2 sm:col-span-2">
            <FormError>{add.error?.message}</FormError>
            <Button type="submit" busy={add.isPending} className="self-start">
              Add worker
            </Button>
          </div>
        </form>
      </Panel>

      {isPending ? (
        <SkeletonList rows={4} className="h-16" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Wrench} title="No workers yet">
          Add a worker above, then forward an issue to them from the queue.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {data.items.map((worker) => (
            <li key={worker.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {worker.name}, <span className="capitalize">{worker.trade}</span>
                </p>
                <p className="text-sm break-all text-muted">
                  {worker.email} · {worker.phone}
                </p>
                <p className="text-sm font-semibold">
                  {worker.busyWith ? `Busy with ${worker.busyWith}` : worker.available ? 'Free' : 'Not available'}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => change.mutate({ id: worker.id, method: 'PATCH', body: { available: !worker.available } })}
              >
                {worker.available ? 'Mark not available' : 'Mark available'}
              </Button>
              <Button variant="quiet" onClick={() => change.mutate({ id: worker.id, method: 'DELETE' })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
