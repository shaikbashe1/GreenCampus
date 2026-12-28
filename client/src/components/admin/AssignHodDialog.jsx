import { useQuery } from '@tanstack/react-query'
import { CircleCheck, UserCheck, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { api, toFormData } from '../../lib/api.js'
import {
  Avatar,
  Button,
  ButtonLink,
  ChoiceField,
  Dialog,
  ErrorState,
  FieldError,
  FormError,
  PhotoInput,
  SkeletonList,
  TextField,
} from '../ui/index.js'
import { Notice } from './Notice.jsx'
import { useSave } from './useSave.js'

const WAYS = [
  { value: 'promote', label: 'Promote a faculty member', hint: 'Keeps their account and password', icon: UserCheck },
  { value: 'create', label: 'Create a new account', hint: 'They set a password from an emailed link', icon: UserPlus },
]
const REFRESH = [['admin'], ['approvals'], ['notifications']]

export function AssignHodDialog({ department, onClose }) {
  return (
    <Dialog
      wide
      open={Boolean(department)}
      onClose={onClose}
      title={department ? `${department.hod ? 'Replace the' : 'Assign an'} HOD of ${department.name}` : ''}
    >
      {department ? <AssignHod key={department.id} department={department} onClose={onClose} /> : null}
    </Dialog>
  )
}

function AssignHod({ department, onClose }) {
  const [chosenWay, setChosenWay] = useState(null)
  const [assigned, setAssigned] = useState(null)
  // Remembered from when the dialog opened, because the list refreshes with the new HOD after saving.
  const [previous] = useState(department.hod)
  const faculty = useQuery({
    queryKey: ['admin', 'departments', department.id, 'faculty'],
    queryFn: () => api(`/admin/departments/${department.id}/faculty`),
    enabled: !assigned,
  })

  if (assigned) return <Assigned department={department} hod={assigned.hod} promoted={assigned.promoted} onClose={onClose} />
  if (faculty.isPending) return <SkeletonList rows={3} className="h-14" label="Loading faculty" />
  if (faculty.error) return <ErrorState error={faculty.error} onRetry={faculty.refetch} />

  const people = faculty.data.items
  const way = chosenWay ?? (people.length ? 'promote' : 'create')
  const shared = {
    department,
    label: previous ? 'Replace HOD' : 'Assign HOD',
    done: previous ? 'HOD replaced' : 'HOD assigned',
    replace: Boolean(department.hod),
    onClose,
  }

  return (
    <div className="flex flex-col gap-5">
      {department.hod ? (
        <Notice urgent title={`${department.hod.name} is the HOD now`}>
          Their account will be deactivated and they will be logged out. All issue history stays with {department.code}.
        </Notice>
      ) : null}
      <ChoiceField
        legend="How do you want to add the HOD?"
        name="way"
        options={WAYS}
        value={way}
        onChange={setChosenWay}
        columns="grid-cols-1 sm:grid-cols-2"
      />
      {way === 'promote' ? (
        <PromoteForm {...shared} people={people} onAssigned={(hod) => setAssigned({ hod, promoted: true })} />
      ) : (
        <CreateForm {...shared} onAssigned={(hod) => setAssigned({ hod, promoted: false })} />
      )}
    </div>
  )
}

function Actions({ label, busy, onClose, disabled }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" busy={busy} disabled={disabled}>
        {label}
      </Button>
    </div>
  )
}

