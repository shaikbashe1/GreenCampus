import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, CircleX, SearchX, Share2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BeforeAfter } from '../../components/issues/BeforeAfter.jsx'
import { IssuePhotos } from '../../components/issues/IssuePhotos.jsx'
import { IssueTimeline } from '../../components/issues/IssueTimeline.jsx'
import { ReactionButton } from '../../components/issues/ReactionButton.jsx'
import {
  Button,
  ButtonLink,
  CategoryLabel,
  EmptyState,
  ErrorState,
  FieldError,
  FormError,
  OverdueBadge,
  PageHeader,
  PhotoInput,
  SampleTag,
  SkeletonList,
  StarInput,
  StarRating,
  StatusBadge,
  TextAreaField,
  VerifiedTick,
  useToast,
} from '../../components/ui/index.js'
import { api, toFormData } from '../../lib/api.js'
import { ROLE_LABELS, categoryOf, severityOf } from '../../lib/constants.js'
import { formatDateTime, formatHours, plural } from '../../lib/format.js'

export default function IssuePage() {
  const { id } = useParams()
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issue', id],
    queryFn: () => api(`/issues/${encodeURIComponent(id)}`),
  })

  if (isPending) return <SkeletonList rows={4} className="h-32" label="Loading issue" />
  if (error?.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title="We could not find this issue"
        action={<ButtonLink to="/issues">See all issues</ButtonLink>}
      >
        It may have been closed as a duplicate, or the link may be incomplete.
      </EmptyState>
    )
  }
  if (error) return <ErrorState error={error} onRetry={refetch} title="This issue did not load" />

  const { issue } = data
  const resolved = issue.status === 'resolved'

  return (
    <article>
      <Link
        to={issue.isMine ? '/my-reports' : '/issues'}
        className="mb-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand"
      >
        <ArrowLeft size={20} aria-hidden="true" />
        {issue.isMine ? 'My reports' : 'All issues'}
      </Link>
      <PageHeader title={categoryOf(issue.category).label} actions={<Actions issue={issue} />}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
          <span>{issue.code}</span>
          <StatusBadge status={issue.status} />
          {issue.overdue ? <OverdueBadge /> : null}
          {issue.verified ? <VerifiedTick /> : null}
          {issue.isSample ? <SampleTag /> : null}
        </span>
        <p className="mt-3 text-lg break-words whitespace-pre-line text-ink">{issue.description}</p>
      </PageHeader>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          {resolved && issue.afterPhotos.length ? (
            <BeforeAfter before={issue.beforePhotos[0]} after={issue.afterPhotos.at(-1)} />
          ) : (
            <IssuePhotos photos={issue.beforePhotos} />
          )}
          {issue.can.confirm || issue.can.reopen ? <IsItFixed issue={issue} /> : null}
          {resolved ? <Fix issue={issue} /> : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div className="empty:hidden">
            <ReactionButton issue={issue} variant="primary" />
          </div>
          <Facts issue={issue} />
          <section>
            <h2 className="mb-4 text-lg">What has happened</h2>
            <IssueTimeline history={issue.history} />
          </section>
        </div>
      </div>
    </article>
  )
}

