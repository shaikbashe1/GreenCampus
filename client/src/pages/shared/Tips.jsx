import { Droplets, Trash2, Wind, Zap } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ButtonLink, PageHeader } from '../../components/ui/index.js'
import { TIPS, TOPICS } from '../../data/tips.js'
import { useAuth } from '../../lib/auth.jsx'
import { SDG_NAMES, isStaff } from '../../lib/constants.js'

const ICONS = { water: Droplets, electricity: Zap, waste: Trash2, pollution: Wind }

// The tips themselves are in src/data/tips.js.
export default function Tips() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const topic = TOPICS.find((item) => item.value === params.get('topic')) ?? TOPICS[0]
  const tips = TIPS.filter((tip) => tip.topic === topic.value)

  return (
    <>
      <PageHeader
        title="Sustainability tips"
        actions={isStaff(user) ? null : <ButtonLink to={user ? '/report' : '/signup'}>{user ? 'Report a problem' : 'Sign up to report'}</ButtonLink>}
      >
        Small, specific changes that save water and power, cut waste and keep the air clean on campus.
      </PageHeader>

      <nav aria-label="Tip topics" className="mb-6 flex flex-wrap gap-2">
        {TOPICS.map(({ value, label }) => {
          const Icon = ICONS[value]
          const current = value === topic.value
          return (
            <Link
              key={value}
              to={`?topic=${value}`}
              replace
              aria-current={current ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 font-semibold ${
                current ? 'border-leaf bg-leaf-tint text-brand' : 'border-line-strong bg-surface hover:bg-sunken'
              }`}
            >
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </nav>

      <p className="mb-2 max-w-prose text-lg">{topic.intro}</p>
      <ol className="divide-y divide-line">
        {tips.map((tip) => (
          <li key={tip.id} className="grid gap-x-8 gap-y-1 py-5 md:grid-cols-[18rem_minmax(0,1fr)]">
            <h2 className="text-lg">{tip.title}</h2>
            <div>
              <p className="max-w-prose">{tip.detail}</p>
              <p className="mt-2 text-sm text-muted">
                SDG {tip.sdg}: {SDG_NAMES[tip.sdg]}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}
