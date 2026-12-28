import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { api, toFormData } from '../../lib/api.js'
import { CATEGORIES } from '../../lib/constants.js'
import {
  Button,
  ChoiceField,
  Dialog,
  ErrorState,
  FormError,
  PhotoInput,
  SelectField,
  SkeletonList,
  TextAreaField,
} from '../ui/index.js'

// Shared behaviour for the small forms below: keeps what was typed after an error, shows each message
// beside its field, and moves focus to the first field that needs attention.
function useDialogForm({ send, onDone, onConflict }) {
  const formRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [fields, setFields] = useState({})
  const [message, setMessage] = useState(null)

  const fail = (nextFields, nextMessage) => {
    setFields(nextFields)
    setMessage(nextMessage)
    requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"], [data-invalid] button')?.focus())
  }
  const submit = async (event, problems = {}) => {
    event.preventDefault()
    if (busy) return
    if (Object.keys(problems).length) {
      fail(problems, null)
      return
    }
    setBusy(true)
    setFields({})
    setMessage(null)
    try {
      onDone(await send())
    } catch (error) {
      if (error.status === 409 || error.status === 404) onConflict(error)
      else fail(error.fields ?? {}, error.message)
    } finally {
      setBusy(false)
    }
  }
  return { formRef, busy, fields, message, submit }
}

const Footer = ({ busy, label, onClose, danger = false }) => (
  <div className="flex flex-wrap justify-end gap-2">
    <Button variant="secondary" onClick={onClose}>
      Cancel
    </Button>
    <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>
      {label}
    </Button>
  </div>
)

function ResolveForm({ issue, onClose, onDone, onConflict }) {
  const [photos, setPhotos] = useState([])
  const [remark, setRemark] = useState('')
  const form = useDialogForm({
    send: () => api(`/issues/${issue.id}/resolve`, { method: 'POST', body: toFormData({ remark: remark.trim(), photo: photos }) }),
    onDone: ({ issue: next }) => onDone(next, 'Marked resolved'),
    onConflict,
  })
  const check = (event) => {
    const problems = {}
    if (photos.length === 0) problems.photo = 'Add a photo of the finished work.'
    if (!remark.trim()) problems.remark = 'Say what was done, in a sentence.'
    form.submit(event, problems)
  }
  return (
    <form ref={form.formRef} noValidate onSubmit={check} className="flex flex-col gap-5">
      <p className="text-muted">The reporter sees the photo and your remark, then checks the fix and rates the work.</p>
      <div data-invalid={form.fields.photo ? '' : undefined}>
        <PhotoInput
          label="Photo after the fix"
          hint="Stand in the same spot as the first photo, so the two can be compared."
          value={photos}
          onChange={setPhotos}
          error={form.fields.photo}
        />
      </div>
      <TextAreaField
        label="What was done"
        hint="For example: Replaced the worn washer and checked the tap for ten minutes."
        rows={3}
        maxLength={500}
        value={remark}
        onChange={(event) => setRemark(event.target.value)}
        error={form.fields.remark}
      />
      <FormError>{form.message}</FormError>
      <Footer busy={form.busy} label="Mark resolved" onClose={onClose} />
    </form>
  )
}

function CategoryForm({ issue, onClose, onDone, onConflict }) {
  const [category, setCategory] = useState(issue.category)
  const form = useDialogForm({
    send: () => api(`/issues/${issue.id}`, { method: 'PATCH', body: { category } }),
    onDone: ({ issue: next }) => onDone(next, 'Category changed'),
    onConflict,
  })
  return (
    <form
      ref={form.formRef}
      noValidate
      onSubmit={(event) => form.submit(event, category === issue.category ? { category: 'Choose a different category first.' } : {})}
      className="flex flex-col gap-5"
    >
      <ChoiceField
        legend="Category"
        name="category"
        options={CATEGORIES}
        value={category}
        onChange={setCategory}
        error={form.fields.category}
        columns="grid-cols-1 sm:grid-cols-2"
      />
      <FormError>{form.message}</FormError>
      <Footer busy={form.busy} label="Change category" onClose={onClose} />
    </form>
  )
}

function RemarkForm({ issue, onClose, onDone, onConflict }) {
  const [note, setNote] = useState('')
  const form = useDialogForm({
    send: () => api(`/issues/${issue.id}/remarks`, { method: 'POST', body: { note: note.trim() } }),
    onDone: ({ issue: next }) => onDone(next, 'Remark added'),
    onConflict,
  })
  return (
    <form
      ref={form.formRef}
      noValidate
      onSubmit={(event) => form.submit(event, note.trim() ? {} : { note: 'Write a remark first.' })}
      className="flex flex-col gap-5"
    >
      <TextAreaField
        label="Remark"
        hint="Everyone who can open this issue sees remarks in the timeline."
        rows={4}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={form.fields.note}
      />
      <FormError>{form.message}</FormError>
      <Footer busy={form.busy} label="Add remark" onClose={onClose} />
    </form>
  )
}

const HIDE_KINDS = [
  { value: 'duplicate', label: 'Duplicate', hint: 'The same problem is already reported' },
  { value: 'spam', label: 'Spam', hint: 'Not a real problem' },
]

