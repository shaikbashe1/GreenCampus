import { useQueryClient } from '@tanstack/react-query'
import { Building2, CircleCheck, Clock, IdCard, KeyRound, Pencil, Plus, Trash2, UserRoundX } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { AssignHodDialog } from '../../components/admin/AssignHodDialog.jsx'
import { DepartmentDialog } from '../../components/admin/DepartmentDialog.jsx'
import { IdCardDialog } from '../../components/admin/IdCardDialog.jsx'
import { MoreMenu } from '../../components/admin/MoreMenu.jsx'
import { Notice } from '../../components/admin/Notice.jsx'
import { useDepartments } from '../../components/admin/useDepartments.js'
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, SampleTag, SkeletonList, useToast } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'

const listNames = (names) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names)

export default function Departments() {
  const { data, error, isPending, refetch } = useDepartments()
  const [open, setOpen] = useState({ kind: null, id: null })
  const queryClient = useQueryClient()
  const toast = useToast()

  const departments = data?.items ?? []
  const chosen = departments.find((department) => department.id === open.id) ?? null
  const close = () => setOpen({ kind: null, id: null })
  const refresh = () => ['admin', 'options', 'locations', 'map', 'approvals'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
  const withoutHod = departments.filter((department) => !department.isCommonArea && !department.hod)

  const run = (path, method, message) => async () => {
    await api(path, { method })
    toast(message)
    refresh()
  }

  return (
    <>
      <PageHeader
        title="Departments"
        actions={
          <Button icon={Plus} onClick={() => setOpen({ kind: 'add', id: null })}>
            Add department
          </Button>
        }
      >
        Each department has one HOD, who approves its people and gets its issues fixed.
      </PageHeader>

      {isPending ? (
        <SkeletonList rows={6} className="h-24" label="Loading departments" />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : departments.length === 0 ? (
        <EmptyState icon={Building2} title="No departments yet">
          Add the first department, then its places and its HOD.
        </EmptyState>
      ) : (
        <>
          {withoutHod.length ? (
            <Notice className="mb-4" title={`${withoutHod.length === 1 ? '1 department has' : `${withoutHod.length} departments have`} no HOD`}>
              Approvals and issues from {listNames(withoutHod.map((department) => department.code))} come to you until you assign one.
            </Notice>
          ) : null}
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {departments.map((department) => (
              <DepartmentRow key={department.id} department={department} onOpen={(kind) => setOpen({ kind, id: department.id })} />
            ))}
          </ul>
        </>
      )}

      <DepartmentDialog open={open.kind === 'add' || (open.kind === 'rename' && Boolean(chosen))} department={chosen} onClose={close} />
      <AssignHodDialog department={open.kind === 'assign' ? chosen : null} onClose={close} />
      <IdCardDialog person={open.kind === 'card' ? chosen?.hod : null} onClose={close} />
      <ConfirmDialog
        open={open.kind === 'link' && Boolean(chosen?.hod)}
        onClose={close}
        title={`Send ${chosen?.hod?.name} a new link?`}
        confirmLabel="Send password link"
        onConfirm={run(`/admin/users/${chosen?.hod?.id}/password-link`, 'POST', 'Password link sent')}
      >
        We will email {chosen?.hod?.email} a one-time link to choose a password. It works for 24 hours, and any earlier link stops working.
      </ConfirmDialog>
      <ConfirmDialog
        danger
        open={open.kind === 'remove' && Boolean(chosen?.hod)}
        onClose={close}
        title={`Remove ${chosen?.hod?.name} as HOD?`}
        confirmLabel="Remove HOD"
        onConfirm={run(`/admin/departments/${chosen?.id}/hod`, 'DELETE', 'HOD removed')}
      >
        Their account is deactivated and they are logged out. Issue history stays with {chosen?.code}. Until you assign a new HOD, its
        approvals and issues come to you.
      </ConfirmDialog>
      <ConfirmDialog
        danger
        open={open.kind === 'delete' && Boolean(chosen)}
        onClose={close}
        title={`Delete ${chosen?.name}?`}
        confirmLabel="Delete department"
        onConfirm={run(`/admin/departments/${chosen?.id}`, 'DELETE', 'Department deleted')}
      >
        This cannot be undone. A department can be deleted only when it has no accounts, places or issues.
      </ConfirmDialog>
    </>
  )
}

function DepartmentRow({ department, onOpen }) {
  const { id, name, code, hod, isCommonArea, counts } = department
  return (
    <li className="grid gap-4 px-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto_11.5rem] lg:items-center lg:gap-6 lg:px-5">
      <div className="min-w-0">
        <h2 className="text-lg">{name}</h2>
        {isCommonArea ? null : <p className="text-muted">{code}</p>}
      </div>

      <div className="min-w-0">
        {isCommonArea ? (
          <>
            <p className="font-semibold">Looked after by you</p>
            <p className="text-sm text-muted">Shared places have no HOD, so their issues come straight to you.</p>
          </>
        ) : hod ? (
          <Hod hod={hod} />
        ) : (
          <>
            <p className="font-semibold">No HOD yet</p>
            <p className="text-sm text-muted">You handle its approvals and issues for now.</p>
          </>
        )}
      </div>

      <ul className="flex gap-1 max-lg:-ml-2">
        {isCommonArea ? null : <Count value={counts.people} one="person" many="people" to={`/manage/users?department=${id}`} />}
        <Count value={counts.locations} one="place" many="places" to={`/manage/places?department=${id}`} />
        <Count value={counts.openIssues} one="open issue" many="open issues" to={`/manage/queue?department=${id}&status=open`} />
      </ul>

      <div className="flex items-center justify-between gap-2 lg:justify-end">
        {isCommonArea ? (
          <span />
        ) : (
          <Button variant={hod ? 'secondary' : 'primary'} onClick={() => onOpen('assign')} aria-label={`${hod ? 'Replace' : 'Assign'} HOD of ${name}`}>
            {hod ? 'Replace HOD' : 'Assign HOD'}
          </Button>
        )}
        <MoreMenu
          label={`More for ${name}`}
          items={[
            hod && { label: 'Send password link', icon: KeyRound, onClick: () => onOpen('link') },
            hod && { label: 'View HOD ID card', icon: IdCard, onClick: () => onOpen('card') },
            { label: 'Rename', icon: Pencil, onClick: () => onOpen('rename') },
            hod && { label: 'Remove HOD', icon: UserRoundX, danger: true, onClick: () => onOpen('remove') },
            !isCommonArea && { label: 'Delete department', icon: Trash2, danger: true, onClick: () => onOpen('delete') },
          ]}
        />
      </div>
    </li>
  )
}

function Hod({ hod }) {
  const Icon = hod.passwordSet ? CircleCheck : Clock
  return (
    <div className="flex items-start gap-3">
      <Avatar photo={hod.photo} name={hod.name} size="size-12" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 font-semibold">
          <span className="break-words">{hod.name}</span>
          {hod.isSample ? <SampleTag /> : null}
        </p>
        <p className="text-sm break-words text-muted">{hod.email}</p>
        <p className={`mt-0.5 inline-flex items-center gap-1.5 text-sm ${hod.passwordSet ? 'text-muted' : 'font-semibold text-pending'}`}>
          <Icon size={16} aria-hidden="true" />
          {hod.passwordSet ? 'Password set' : 'Has not set a password yet'}
        </p>
      </div>
    </div>
  )
}

function Count({ value, one, many, to }) {
  return (
    <li>
      <Link to={to} className="flex min-h-11 min-w-16 flex-col justify-center rounded-lg px-2 py-1 hover:bg-sunken">
        <span className="tabular font-display text-lg leading-tight font-semibold">{value}</span>
        <span className="text-sm whitespace-nowrap text-muted">{value === 1 ? one : many}</span>
      </Link>
    </li>
  )
}
