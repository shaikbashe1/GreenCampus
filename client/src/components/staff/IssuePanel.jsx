import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRightLeft, CircleCheck, Copy, MessageSquareText, Phone, RotateCcw, Tag, Wrench } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { ROLE_LABELS, categoryOf, severityOf } from '../../lib/constants.js'
import { formatDateTime, formatHours, plural, timeAgo } from '../../lib/format.js'
import { BeforeAfter } from '../issues/BeforeAfter.jsx'
import { IssuePhotos } from '../issues/IssuePhotos.jsx'
import { IssueTimeline } from '../issues/IssueTimeline.jsx'
import {
  Button,
  CategoryLabel,
  ErrorState,
  OverdueBadge,
  SampleTag,
  SeverityBadge,
  SkeletonList,
  StarRating,
  StatusBadge,
  VerifiedTick,
  useToast,
} from '../ui/index.js'
import { IssueDialogs } from './IssueDialogs.jsx'
import { WorkerTask } from './WorkerTask.jsx'

// The same points as server/src/lib/constants.js. The total always comes from the server.
const SEVERITY_POINTS = { low: 0, medium: 2, high: 5 }
const VERIFY_POINTS = 3

// Everything on screen that a change to an issue can affect.
const AFFECTED = ['issues', 'dashboard', 'insights', 'map', 'leaderboard', 'notifications']

const Fact = ({ label, children }) => (
  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t border-line py-2.5">
    <dt className="text-sm leading-6 text-muted">{label}</dt>
    <dd className="min-w-0 break-words">{children}</dd>
  </div>
)

