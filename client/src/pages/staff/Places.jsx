import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PlaceDialog } from '../../components/admin/PlaceDialog.jsx'
import { departmentOptions, useDepartments } from '../../components/admin/useDepartments.js'
import { useUrlFilters } from '../../components/admin/useUrlFilters.js'
import { Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, SelectField, SkeletonList, useToast } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { plural } from '../../lib/format.js'

export default function Places() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const { filters, set } = useUrlFilters(['department'])
  const departments = useDepartments()
  const places = useQuery({ queryKey: ['admin', 'locations'], queryFn: () => api('/admin/locations') })
  const [dialog, setDialog] = useState({ kind: null })
  const close = () => setDialog({ kind: null })
  const refresh = () => ['admin', 'locations', 'map'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))

  const switchPlace = useMutation({
    mutationFn: ({ place, active }) => api(`/admin/locations/${place.id}`, { method: 'PATCH', body: { active } }),
    onSuccess: (_, { place, active }) => toast(`${place.name} switched ${active ? 'on' : 'off'}`),
    onError: (error) => toast.error(error.message),
    onSettled: refresh,
  })

  const allDepartments = departments.data?.items ?? []
  const allPlaces = places.data?.items ?? []
  const shown = allDepartments.filter((department) => !filters.department || department.id === filters.department)
  const error = departments.error ?? places.error

  return (
    <>
      <PageHeader
        title="Places"
        actions={
          <Button icon={Plus} onClick={() => setDialog({ kind: 'edit', start: { department: filters.department } })}>
            Add place
          </Button>
        }
      >
        People choose from these when they report a problem. A new block gets its own tile on the campus map by itself.
      </PageHeader>

      <SelectField
        className="mb-6 max-w-sm"
        label="Department"
        placeholder="All departments"
        options={departmentOptions(allDepartments)}
        value={filters.department}
        onChange={(event) => set({ department: event.target.value })}
      />

      {departments.isPending || places.isPending ? (
        <SkeletonList rows={4} className="h-40" label="Loading places" />
      ) : error ? (
        <ErrorState
          error={error}
          onRetry={() => {
            departments.refetch()
            places.refetch()
          }}
        />
      ) : (
        <div className="flex flex-col gap-10">
          {shown.map((department) => {
            const mine = allPlaces.filter((place) => place.department.id === department.id)
            const blocks = [...new Set(mine.map((place) => place.block))]
            return (
              <section key={department.id}>
                <h2 className="mb-3 text-lg">{department.name}</h2>
                {blocks.length === 0 ? (
                  <EmptyState
                    icon={MapPin}
                    title="No places yet"
                    action={
                      <Button variant="secondary" onClick={() => setDialog({ kind: 'edit', start: { department: department.id } })}>
                        Add the first place
                      </Button>
                    }
                  >
                    Nobody can report a problem here until there is at least one place.
                  </EmptyState>
                ) : (
                  <div className="grid items-start gap-4 lg:grid-cols-2">
                    {blocks.map((block) => (
                      <div key={block} className="rounded-xl border border-line bg-surface">
                        <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 pr-2 pl-4">
                          <h3 className="text-base">{block}</h3>
                          <Button
                            variant="quiet"
                            icon={Plus}
                            aria-label={`Add a place in ${block}`}
                            onClick={() => setDialog({ kind: 'edit', start: { department: department.id, block } })}
                          >
                            Add
                          </Button>
                        </div>
                        <ul className="divide-y divide-line">
                          {mine
                            .filter((place) => place.block === block)
                            .map((place) => (
                              <PlaceRow
                                key={place.id}
                                place={place}
                                onEdit={() => setDialog({ kind: 'edit', place })}
                                onDelete={() => setDialog({ kind: 'delete', place })}
                                onSwitch={() => switchPlace.mutate({ place, active: !place.active })}
                              />
                            ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      <PlaceDialog
        open={dialog.kind === 'edit'}
        onClose={close}
        departments={allDepartments}
        places={allPlaces}
        start={dialog.start}
        place={dialog.place}
      />
      <ConfirmDialog
        danger
        open={dialog.kind === 'delete'}
        onClose={close}
        title={`Delete ${dialog.place?.name}?`}
        confirmLabel="Delete place"
        onConfirm={async () => {
          const { removed } = await api(`/admin/locations/${dialog.place.id}`, { method: 'DELETE' })
          toast(removed === 'deleted' ? 'Place deleted' : 'Place switched off, because it has past reports')
          refresh()
        }}
      >
        {dialog.place?.label} is removed from the report form, and its printed QR code stops working. This cannot be undone.
      </ConfirmDialog>
    </>
  )
}

// A place with reports can only be switched off, so past issues keep its name.
function PlaceRow({ place, onEdit, onDelete, onSwitch }) {
  return (
    <li className={`flex items-center justify-between gap-2 py-1.5 pr-2 pl-4 ${place.active ? '' : 'bg-sunken'}`}>
      <div className="min-w-0">
        <p className="font-semibold break-words">{place.name}</p>
        <p className="text-sm text-muted">
          {place.floor}
          {place.active ? '' : ', switched off'}
          {place.issueCount ? ', ' : ''}
          {place.issueCount ? (
            <Link to={`/manage/queue?location=${place.id}`} className="underline">
              {plural(place.issueCount, 'report')}
            </Link>
          ) : null}
        </p>
      </div>
      <div className="flex shrink-0">
        <Button variant="quiet" className="px-2.5" onClick={onEdit} aria-label={`Edit ${place.name}, ${place.floor}`}>
          Edit
        </Button>
        {place.active && place.issueCount === 0 ? (
          <Button variant="quiet" className="px-2.5" onClick={onDelete} aria-label={`Delete ${place.name}, ${place.floor}`}>
            Delete
          </Button>
        ) : (
          <Button variant="quiet" className="px-2.5" onClick={onSwitch} aria-label={`Switch ${place.active ? 'off' : 'on'} ${place.name}`}>
            {place.active ? 'Switch off' : 'Switch on'}
          </Button>
        )}
      </div>
    </li>
  )
}
