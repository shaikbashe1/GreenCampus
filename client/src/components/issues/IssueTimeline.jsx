import {
  ArrowRightLeft,
  BadgeCheck,
  BellRing,
  CircleCheck,
  EyeOff,
  Megaphone,
  MessageSquareText,
  RotateCcw,
  Star,
  Tag,
  ThumbsUp,
  Wrench,
} from 'lucide-react'
import { formatDateTime, plural } from '../../lib/format.js'

const ACTIONS = {
  reported: { icon: Megaphone, title: 'Reported' },
  supported: { icon: ThumbsUp, title: 'Me too added' },
  verified: { icon: BadgeCheck, title: 'Verified' },
  category_changed: { icon: Tag, title: 'Category changed' },
  remark: { icon: MessageSquareText, title: 'Remark added' },
  started: { icon: Wrench, title: 'Work started' },
  resolved: { icon: CircleCheck, title: 'Marked resolved' },
  confirmed: { icon: Star, title: 'Confirmed as fixed' },
  reopened: { icon: RotateCcw, title: 'Reopened, still broken' },
  moved: { icon: ArrowRightLeft, title: 'Moved to another place' },
  escalated: { icon: BellRing, title: 'Overdue, escalated to the campus admin' },
  hidden: { icon: EyeOff, title: 'Closed' },
  assigned: { icon: Wrench, title: 'Forwarded to a worker' },
  declined: { icon: RotateCcw, title: 'Worker could not take it' },
  work_submitted: { icon: CircleCheck, title: 'Work finished, being checked' },
  sent_back: { icon: RotateCcw, title: 'Sent back to the worker' },
}

// The points everyone looks for stand out. Everything else is quieter.
const MILESTONES = new Set(['reported', 'started', 'resolved', 'reopened'])

// Ten people tapping Me too in a row is one line, not ten.
function groupHistory(history) {
  const groups = []
  for (const entry of history) {
    const last = groups.at(-1)
    if (entry.action === 'supported' && last?.action === 'supported') {
      last.count += 1
      last.at = entry.at
      last.mine ||= entry.who === 'You'
    } else {
      groups.push({ ...entry, count: 1, mine: entry.who === 'You' })
    }
  }
  return groups
}

function describe(entry) {
  if (entry.action === 'supported') {
    if (entry.count === 1) return entry.mine ? 'You tapped Me too' : 'A student tapped Me too'
    if (!entry.mine) return `${plural(entry.count, 'person', 'people')} tapped Me too`
    return `You and ${plural(entry.count - 1, 'other person', 'other people')} tapped Me too`
  }
  return ACTIONS[entry.action]?.title ?? 'Updated'
}

export function IssueTimeline({ history }) {
  const entries = groupHistory(history ?? [])
  if (entries.length === 0) return null
  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => {
        const Icon = ACTIONS[entry.action]?.icon ?? CircleCheck
        const major = MILESTONES.has(entry.action)
        const last = index === entries.length - 1
        return (
          <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
            {last ? null : <span aria-hidden="true" className="absolute top-8 bottom-0 left-[15px] w-0.5 bg-line" />}
            <span
              className={`z-0 inline-flex size-8 shrink-0 items-center justify-center rounded-full ${
                major ? 'bg-leaf text-on-leaf' : 'border border-line-strong bg-surface text-brand'
              }`}
            >
              <Icon size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className={major ? 'font-semibold' : ''}>{describe(entry)}</p>
              <p className="text-sm text-muted">
                {entry.action === 'supported' ? '' : `${entry.who}, `}
                <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
              </p>
              {entry.note ? <p className="mt-1 max-w-prose break-words whitespace-pre-line">{entry.note}</p> : null}
              {entry.photo ? (
                <a href={entry.photo} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-lg">
                  <img
                    src={entry.photo}
                    alt={`Photo added: ${describe(entry)}. Opens full size in a new tab.`}
                    loading="lazy"
                    className="h-24 w-32 rounded-lg border border-line object-cover"
                  />
                </a>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
