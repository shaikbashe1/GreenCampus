import { Leaf, Sprout, Trees } from 'lucide-react'
import { plural } from '../../lib/format.js'

const ICONS = { green_starter: Sprout, eco_warrior: Leaf, sustainability_champion: Trees }

export const BadgeIcon = ({ badge, ...props }) => {
  const Icon = ICONS[badge] ?? Leaf
  return <Icon aria-hidden="true" {...props} />
}

// `me` comes from GET /leaderboard. Credit is given only for resolved reports.
export function BadgeProgress({ me }) {
  const { resolved, badges, next } = me
  const goal = next ? badges.find((badge) => badge.name === next.name)?.threshold : null

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-3">
        {badges.map((badge) => (
          <li
            key={badge.key}
            className={`flex items-center gap-3 rounded-lg border px-3 py-3 ${badge.earned ? 'border-leaf bg-leaf-tint' : 'border-dashed border-line-strong'}`}
          >
            <span
              className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full ${badge.earned ? 'bg-leaf text-on-leaf' : 'bg-sunken text-muted'}`}
            >
              <BadgeIcon badge={badge.key} size={24} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{badge.name}</span>
              <span className="block text-sm text-muted">
                {badge.earned ? 'Earned' : `Needs ${plural(badge.threshold, 'resolved report')}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {next && goal ? (
        <div>
          <p id="badge-progress" className="mb-2">
            <span className="font-semibold">{plural(next.remaining, 'more resolved report')}</span> to earn {next.name}.
          </p>
          <div
            role="progressbar"
            aria-labelledby="badge-progress"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={resolved}
            className="h-2.5 max-w-md overflow-hidden rounded-full bg-sunken"
          >
            <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, (resolved / goal) * 100)}%` }} />
          </div>
        </div>
      ) : (
        <p>You have earned every badge, with {plural(resolved, 'resolved report')}.</p>
      )}
    </div>
  )
}
