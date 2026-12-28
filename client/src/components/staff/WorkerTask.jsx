import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, MessageCircle, Send } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../lib/api.js'
import { IssuePhotos } from '../issues/IssuePhotos.jsx'
import { Button, Dialog, FormError, SelectField, TextAreaField, useToast } from '../ui/index.js'

const STATE = {
  sent: 'Sent. Waiting for the worker to accept.',
  accepted: 'Accepted. Not yet at the place.',
  started: 'Work is going on.',
  submitted: 'Finished. Check the photos and approve.',
  approved: 'Approved and closed.',
  declined: 'The worker could not take it.',
  cancelled: 'Cancelled.',
}
const OPEN = ['sent', 'accepted', 'started', 'submitted']

// Forwarding an issue to a plumber, electrician and so on, and checking their work.
export function WorkerTask({ issue }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState(null)
  const [workerId, setWorkerId] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState(null)

  const { data } = useQuery({
    queryKey: ['issues', 'task', issue.id],
    queryFn: () => api(`/issues/${issue.id}/task`),
    refetchInterval: 15_000,
  })
  const workers = useQuery({ queryKey: ['issues', 'workers'], queryFn: () => api('/workers'), enabled: dialog === 'assign' })
  const task = data?.task
  const open = task && OPEN.includes(task.state)

  const close = () => {
    setDialog(null)
    setText('')
    setError(null)
  }
  const act = useMutation({
    mutationFn: ({ path, body }) => api(`/issues/${issue.id}/${path}`, { method: 'POST', body }),
    onSuccess: (_, { done }) => {
      close()
      toast(done)
    },
    onError: (problem) => (dialog ? setError(problem.message) : toast.error(problem.message)),
    onSettled: () => ['issue', 'issues', 'dashboard', 'notifications'].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  })

  if (!data || (!task && !data.canAssign)) return null

  // Workers of the matching kind come first. Busy and unavailable ones cannot be picked.
  const choices = [...(workers.data?.items ?? [])].sort(
    (a, b) => (b.trade === data.suggestedTrade) - (a.trade === data.suggestedTrade),
  )
  const label = (worker) =>
    `${worker.name}, ${worker.trade}${worker.busyWith ? ` (busy with ${worker.busyWith})` : worker.available ? ' (free)' : ' (not available)'}`
  const message = task && `GreenCampus task ${issue.code}: ${issue.location?.label}. ${task.link}`

  return (
    <section aria-label="Worker" className="flex flex-col gap-3 rounded-lg border border-line-strong p-4">
      <h3 className="text-base">Worker</h3>
      {task ? (
        <div>
          <p className="font-semibold">
            {task.worker?.name}, <span className="capitalize">{task.worker?.trade}</span>
          </p>
          <p className="text-muted">{STATE[task.state]}</p>
          {task.declineReason ? <p>Reason: {task.declineReason}</p> : null}
        </div>
      ) : (
        <p className="text-muted">Not forwarded to anyone yet.</p>
      )}

      {open ? (
        <>
          {task.state === 'submitted' ? (
            <>
              <p className="break-words">“{task.remark}”</p>
              <IssuePhotos photos={task.photos} alt="Photo of the finished work" />
              <div className="flex flex-wrap gap-2">
                <Button busy={act.isPending} onClick={() => act.mutate({ path: 'task/approve', done: 'Work approved' })}>
                  Approve work
                </Button>
                <Button variant="secondary" onClick={() => setDialog('back')}>
                  Send back
                </Button>
              </div>
            </>
          ) : null}
          {!data.emailReady ? (
            <p className="text-sm text-muted">Email is not set up yet, so send the task link yourself.</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {task.worker?.phone ? (
              <a
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-3 font-semibold"
                href={`https://wa.me/91${task.worker.phone}?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={18} aria-hidden="true" />
                Send on WhatsApp
              </a>
            ) : null}
            <Button
              variant="secondary"
              icon={Copy}
              onClick={() => navigator.clipboard.writeText(task.link).then(() => toast('Task link copied'))}
            >
              Copy task link
            </Button>
            <Button variant="quiet" onClick={() => act.mutate({ path: 'task/cancel', done: 'Task cancelled' })}>
              Cancel task
            </Button>
          </div>
        </>
      ) : data.canAssign ? (
        <Button icon={Send} onClick={() => setDialog('assign')} className="self-start">
          Forward to a worker
        </Button>
      ) : null}

      <Dialog open={dialog === 'assign'} onClose={close} title="Forward to a worker">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            act.mutate({ path: 'assign', body: { workerId, note: text }, done: 'Task sent' })
          }}
        >
          <SelectField
            label="Worker"
            hint={`This problem usually needs a ${data.suggestedTrade}.`}
            placeholder={workers.isPending ? 'Loading workers' : 'Choose a worker'}
            options={choices.map((worker) => ({ value: worker.id, label: label(worker) }))}
            value={workerId}
            onChange={(event) => setWorkerId(event.target.value)}
          />
          <Link to="/manage/workers" className="font-semibold text-brand underline">
            Add or edit workers
          </Link>
          <TextAreaField label="Instructions" optional rows={3} value={text} onChange={(event) => setText(event.target.value)} />
          <FormError>{error}</FormError>
          <Button type="submit" busy={act.isPending} disabled={!workerId}>
            Send task
          </Button>
        </form>
      </Dialog>

      <Dialog open={dialog === 'back'} onClose={close} title="Send the work back">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            act.mutate({ path: 'task/send-back', body: { reason: text }, done: 'Sent back to the worker' })
          }}
        >
          <TextAreaField label="What still needs doing" value={text} onChange={(event) => setText(event.target.value)} />
          <FormError>{error}</FormError>
          <Button type="submit" busy={act.isPending}>
            Send back
          </Button>
        </form>
      </Dialog>
    </section>
  )
}
