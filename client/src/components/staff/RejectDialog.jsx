import { useState } from 'react'
import { api } from '../../lib/api.js'
import { Button, Dialog, FormError, TextAreaField } from '../ui/index.js'

const COMMON_REASONS = [
  'The ID card photo is not clear enough to read.',
  'The details do not match the ID card.',
  'This is the wrong department.',
]

function RejectForm({ person, onClose, onDone, onConflict }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  const write = (text) => {
    setReason(text)
    setError(null)
  }
  const submit = async (event) => {
    event.preventDefault()
    setMessage(null)
    if (!reason.trim()) {
      setError('Give a reason, so they know what to correct.')
      return
    }
    setBusy(true)
    try {
      await api(`/approvals/${person.id}/reject`, { method: 'POST', body: { reason: reason.trim() } })
      onDone()
    } catch (problem) {
      // Someone else decided first. The page shows the message and the current list.
      if (problem.status === 409 || problem.status === 404) {
        onConflict(problem)
        return
      }
      setError(problem.fields.reason)
      setMessage(problem.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p>{person.name} gets this reason by email and can correct their details and apply again.</p>
      <div className="flex flex-col items-start gap-1">
        {COMMON_REASONS.map((text) => (
          <Button key={text} variant="quiet" onClick={() => write(text)} className="text-left">
            {text}
          </Button>
        ))}
      </div>
      <TextAreaField
        label="Reason"
        rows={3}
        maxLength={300}
        value={reason}
        onChange={(event) => write(event.target.value)}
        error={error}
      />
      <FormError>{message}</FormError>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" busy={busy}>
          Reject account
        </Button>
      </div>
    </form>
  )
}

// person: who to reject, or null while the dialog is closed.
export function RejectDialog({ person, onClose, onDone, onConflict }) {
  return (
    <Dialog open={Boolean(person)} onClose={onClose} title={person ? `Reject ${person.name}` : ''}>
      {person ? <RejectForm person={person} onClose={onClose} onDone={onDone} onConflict={onConflict} /> : null}
    </Dialog>
  )
}
