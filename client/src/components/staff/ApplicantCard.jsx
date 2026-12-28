import { Expand, UserCheck, UserX } from 'lucide-react'
import { useState } from 'react'
import { ROLE_LABELS } from '../../lib/constants.js'
import { formatDate, timeAgo } from '../../lib/format.js'
import { Avatar, Button, Dialog, Panel, SampleTag } from '../ui/index.js'

const Detail = ({ label, children }) =>
  children ? (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t border-line py-2">
      <dt className="text-sm leading-6 text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  ) : null

// The private route checks who is asking every time, so this image never has a public address.
function IdCard({ person }) {
  const [open, setOpen] = useState(false)
  if (!person.hasIdCard) return <p className="rounded-lg bg-sunken p-4 text-muted">There is no ID card stored for this account.</p>
  const image = { src: `/api/id-documents/${person.id}`, alt: `College ID card of ${person.name}` }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Enlarge the ID card of ${person.name}`}
        className="relative aspect-8/5 w-full overflow-hidden rounded-lg border border-line-strong bg-sunken"
      >
        <img {...image} loading="lazy" className="size-full object-contain" />
        <span aria-hidden="true" className="absolute right-2 bottom-2 inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-surface">
          <Expand size={18} />
        </span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`ID card of ${person.name}`} wide>
        <img {...image} className="max-h-[70dvh] w-full rounded-lg object-contain" />
      </Dialog>
    </>
  )
}

// Someone waiting: the ID card beside what they typed, so the two can be compared.
export function ApplicantCard({ person, showDepartment, selected, onSelect, onApprove, onReject, busy }) {
  return (
    <Panel as="li" className={`p-4 ${selected ? 'border-leaf ring-1 ring-leaf' : ''}`}>
      <div className="mb-3 flex items-start gap-3">
        <label className="-m-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <input type="checkbox" checked={selected} onChange={(event) => onSelect(event.target.checked)} className="size-5 accent-leaf" />
          <span className="sr-only">Select {person.name}</span>
        </label>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg break-words">{person.name}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {ROLE_LABELS[person.role]}, applied {timeAgo(person.createdAt)}
            {person.isSample ? <SampleTag /> : null}
          </p>
        </div>
        {person.photo ? <Avatar photo={person.photo} name={person.name} size="size-16" /> : null}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <IdCard person={person} />
        <dl className="border-b border-line">
          <Detail label="Roll number">{person.rollNo}</Detail>
          <Detail label="Registration no.">{person.regNo}</Detail>
          <Detail label="Department">
            {person.department?.name}
            {showDepartment && !person.departmentHasHod ? (
              <span className="block text-sm font-semibold text-brand">No HOD yet, so this is yours</span>
            ) : null}
          </Detail>
          <Detail label="Mobile">{person.mobile}</Detail>
          <Detail label="Email">{person.email}</Detail>
          <Detail label="College email">{person.collegeEmail}</Detail>
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 sm:justify-end">
        <Button variant="danger" icon={UserX} onClick={onReject} className="flex-1 sm:flex-none">
          Reject
        </Button>
        <Button icon={UserCheck} busy={busy} onClick={onApprove} className="flex-1 sm:flex-none">
          Approve
        </Button>
      </div>
    </Panel>
  )
}

// Someone already approved or rejected. The ID card is gone once an account is approved.
export function DecidedRow({ person }) {
  return (
    <li className="flex items-start gap-3 border-b border-line py-3">
      <Avatar photo={person.photo} name={person.name} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{person.name}</p>
        <p className="text-sm break-words text-muted">
          {[ROLE_LABELS[person.role], person.department?.code, person.rollNo ?? person.regNo, person.email].filter(Boolean).join(', ')}
        </p>
        {person.accountStatus === 'rejected' ? <p className="mt-1 break-words">Reason: {person.rejectReason}</p> : null}
      </div>
      <p className="shrink-0 text-sm text-muted">
        {person.accountStatus === 'active' ? `Approved ${formatDate(person.approvedAt)}` : 'Can apply again'}
      </p>
    </li>
  )
}
