import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Trash2, UserCheck, UserRoundCheck, UserRoundX, Users } from 'lucide-react'
import { useCallback, useState } from 'react'
import { ACCOUNT_STATE_OPTIONS, AccountState } from '../../components/admin/AccountState.jsx'
import { MoreMenu } from '../../components/admin/MoreMenu.jsx'
import { SearchField } from '../../components/admin/SearchField.jsx'
import { departmentOptions, useDepartments } from '../../components/admin/useDepartments.js'
import { useUrlFilters } from '../../components/admin/useUrlFilters.js'
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  SampleTag,
  SelectField,
  SkeletonList,
  useToast,
} from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { ROLE_LABELS, isReporter } from '../../lib/constants.js'

const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))

export default function People() {
  const { user: me } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { filters, page, set, setPage, clear, active } = useUrlFilters(['q', 'role', 'department', 'status'])
  const search = useCallback((q) => set({ q }), [set])
  const departments = useDepartments()
  const [dialog, setDialog] = useState({ kind: null, person: null })
  const { person } = dialog
  const close = () => setDialog({ kind: null, person: null })

  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin', 'users', filters, page],
    queryFn: () => api('/admin/users', { query: { ...filters, page } }),
    placeholderData: keepPreviousData,
  })
  const refresh = () => ['admin', 'approvals', 'notifications'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))

  const reactivate = useMutation({
    mutationFn: (id) => api(`/admin/users/${id}/reactivate`, { method: 'POST' }),
    onSuccess: ({ user }) => toast(user.accountStatus === 'active' ? 'Account reactivated' : 'Account reactivated. It still needs approval.'),
    onError: (problem) => toast.error(problem.message),
    onSettled: refresh,
  })

  // Nobody can act on their own account here.
  const actionsFor = (item) => {
    if (item.id === me.id) return []
    const off = item.accountStatus === 'deactivated'
    return [
      item.accountStatus === 'pending_approval' && {
        label: 'Review application',
        icon: UserCheck,
        to: `/manage/approvals?q=${encodeURIComponent(item.email)}`,
      },
      !off && { label: 'Send password link', icon: KeyRound, onClick: () => setDialog({ kind: 'link', person: item }) },
      !off && { label: 'Deactivate account', icon: UserRoundX, danger: true, onClick: () => setDialog({ kind: 'deactivate', person: item }) },
      off && { label: 'Reactivate account', icon: UserRoundCheck, onClick: () => reactivate.mutate(item.id) },
      // The server refuses this for anyone who was ever approved.
      isReporter(item) &&
        item.accountStatus !== 'active' &&
        !item.approvedAt && { label: 'Delete account', icon: Trash2, danger: true, onClick: () => setDialog({ kind: 'delete', person: item }) },
    ]
  }

  return (
    <>
      <PageHeader title="People">Everyone with an account. Mobile and ID numbers are private, so share them with care.</PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SearchField label="Search" placeholder="Name, email or number" value={filters.q} onChange={search} />
        <SelectField
          label="Role"
          placeholder="All roles"
          options={ROLE_OPTIONS}
          value={filters.role}
          onChange={(event) => set({ role: event.target.value })}
        />
        <SelectField
          label="Department"
          placeholder="All departments"
          options={departmentOptions(departments.data?.items, { commonAreas: false })}
          value={filters.department}
          onChange={(event) => set({ department: event.target.value })}
        />
        <SelectField
          label="Account"
          placeholder="Any state"
          options={ACCOUNT_STATE_OPTIONS}
          value={filters.status}
          onChange={(event) => set({ status: event.target.value })}
        />
      </div>

      {isPending ? (
        <SkeletonList rows={6} className="h-20" label="Loading people" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={active ? 'Nobody matches these filters' : 'No accounts yet'}
          action={
            active ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null
          }
        >
          {active ? 'Try a shorter search or remove a filter.' : 'Students and faculty appear here when they sign up.'}
        </EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.items.map((item) => (
              <PersonRow key={item.id} person={item} isMe={item.id === me.id} actions={actionsFor(item)} />
            ))}
          </ul>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} noun="account" />
        </>
      )}

      <ConfirmDialog
        open={dialog.kind === 'link'}
        onClose={close}
        title={`Send ${person?.name} a password link?`}
        confirmLabel="Send password link"
        onConfirm={async () => {
          await api(`/admin/users/${person.id}/password-link`, { method: 'POST' })
          toast('Password link sent')
          refresh()
        }}
      >
        Use this when someone forgot their password. We email {person?.email} a one-time link that works for 24 hours. If email is not set up
        yet, copy the link from the email outbox.
      </ConfirmDialog>
      <ConfirmDialog
        danger
        open={dialog.kind === 'deactivate'}
        onClose={close}
        title={`Deactivate ${person?.name}?`}
        confirmLabel="Deactivate account"
        onConfirm={async () => {
          await api(`/admin/users/${person.id}/deactivate`, { method: 'POST' })
          toast('Account deactivated')
          refresh()
        }}
      >
        They are logged out now and cannot log in again. Their past reports stay, and you can reactivate the account later.
        {person?.role === 'hod' ? ` ${person.department?.code} will have no HOD until you assign one.` : ''}
      </ConfirmDialog>
      <ConfirmDialog
        danger
        open={dialog.kind === 'delete'}
        onClose={close}
        title={`Delete ${person?.name}'s account?`}
        confirmLabel="Delete account"
        onConfirm={async () => {
          await api(`/admin/users/${person.id}`, { method: 'DELETE' })
          toast('Account deleted')
          refresh()
        }}
      >
        Use this for a fake or mistaken sign-up. The account and its ID card are removed for good, and the email, mobile number and roll or
        registration number can be used to sign up again.
      </ConfirmDialog>
    </>
  )
}

// One row: stacked on a phone, four columns on a desktop.
function PersonRow({ person, isMe, actions }) {
  return (
    <li className="flex items-start gap-3 px-4 py-4">
      <Avatar photo={person.photo} name={person.name} />
      <div className="grid min-w-0 flex-1 gap-x-4 gap-y-2 lg:grid-cols-[1.2fr_1.4fr_0.8fr_1fr]">
        <div className="min-w-0">
          <p className="font-semibold break-words">
            {person.name} {isMe ? <span className="font-normal text-muted">(you)</span> : null} {person.isSample ? <SampleTag /> : null}
          </p>
          <p className="text-sm text-muted">{[ROLE_LABELS[person.role], person.department?.code].filter(Boolean).join(', ')}</p>
        </div>
        <div className="min-w-0">
          <p className="break-all">{person.email}</p>
          {person.collegeEmail ? <p className="text-sm break-all text-muted">{person.collegeEmail}</p> : null}
          {person.mobile ? <p className="tabular text-sm text-muted">{person.mobile}</p> : null}
        </div>
        <p className="tabular break-words">{person.rollNo ?? person.regNo}</p>
        <div>
          <AccountState status={person.accountStatus} />
          {person.accountStatus === 'active' && !person.passwordSet ? <p className="text-sm text-muted">Has not set a password yet</p> : null}
        </div>
      </div>
      <div className="size-11 shrink-0">
        <MoreMenu label={`Actions for ${person.name}`} items={actions} />
      </div>
    </li>
  )
}
