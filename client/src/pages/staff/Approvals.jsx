import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SearchX, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApplicantCard, DecidedRow } from '../../components/staff/ApplicantCard.jsx'
import { RejectDialog } from '../../components/staff/RejectDialog.jsx'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  SelectField,
  SkeletonList,
  TextField,
  useToast,
} from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { plural } from '../../lib/format.js'

const TABS = [
  { status: 'pending_approval', label: 'Waiting' },
  { status: 'active', label: 'Approved' },
  { status: 'rejected', label: 'Rejected' },
]
const EMPTY = {
  pending_approval: ['Nobody is waiting', 'New students and faculty appear here when they sign up, with their ID card to check.'],
  active: ['Nobody is approved yet', 'People appear here after you approve them in the Waiting tab.'],
  rejected: ['Nobody has been rejected', 'People you reject appear here with your reason. They can correct their details and apply again.'],
}

export default function Approvals() {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const isAdmin = user.role === 'campus_admin'

  // The tab, search, department and page live in the address, so links and the Back button work.
  const [params, setParams] = useSearchParams()
  const status = TABS.some((tab) => tab.status === params.get('status')) ? params.get('status') : 'pending_approval'
  const q = params.get('q') ?? ''
  const department = params.get('department') ?? ''
  const page = Number(params.get('page')) || 1
  const change = (patch) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries({ page: '', ...patch })) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next)
  }

  const [search, setSearch] = useState(q)
  const [checked, setChecked] = useState([])
  const [rejecting, setRejecting] = useState(null)
  const [confirmingBulk, setConfirmingBulk] = useState(false)
  useEffect(() => setSearch(q), [q])
  useEffect(() => setChecked([]), [status, q, department, page])

  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['approvals', { status, q, department, page }],
    queryFn: ({ signal }) => api('/approvals', { query: { status, q, department, page }, signal }),
    placeholderData: keepPreviousData,
  })
  const options = useQuery({ queryKey: ['options'], queryFn: () => api('/public/options'), enabled: isAdmin })

  // Also refreshes the number beside Approvals in the menu.
  const refresh = () => {
    for (const key of ['approvals', 'notifications', 'admin']) queryClient.invalidateQueries({ queryKey: [key] })
  }
  const approve = useMutation({
    mutationFn: (person) => api(`/approvals/${person.id}/approve`, { method: 'POST' }),
    onSuccess: (_, person) => {
      setChecked((ids) => ids.filter((id) => id !== person.id))
      toast(`${person.name} approved`)
    },
    onError: (problem) => toast.error(problem.message),
    onSettled: refresh,
  })

  const people = data?.items ?? []
  const waiting = status === 'pending_approval'
  // Someone else may have approved a person since the box was ticked.
  const chosen = checked.filter((id) => people.some((person) => person.id === id))
  const allChosen = people.length > 0 && chosen.length === people.length
  const bulkLabel = `Approve ${plural(chosen.length, 'account')}`

  const approveChosen = async () => {
    const { approved, skipped } = await api('/approvals/bulk-approve', { method: 'POST', body: { ids: chosen } })
    setChecked([])
    refresh()
    toast(`${plural(approved, 'account')} approved${skipped ? `, ${skipped} skipped because they were already decided` : ''}`)
  }

  let results
  if (isPending) results = <SkeletonList rows={3} className="h-56" label="Loading accounts" />
  else if (error) results = <ErrorState error={error} onRetry={refetch} />
  else if (people.length === 0 && (q || department)) {
    results = (
      <EmptyState
        icon={SearchX}
        title="Nobody matches this search"
        action={
          <Button variant="secondary" onClick={() => change({ q: '', department: '' })}>
            Clear search
          </Button>
        }
      >
        Check the spelling, or look in another tab.
      </EmptyState>
    )
  } else if (people.length === 0) {
    results = (
      <EmptyState icon={UserCheck} title={EMPTY[status][0]}>
        {EMPTY[status][1]}
      </EmptyState>
    )
  } else if (waiting) {
    results = (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={allChosen}
              onChange={(event) => setChecked(event.target.checked ? people.map((person) => person.id) : [])}
              className="ml-3 size-5 accent-leaf"
            />
            Select all on this page
          </label>
          {chosen.length ? <Button onClick={() => setConfirmingBulk(true)}>{bulkLabel}</Button> : null}
        </div>
        <ul className="flex flex-col gap-4">
          {people.map((person) => (
            <ApplicantCard
              key={person.id}
              person={person}
              showDepartment={isAdmin}
              selected={chosen.includes(person.id)}
              onSelect={(on) => setChecked(on ? [...chosen, person.id] : chosen.filter((id) => id !== person.id))}
              busy={approve.isPending && approve.variables?.id === person.id}
              onApprove={() => approve.mutate(person)}
              onReject={() => setRejecting(person)}
            />
          ))}
        </ul>
      </>
    )
  } else {
    results = (
      <ul className="border-t border-line">
        {people.map((person) => (
          <DecidedRow key={person.id} person={person} />
        ))}
      </ul>
    )
  }

  return (
    <>
      <PageHeader title="Approvals">Check that the ID card matches the details, then approve or reject the account.</PageHeader>

      <nav aria-label="Account status" className="mb-4 border-b border-line">
        <ul className="flex gap-1">
          {TABS.map((tab) => (
            <li key={tab.status}>
              <Link
                to={`?status=${tab.status}`}
                aria-current={tab.status === status ? 'page' : undefined}
                className={`-mb-px inline-flex min-h-11 items-center border-b-3 px-3 ${
                  tab.status === status ? 'border-leaf font-bold text-brand' : 'border-transparent font-medium text-muted hover:text-ink'
                }`}
              >
                {tab.label}
                {tab.status === 'pending_approval' && data ? ` (${data.pendingCount})` : ''}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          change({ q: search.trim() })
        }}
        className="mb-5 flex flex-wrap items-end gap-3"
      >
        <TextField
          label="Search"
          placeholder="Name, email or roll number"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-0 flex-1 basis-56"
        />
        {isAdmin ? (
          <SelectField
            label="Department"
            placeholder="All departments"
            options={(options.data?.departments ?? []).map((item) => ({ value: item.id, label: item.name }))}
            value={department}
            onChange={(event) => change({ department: event.target.value })}
            className="flex-1 basis-48"
          />
        ) : null}
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {results}
      {data ? (
        <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(next) => change({ page: String(next) })} noun="account" />
      ) : null}

      <ConfirmDialog
        open={confirmingBulk}
        onClose={() => setConfirmingBulk(false)}
        title={`${bulkLabel}?`}
        confirmLabel={bulkLabel}
        onConfirm={approveChosen}
      >
        They can start reporting straight away, and their ID card images are deleted.
      </ConfirmDialog>

      <RejectDialog
        person={rejecting}
        onClose={() => setRejecting(null)}
        onDone={() => {
          setRejecting(null)
          refresh()
          toast('Account rejected')
        }}
        onConflict={(problem) => {
          setRejecting(null)
          refresh()
          toast.error(problem.message)
        }}
      />
    </>
  )
}