function Actions({ issue }) {
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => api(`/issues/${issue.id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast('Report cancelled')
      navigate('/my-reports')
      for (const key of ['issues', 'map', 'dashboard', 'leaderboard']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
  const share = async () => {
    const url = `${window.location.origin}/issues/${issue.id}`
    try {
      if (navigator.share) return await navigator.share({ title: `GreenCampus ${issue.code}`, url })
      await navigator.clipboard.writeText(url)
      toast('Link copied')
    } catch (error) {
      if (error.name !== 'AbortError') toast(`Copy this link: ${url}`)
    }
  }
  return (
    <>
      <Button variant="secondary" icon={Share2} onClick={share}>
        Share issue
      </Button>
      {issue.can.cancel ? (
        <Button variant="secondary" icon={Trash2} busy={cancel.isPending} onClick={() => (asking ? cancel.mutate() : setAsking(true))}>
          {asking ? 'Tap again to cancel' : 'Cancel report'}
        </Button>
      ) : null}
      <FormError>{cancel.error?.message}</FormError>
    </>
  )
}

const Fact = ({ label, children }) => (
  <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-2.5">
    <dt className="text-muted">{label}</dt>
    <dd className="break-words">{children}</dd>
  </div>
)

function Facts({ issue }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      <Fact label="Place">
        {issue.location?.label}
        {issue.exactSpot ? <span className="block text-muted">{issue.exactSpot}</span> : null}
      </Fact>
      <Fact label="Department">{issue.department?.name}</Fact>
      <Fact label="Category">
        <CategoryLabel category={issue.category} />
      </Fact>
      <Fact label="Severity">{severityOf(issue.severity).label}</Fact>
      <Fact label="Priority">
        {issue.priority}
        <span className="block text-sm text-muted">
          Each Me too adds 1 and each faculty check adds 3. Medium severity adds 2 and high adds 5.
        </span>
      </Fact>
      <Fact label="Support">
        {plural(issue.supportCount, 'Me too', 'Me too')}, {plural(issue.verifyCount, 'faculty check')}
      </Fact>
      <Fact label="Reported">{formatDateTime(issue.createdAt)}</Fact>
      {issue.status === 'resolved' ? null : <Fact label="Due by">{formatDateTime(issue.dueAt)}</Fact>}
      {issue.reporter ? <Fact label="Reported by">{issue.isMine ? 'You' : issue.reporter.name}</Fact> : null}
    </dl>
  )
}

function Fix({ issue }) {
  return (
    <section>
      <h2 className="text-lg">How it was fixed</h2>
      <p className="whitespace-pre-line">{issue.remark}</p>
      <p className="text-sm text-muted">
        {issue.resolvedBy ? `${issue.resolvedBy.name}, ${ROLE_LABELS[issue.resolvedBy.role]}. ` : ''}
        Took {formatHours(issue.resolutionHours)}.
      </p>
      {issue.rating ? (
        <div className="mt-3">
          <StarRating stars={issue.rating.stars} />
          {issue.rating.comment ? <p>{issue.rating.comment}</p> : null}
        </div>
      ) : null}
    </section>
  )
}

// Only the reporter sees this, after a fix and before they have answered.
function IsItFixed({ issue }) {
  const [answer, setAnswer] = useState(null)
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-leaf bg-leaf-tint p-4">
      <h2 className="text-xl">Is it fixed?</h2>
      <div className="flex flex-wrap gap-2">
        <Button icon={Check} variant={answer === 'no' ? 'secondary' : 'primary'} aria-expanded={answer === 'yes'} onClick={() => setAnswer('yes')}>
          Yes, it’s fixed
        </Button>
        <Button icon={CircleX} variant={answer === 'no' ? 'primary' : 'secondary'} aria-expanded={answer === 'no'} onClick={() => setAnswer('no')}>
          No, still broken
        </Button>
      </div>
      {answer === 'yes' ? <RatingForm issue={issue} /> : null}
      {answer === 'no' ? <ReopenForm issue={issue} /> : null}
    </section>
  )
}

// Sends the answer, shows the updated issue and repeats the button's words in a toast.
function useAnswer(issue, path, message) {
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body) => api(`/issues/${issue.id}/${path}`, { method: 'POST', body }),
    onSuccess: () => {
      toast(message)
      for (const key of ['issue', 'issues', 'map', 'dashboard', 'leaderboard']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
}

function RatingForm({ issue }) {
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [problem, setProblem] = useState(null)
  const send = useAnswer(issue, 'confirm', 'Rating sent')

  const submit = (event) => {
    event.preventDefault()
    setProblem(stars ? null : 'Choose 1 to 5 stars.')
    if (stars && !send.isPending) send.mutate({ stars, comment })
  }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <StarInput value={stars} onChange={setStars} />
        <FieldError>{stars ? null : problem}</FieldError>
      </div>
      <TextAreaField
        label="Comment"
        optional
        rows={2}
        maxLength={500}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        error={send.error?.fields.comment}
      />
      <FormError>{send.error?.message}</FormError>
      <Button type="submit" busy={send.isPending} className="self-start">
        Send rating
      </Button>
    </form>
  )
}

function ReopenForm({ issue }) {
  const [reason, setReason] = useState('')
  const [photo, setPhoto] = useState([])
  const [problem, setProblem] = useState(null)
  const send = useAnswer(issue, 'reopen', 'Issue reopened')

  const submit = (event) => {
    event.preventDefault()
    const missing = reason.trim() ? null : 'Say what is still wrong, so the HOD knows what to look for.'
    setProblem(missing)
    if (!missing && !send.isPending) send.mutate(toFormData({ reason, photo }))
  }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextAreaField
        label="What is still wrong?"
        rows={3}
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={problem ?? send.error?.fields.reason}
      />
      <PhotoInput label="Photo (optional)" value={photo} onChange={setPhoto} error={send.error?.fields.photo} />
      <FormError>{send.error?.message}</FormError>
      <Button type="submit" busy={send.isPending} className="self-start">
        Reopen issue
      </Button>
    </form>
  )
}
