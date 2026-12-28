import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Lightbulb, Sparkles, TrendingUp, TriangleAlert } from 'lucide-react'
import { ButtonLink, EmptyState, ErrorState, PageHeader, SkeletonList } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'

const TONES = {
  urgent: { label: 'Urgent', icon: TriangleAlert, look: 'bg-urgent-tint text-urgent' },
  advice: { label: 'Suggestion', icon: Lightbulb, look: 'bg-leaf-tint text-brand' },
  good: { label: 'Going well', icon: TrendingUp, look: 'bg-leaf-tint text-brand' },
}

function Insight({ insight }) {
  const { label, icon: Icon, look } = TONES[insight.tone] ?? TONES.advice
  return (
    <li className="flex flex-col items-start gap-2 py-5">
      <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold ${look}`}>
        <Icon size={16} aria-hidden="true" />
        {label}
      </span>
      <h2 className="text-lg">{insight.action}</h2>
      <div className="max-w-prose">
        <p className="font-semibold">{insight.title}</p>
        <p>{insight.detail}</p>
      </div>
      {insight.link ? (
        <ButtonLink variant="secondary" to={insight.link}>
          View related issues
          <ArrowRight size={20} aria-hidden="true" />
        </ButtonLink>
      ) : null}
    </li>
  )
}

export default function Insights() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['insights'], queryFn: () => api('/insights') })
  return (
    <>
      <PageHeader title="Insights">Patterns in recent reports, and what to do about each one. Urgent ones come first.</PageHeader>
      {isPending ? (
        <SkeletonList rows={3} className="h-36" label="Loading insights" />
      ) : !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No patterns yet"
          action={
            <ButtonLink variant="secondary" to="/manage/queue">
              Open the queue
            </ButtonLink>
          }
        >
          An insight appears when a place gets three or more reports of the same kind in 30 days, when work is overdue or
          reopened, or when ratings drop.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {data.items.map((insight) => (
            <Insight key={insight.id} insight={insight} />
          ))}
        </ul>
      )}
    </>
  )
}
