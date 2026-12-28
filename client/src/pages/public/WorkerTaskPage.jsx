import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Button, ErrorState, FormError, PageHeader, PhotoInput, SkeletonList, TextAreaField, useToast } from '../../components/ui/index.js'
import { api, toFormData } from '../../lib/api.js'

const HEADLINE = {
  sent: 'You have a new task',
  accepted: 'Task accepted',
  started: 'Work in progress',
  submitted: 'Sent for checking',
  approved: 'Work approved. Thank you',
  declined: 'You declined this task',
  cancelled: 'This task was cancelled',
}

const Row = ({ label, children }) =>
  children ? (
    <div className="border-t border-line py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children}</dd>
    </div>
  ) : null

// Opened from the link in the worker's email. No login needed.
export default function WorkerTaskPage() {
  const { token } = useParams()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [photos, setPhotos] = useState([])
  const [remark, setRemark] = useState('')
  const [reason, setReason] = useState('')
  const [declining, setDeclining] = useState(false)
  const key = ['task', token]
  const { data, error, isPending, refetch } = useQuery({
    queryKey: key,
    queryFn: () => api(`/tasks/${token}`),
    refetchInterval: 20_000,
  })
  const act = useMutation({
    mutationFn: ({ action, body }) => api(`/tasks/${token}/${action}`, { method: 'POST', body }),
    onSuccess: (result, { done }) => {
      queryClient.setQueryData(key, result)
      toast(done)
    },
    onError: (problem) => {
      toast.error(problem.message)
      refetch()
    },
  })

  if (isPending) return <SkeletonList rows={4} label="Loading your task" />
  if (error) return <ErrorState title="This task did not open" error={error} onRetry={refetch} />

  const task = data.task
  const fields = act.error?.fields ?? {}
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageHeader title={HEADLINE[task.state]}>
        {task.code}. Hello {task.worker.name}.
      </PageHeader>
      {task.sendBackReason && task.state === 'started' ? (
        <p role="alert" className="rounded-lg bg-urgent-tint px-4 py-3 text-urgent">
          Sent back: {task.sendBackReason}
        </p>
      ) : null}

      {Array.from({ length: task.photoCount ?? 0 }, (_, index) =>
        task.state === 'approved' ? null : (
          <img key={index} src={`/api/tasks/${token}/photos/${index}`} alt="The problem" className="w-full rounded-lg border border-line" />
        ),
      )}
      {task.place ? (
        <dl>
          <Row label="Where">{task.place}</Row>
          <Row label="Exact spot">{task.exactSpot}</Row>
          <Row label="Department">{task.department}</Row>
          <Row label="Problem">{task.category}</Row>
          <Row label="Severity">{task.severity}</Row>
          <Row label="Details">{task.description}</Row>
          <Row label="Instructions">{task.note}</Row>
          <Row label="Your note">{task.remark}</Row>
        </dl>
      ) : null}

      {task.state === 'sent' ? (
        <Button busy={act.isPending} onClick={() => act.mutate({ action: 'accept', done: 'Task accepted' })}>
          Accept task
        </Button>
      ) : null}
      {task.state === 'accepted' || task.state === 'sent' ? (
        <>
          <Button
            variant={task.state === 'accepted' ? 'primary' : 'secondary'}
            icon={Wrench}
            busy={act.isPending}
            onClick={() => act.mutate({ action: 'start', done: 'Work started' })}
          >
            I am at the place, start work
          </Button>
          {declining ? (
            <div className="flex flex-col gap-3">
              <TextAreaField label="Why can you not take it?" value={reason} onChange={(event) => setReason(event.target.value)} />
              <FormError>{fields.reason}</FormError>
              <Button variant="danger" onClick={() => act.mutate({ action: 'decline', body: { reason }, done: 'Task declined' })}>
                Decline task
              </Button>
            </div>
          ) : (
            <Button variant="quiet" onClick={() => setDeclining(true)}>
              I cannot take this
            </Button>
          )}
        </>
      ) : null}

      {task.state === 'started' ? (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            act.mutate({ action: 'submit', body: toFormData({ remark, photos }), done: 'Sent for checking' })
          }}
        >
          <PhotoInput label="Photos of the finished work" value={photos} onChange={setPhotos} max={3} error={fields.photos} />
          <TextAreaField label="What did you do?" value={remark} onChange={(event) => setRemark(event.target.value)} error={fields.remark} />
          <Button type="submit" icon={CircleCheck} busy={act.isPending}>
            Submit finished work
          </Button>
        </form>
      ) : null}
    </div>
  )
}