function HideForm({ issue, onClose, onHidden, onConflict }) {
  const [kind, setKind] = useState('')
  const [reason, setReason] = useState('')
  const form = useDialogForm({
    send: () => api(`/issues/${issue.id}/hide`, { method: 'POST', body: { kind, reason: reason.trim() } }),
    onDone: () => onHidden(kind === 'spam' ? 'Marked as spam' : 'Marked as duplicate'),
    onConflict,
  })
  const check = (event) => {
    const problems = {}
    if (!kind) problems.kind = 'Choose duplicate or spam.'
    if (!reason.trim()) problems.reason = 'Give a reason. The reporter will see it.'
    form.submit(event, problems)
  }
  return (
    <form ref={form.formRef} noValidate onSubmit={check} className="flex flex-col gap-5">
      <p>{issue.code} will leave every list and count. This cannot be undone here.</p>
      <ChoiceField
        legend="What is it?"
        name="kind"
        options={HIDE_KINDS}
        value={kind}
        onChange={setKind}
        error={form.fields.kind}
        columns="grid-cols-1 sm:grid-cols-2"
      />
      <TextAreaField
        label="Reason"
        hint={kind === 'spam' ? 'The reporter will see this.' : 'The reporter will see this. Name the other issue if you can, for example GC-0012.'}
        rows={3}
        maxLength={300}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={form.fields.reason}
      />
      <FormError>{form.message}</FormError>
      <Footer busy={form.busy} danger label={kind === 'spam' ? 'Mark as spam' : 'Mark as duplicate'} onClose={onClose} />
    </form>
  )
}

const unique = (list) => [...new Set(list)]
const asOptions = (list) => list.map((value) => ({ value, label: value }))

function MoveForm({ issue, onClose, onDone, onConflict }) {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['locations'], queryFn: () => api('/locations') })
  const [department, setDepartment] = useState('')
  const [block, setBlock] = useState('')
  const [floor, setFloor] = useState('')
  const [location, setLocation] = useState('')
  const [note, setNote] = useState('')
  const form = useDialogForm({
    send: () => api(`/issues/${issue.id}/move`, { method: 'POST', body: { location, note: note.trim() || undefined } }),
    onDone: ({ issue: next }) => onDone(next, 'Issue moved'),
    onConflict,
  })

  const places = useMemo(
    () => data?.departments.find((item) => item.id === department)?.locations ?? [],
    [data, department],
  )
  const blocks = unique(places.map((item) => item.block))
  // With a single block there is nothing to choose, so pick it.
  const chosenBlock = block || (blocks.length === 1 ? blocks[0] : '')
  const floors = unique(places.filter((item) => item.block === chosenBlock).map((item) => item.floor))
  const rooms = places.filter((item) => item.block === chosenBlock && item.floor === floor)

  if (isPending) return <SkeletonList rows={3} className="h-11" label="Loading places" />
  if (error) return <ErrorState error={error} onRetry={refetch} />

  const check = (event) => {
    if (!location) return form.submit(event, { location: 'Choose the department, block, floor and room.' })
    if (location === issue.location?.id) return form.submit(event, { location: 'The issue is already at this place.' })
    return form.submit(event)
  }
  return (
    <form ref={form.formRef} noValidate onSubmit={check} className="flex flex-col gap-4">
      <p className="text-muted">
        Now at {issue.location?.label}. The new place decides which department handles the issue, and its HOD is told.
      </p>
      <SelectField
        label="Department"
        placeholder="Choose a department"
        options={data.departments.map((item) => ({ value: item.id, label: item.name }))}
        value={department}
        onChange={(event) => {
          setDepartment(event.target.value)
          setBlock('')
          setFloor('')
          setLocation('')
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Block"
          placeholder="Choose a block"
          disabled={!department}
          options={asOptions(blocks)}
          value={chosenBlock}
          onChange={(event) => {
            setBlock(event.target.value)
            setFloor('')
            setLocation('')
          }}
        />
        <SelectField
          label="Floor"
          placeholder="Choose a floor"
          disabled={!chosenBlock}
          options={asOptions(floors)}
          value={floor}
          onChange={(event) => {
            setFloor(event.target.value)
            setLocation('')
          }}
        />
      </div>
      <SelectField
        label="Room or spot"
        placeholder="Choose a room"
        disabled={!floor}
        options={rooms.map((item) => ({ value: item.id, label: item.name }))}
        value={location}
        onChange={(event) => setLocation(event.target.value)}
        error={form.fields.location}
      />
      <TextAreaField
        label="Note for the new department"
        optional
        rows={2}
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={form.fields.note}
      />
      <FormError>{form.message}</FormError>
      <Footer busy={form.busy} label="Move issue" onClose={onClose} />
    </form>
  )
}

const DIALOGS = {
  resolve: { title: 'Mark resolved', Form: ResolveForm },
  category: { title: 'Change category', Form: CategoryForm },
  remark: { title: 'Add remark', Form: RemarkForm },
  hide: { title: 'Mark as duplicate or spam', Form: HideForm },
  move: { title: 'Move to another place', Form: MoveForm },
}

// name: one of the keys above, or null when nothing is open.
export function IssueDialogs({ name, issue, onClose, onDone, onHidden, onConflict }) {
  const { title, Form } = DIALOGS[name] ?? {}
  return (
    <Dialog open={Boolean(Form)} onClose={onClose} title={title ?? ''}>
      {Form ? <Form issue={issue} onClose={onClose} onDone={onDone} onHidden={onHidden} onConflict={onConflict} /> : null}
    </Dialog>
  )
}