function PriorityParts({ issue }) {
  const parts = [
    [`${severityOf(issue.severity).label} severity`, SEVERITY_POINTS[issue.severity]],
    [plural(issue.verifyCount, 'faculty verification'), issue.verifyCount * VERIFY_POINTS],
    [`${issue.supportCount} Me too`, issue.supportCount],
  ]
  return (
    <div className="flex items-start gap-4">
      <span className="tabular font-display text-xl font-bold text-brand">{issue.priority}</span>
      <ul className="flex-1 text-sm text-muted">
        {parts.map(([label, points]) => (
          <li key={label} className="flex justify-between gap-3">
            <span>{label}</span>
            <span className="tabular">+{points}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Reporter({ reporter }) {
  const details = [ROLE_LABELS[reporter.role], reporter.department?.code, reporter.rollNo ?? reporter.regNo]
  return (
    <>
      <span className="block font-medium">{reporter.name}</span>
      <span className="block text-sm text-muted">{details.filter(Boolean).join(', ')}</span>
      {reporter.mobile ? (
        <a href={`tel:${reporter.mobile}`} className="tabular inline-flex min-h-11 items-center gap-2 font-medium text-brand underline">
          <Phone size={18} aria-hidden="true" />
          {reporter.mobile}
        </a>
      ) : null}
    </>
  )
}

// Shown while the issue is back in progress, because the reporter said the last fix did not hold.
function CameBack({ issue }) {
  const entry = issue.history.findLast((item) => item.action === 'reopened')
  if (!entry || issue.status === 'resolved') return null
  return (
    <div className="flex items-start gap-3 rounded-lg bg-urgent-tint px-4 py-3">
      <RotateCcw size={22} className="mt-0.5 shrink-0 text-urgent" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold text-urgent">Still broken, reopened {timeAgo(entry.at)}</p>
        <p className="break-words whitespace-pre-line">{entry.note}</p>
        {entry.photo ? (
          <div className="mt-2 max-w-48">
            <IssuePhotos photos={[entry.photo]} alt="Photo showing it is still broken" />
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Photos({ issue }) {
  const after = issue.afterPhotos.at(-1)
  if (issue.status !== 'resolved' || !after) return <IssuePhotos photos={issue.beforePhotos} alt="Photo of the problem" />
  return <BeforeAfter before={issue.beforePhotos[0]} after={after} />
}

function TheFix({ issue }) {
  if (issue.status !== 'resolved') return null
  return (
    <section aria-label="The fix">
      <h3 className="mb-2 text-base">The fix</h3>
      <p className="mb-2 break-words whitespace-pre-line">{issue.remark}</p>
      <dl>
        <Fact label="Fixed">
          {formatDateTime(issue.resolvedAt)}
          {issue.resolvedBy ? <span className="block text-sm text-muted">Marked by {issue.resolvedBy.name}</span> : null}
        </Fact>
        <Fact label="Time taken">{formatHours(issue.resolutionHours)}</Fact>
        <Fact label="Rating">
          {issue.rating ? <StarRating stars={issue.rating.stars} /> : 'The reporter has not answered yet'}
          {issue.rating?.comment ? <span className="block">{issue.rating.comment}</span> : null}
        </Fact>
      </dl>
    </section>
  )
}

// id: an issue id or a code such as GC-0001. narrow: the panel fills the screen instead of sitting beside the list.
export function IssuePanel({ id, narrow, onBack, onHidden }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const headingRef = useRef(null)
  const [dialog, setDialog] = useState(null)
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['issue', id],
    queryFn: ({ signal }) => api(`/issues/${encodeURIComponent(id)}`, { signal }),
  })
  const issue = data?.issue
  const code = issue?.code

  useEffect(() => setDialog(null), [id])
  // On a phone the details replace the list, so start at the top and move focus here.
  useEffect(() => {
    if (!narrow || !code) return
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [narrow, code])

  const refreshLists = () => AFFECTED.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))

  const done = (next, message) => {
    queryClient.setQueryData(['issue', next.id], { issue: next })
    queryClient.setQueryData(['issue', next.code], { issue: next })
    refreshLists()
    setDialog(null)
    toast(message)
  }
  // Someone else changed it first: say so and show the current state.
  const conflict = (problem) => {
    setDialog(null)
    toast.error(problem.message)
    refetch()
    refreshLists()
  }

  const start = useMutation({
    mutationFn: () => api(`/issues/${issue.id}/start`, { method: 'POST' }),
    onSuccess: ({ issue: next }) => done(next, 'Work started'),
    onError: conflict,
  })

  const back = narrow ? (
    <Button variant="quiet" icon={ArrowLeft} onClick={onBack} className="mb-2 -ml-4">
      Back to queue
    </Button>
  ) : null
  const padding = narrow ? '' : 'p-5'

  if (isPending) {
    return (
      <div className={padding}>
        {back}
        <SkeletonList rows={4} className="h-28" label="Loading the issue" />
      </div>
    )
  }
  if (error) {
    return (
      <div className={padding}>
        {back}
        {error.status === 404 ? (
          <ErrorState
            title="This issue is not in your queue"
            error={{ message: 'It may belong to another department, or it was marked as a duplicate or spam. Choose another issue from the queue.' }}
          />
        ) : (
          <ErrorState error={error} onRetry={refetch} />
        )}
      </div>
    )
  }

  const { can } = issue
  const secondary = [
    can.remark && { name: 'remark', label: 'Add remark', icon: MessageSquareText },
    can.setCategory && { name: 'category', label: 'Change category', icon: Tag },
    can.move && { name: 'move', label: 'Move issue', icon: ArrowRightLeft },
    can.hide && { name: 'hide', label: 'Duplicate or spam', icon: Copy },
  ].filter(Boolean)

  // The one next step. Beside the list it sits under the heading. On a phone it stays at the bottom of the screen.
  const nextStep = can.start ? (
    <Button icon={Wrench} busy={start.isPending} onClick={() => start.mutate()} className="w-full">
      Start work
    </Button>
  ) : can.resolve ? (
    <Button icon={CircleCheck} onClick={() => setDialog('resolve')} className="w-full">
      Mark resolved
    </Button>
  ) : null

  return (
    <article aria-labelledby="issue-heading">
      <div className={`flex flex-col gap-5 ${narrow ? 'pb-6' : 'p-5'}`}>
        <header>
          {back}
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular font-semibold text-muted">{issue.code}</span>
            <StatusBadge status={issue.status} />
            {issue.overdue ? <OverdueBadge /> : null}
            {issue.isSample ? <SampleTag /> : null}
          </div>
          <h2 id="issue-heading" ref={headingRef} tabIndex={-1} className="mt-2 text-lg outline-none">
            {categoryOf(issue.category).label}, {issue.location?.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <SeverityBadge severity={issue.severity} />
            {issue.verified ? <VerifiedTick /> : null}
          </div>
        </header>

        <CameBack issue={issue} />
        {narrow ? null : nextStep}
        <WorkerTask issue={issue} />
        <Photos issue={issue} />
        <p className="break-words whitespace-pre-line">{issue.description}</p>

        <dl className="border-b border-line">
          <Fact label="Place">
            {issue.location?.label}
            {issue.exactSpot ? <span className="block text-sm text-muted">{issue.exactSpot}</span> : null}
          </Fact>
          <Fact label="Category">
            <CategoryLabel category={issue.category} />
          </Fact>
          <Fact label="Reported">
            {formatDateTime(issue.createdAt)}, {timeAgo(issue.createdAt)}
          </Fact>
          {issue.status === 'resolved' ? null : (
            <Fact label="Due">
              <span className={issue.overdue ? 'font-semibold text-urgent' : ''}>
                {formatDateTime(issue.dueAt)}, {timeAgo(issue.dueAt)}
              </span>
            </Fact>
          )}
          {issue.reporter ? (
            <Fact label="Reporter">
              <Reporter reporter={issue.reporter} />
            </Fact>
          ) : null}
          <Fact label="Priority">
            <PriorityParts issue={issue} />
          </Fact>
        </dl>

        <TheFix issue={issue} />

        {secondary.length ? (
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            {secondary.map(({ name, label, icon }) => (
              <Button key={name} variant="secondary" icon={icon} onClick={() => setDialog(name)}>
                {label}
              </Button>
            ))}
          </div>
        ) : null}

        <section aria-label="Timeline">
          <h3 className="mb-3 text-base">Timeline</h3>
          <IssueTimeline history={issue.history} />
        </section>
      </div>

      {narrow && nextStep ? <div className="sticky bottom-0 -mx-4 border-t border-line bg-surface px-4 py-3">{nextStep}</div> : null}

      <IssueDialogs
        name={dialog}
        issue={issue}
        onClose={() => setDialog(null)}
        onDone={done}
        onConflict={conflict}
        onHidden={(message) => {
          setDialog(null)
          toast(message)
          onHidden(issue)
          refreshLists()
        }}
      />
    </article>
  )
}