function PromoteForm({ department, people, label, done, replace, onClose, onAssigned }) {
  const [userId, setUserId] = useState('')
  const { form, submit, busy, message, errors, touch } = useSave(
    () => api(`/admin/departments/${department.id}/hod/promote`, { method: 'POST', body: { userId, replace } }),
    { refresh: REFRESH, done, onDone: (data) => onAssigned(data.department.hod) },
  )

  if (people.length === 0) {
    return (
      <p className="text-muted">
        {department.code} has no approved faculty yet. Create a new account for the HOD, or approve a faculty member first.
      </p>
    )
  }
  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {errors.userId ? null : <FormError>{message}</FormError>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Approved faculty of {department.code}</legend>
        <div className="flex max-h-72 flex-col gap-2 overflow-y-auto p-1">
          {people.map((person) => (
            <label
              key={person.id}
              className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 has-focus-visible:outline-3 has-focus-visible:outline-focus ${
                userId === person.id ? 'border-leaf bg-leaf-tint ring-1 ring-leaf' : 'border-line-strong hover:bg-sunken'
              }`}
            >
              <input
                type="radio"
                name="userId"
                value={person.id}
                checked={userId === person.id}
                onChange={() => {
                  setUserId(person.id)
                  touch('userId')
                }}
                className="sr-only"
              />
              <Avatar photo={person.photo} name={person.name} />
              <span className="min-w-0">
                <span className="block font-semibold break-words">{person.name}</span>
                <span className="block text-sm break-words text-muted">
                  {person.regNo}, {person.email}
                </span>
              </span>
            </label>
          ))}
        </div>
        <FieldError>{errors.userId}</FieldError>
      </fieldset>
      <p className="text-muted">
        They stop being a faculty reporter and see the {department.code} queue the next time they open GreenCampus.
      </p>
      <Actions label={label} busy={busy} onClose={onClose} />
    </form>
  )
}

function CreateForm({ department, label, done, replace, onClose, onAssigned }) {
  const [photo, setPhoto] = useState([])
  const [idCard, setIdCard] = useState([])
  const { form, submit, busy, message, errors, touch } = useSave(
    (values) => api(`/admin/departments/${department.id}/hod`, { method: 'POST', body: toFormData({ ...values, photo, idCard, replace }) }),
    { refresh: REFRESH, done, onDone: (data) => onAssigned(data.department.hod) },
  )
  const field = (name) => ({ name, error: errors[name], onChange: () => touch(name) })

  return (
    <form
      ref={form}
      noValidate
      autoComplete="off"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const { name, email, mobile, regNo } = Object.fromEntries(new FormData(event.currentTarget))
        submit({ name, email, mobile, regNo })
      }}
    >
      <FormError>{message}</FormError>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoComplete="off" {...field('name')} />
        <TextField label="Email" type="email" autoComplete="off" hint="The set-password link goes here." {...field('email')} />
        <TextField label="Mobile number" type="tel" inputMode="numeric" autoComplete="off" hint="10 digits, without +91." {...field('mobile')} />
        <TextField label="Faculty registration number" autoComplete="off" autoCapitalize="characters" {...field('regNo')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <PhotoInput
          label="Photo of the HOD"
          hint="Shown next to their department."
          value={photo}
          onChange={(files) => {
            setPhoto(files)
            touch('photo')
          }}
          error={errors.photo}
          camera="user"
        />
        <PhotoInput
          label="College ID card"
          hint="Kept private. Only you and the HOD can open it."
          value={idCard}
          onChange={(files) => {
            setIdCard(files)
            touch('idCard')
          }}
          error={errors.idCard}
        />
      </div>
      <Actions label={label} busy={busy} onClose={onClose} />
    </form>
  )
}

function Assigned({ department, hod, promoted, onClose }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <CircleCheck size={26} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">
            {hod.name} is now the HOD of {department.name}.
          </p>
          <p className="text-muted">
            {promoted
              ? `Their password stays the same. We also wrote to ${hod.email} with a one-time link, in case they want a new one.`
              : `We wrote to ${hod.email} with a one-time link to set a password. It works for 24 hours.`}
          </p>
          <p className="text-muted">If email is not set up yet, open the outbox, copy the link and pass it on yourself.</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <ButtonLink variant="secondary" to="/manage/outbox">
          Open email outbox
        </ButtonLink>
        <Button onClick={onClose}>Close</Button>
      </div>
    </div>
  )
}
