import { useQuery } from '@tanstack/react-query'
import { Footprints, Map as MapIcon, MapPin } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../lib/api.js'
import { CampusMap } from '../CampusMap.jsx'
import { Skeleton } from '../ui/index.js'
import { googleEmbed } from './campusPlan.ts'
import './walk.css'
import './explorer.css'

const Walk = lazy(() => import('./Walk.tsx'))

const MODES = [
  { id: 'walk', label: 'Walk', icon: Footprints },
  { id: 'campus', label: 'Campus', icon: MapIcon },
  { id: 'google', label: 'Google Maps', icon: MapPin },
]

// Three ways to see the campus: walk it, see the plan with live issue counts, or open Google's map.
export function CampusExplorer({ signedIn = false }) {
  const [mode, setMode] = useState('walk')
  const navigate = useNavigate()
  const { data, isPending } = useQuery({ queryKey: ['map'], queryFn: () => api('/public/map') })
  const blocks = data?.blocks ?? []
  const counts = Object.fromEntries(blocks.map((block) => [block.block, block.open]))
  const issuesAt = (block) =>
    signedIn ? `/issues?block=${encodeURIComponent(block)}&status=open` : '/login'

  return (
    <section aria-label="Campus" className="explorer flex flex-col gap-3">
      <div className="inline-flex self-start rounded-xl border border-line bg-surface p-1">
        {MODES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 font-semibold ${mode === id ? 'bg-leaf text-on-leaf' : 'text-muted hover:text-brand'}`}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {mode === 'walk' ? (
        <div className="campus walking">
          <Suspense fallback={<Skeleton className="size-full" />}>
            <Walk counts={counts} open={(block) => navigate(issuesAt(block))} report={() => navigate(signedIn ? '/report' : '/signup')} />
          </Suspense>
        </div>
      ) : mode === 'campus' ? (
        <CampusMap blocks={blocks} loading={isPending} hrefFor={signedIn ? (block) => issuesAt(block.block) : undefined} />
      ) : (
        <iframe
          src={googleEmbed}
          title="Google map of Lakireddy Bali Reddy College of Engineering"
          className="h-[70vh] min-h-96 w-full rounded-2xl border border-line"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      )}
    </section>
  )
}
