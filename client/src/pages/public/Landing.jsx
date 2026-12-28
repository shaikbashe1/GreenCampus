import { useQuery } from '@tanstack/react-query'
import { CampusExplorer } from '../../components/campus/CampusExplorer.jsx'
import { ButtonLink, ErrorState, Skeleton } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { CATEGORIES, SDG_NAMES } from '../../lib/constants.js'
import { useTitle } from '../../lib/useTitle.js'

const STEPS = [
  { title: 'Report', text: 'Take a photo, pick the place and say what is wrong.' },
  {
    title: 'The HOD fixes it',
    text: 'The head of that department is told straight away, starts work, and adds a photo of the finished repair.',
  },
  { title: 'You check the fix', text: 'Compare before and after, then rate the work or send it back if it is still broken.' },
]

const EXAMPLES = {
  water: 'Dripping taps, leaking pipes, tanks that overflow',
  electricity: 'Lights, fans and air conditioners left on in empty rooms',
  waste: 'Overflowing bins, litter, food and plastic mixed together',
  green: 'Dry plants, broken branches, lawns nobody waters',
  other: 'Smoke, spills, and anything else that harms the campus',
}

function Total({ label, value }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tabular font-display text-2xl font-bold text-brand">
        {value === undefined ? <Skeleton className="mt-1 h-8 w-14" /> : value}
      </dd>
    </div>
  )
}

export default function Landing() {
  useTitle()
  const { data, error, refetch } = useQuery({
    queryKey: ['map'],
    queryFn: () => api('/public/map'),
    refetchInterval: 60_000,
  })

  return (
    <div className="flex flex-col gap-14 md:gap-20">
      <section className="grid items-start gap-8 lg:grid-cols-[24rem_minmax(0,1fr)] lg:gap-12">
        <div className="flex flex-col gap-6 lg:pt-4">
          <div className="flex flex-col gap-3">
            <h1 className="text-2xl">See what needs fixing on campus, and help get it fixed</h1>
            <p>
              Spotted a leak, lights left on, or a bin that is overflowing? Report it with a photo and follow it until the
              repair is done.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/signup">Sign up</ButtonLink>
            <ButtonLink to="/login" variant="secondary">
              Log in
            </ButtonLink>
          </div>
          {error ? null : (
            <dl className="flex gap-10 border-t border-line pt-5">
              <Total label="Open right now" value={data?.totals.open} />
              <Total label="Resolved so far" value={data?.totals.resolved} />
            </dl>
          )}
        </div>

        <img
          src="/campus/admin-block.webp"
          alt="The LBRCE main building with its dome and front lawn"
          className="aspect-3/2 w-full rounded-3xl border border-line object-cover"
        />
      </section>

      <section>
        <h2 className="mb-3 text-xl">Explore the campus</h2>
        {error ? <ErrorState title="The campus map did not load" error={error} onRetry={refetch} /> : <CampusExplorer />}
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="mb-6 text-xl">
          How a report gets fixed
        </h2>
        <ol className="grid gap-6 md:grid-cols-3 md:gap-8">
          {STEPS.map(({ title, text }, index) => (
            <li key={title} className="flex gap-4 border-t-2 border-leaf pt-4 md:flex-col md:gap-2">
              <span aria-hidden="true" className="tabular font-display text-xl font-bold text-brand">
                {index + 1}
              </span>
              <div>
                <h3 className="text-lg">{title}</h3>
                <p className="mt-1 text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="what">
        <h2 id="what" className="mb-2 text-xl">
          What you can report
        </h2>
        <p className="mb-5 max-w-prose text-muted">
          Every report counts towards one of the Sustainable Development Goals the college works on.
        </p>
        <ul className="border-t border-line">
          {CATEGORIES.map(({ value, label, icon: Icon, sdg }) => (
            <li
              key={value}
              className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-b border-line py-4 md:grid-cols-[1.75rem_14rem_minmax(0,1fr)_19rem] md:items-center"
            >
              <Icon size={24} className="text-brand" aria-hidden="true" />
              <span className="font-semibold">{label}</span>
              <span className="col-start-2 md:col-start-auto">{EXAMPLES[value]}</span>
              <span className="col-start-2 text-sm text-muted md:col-start-auto">
                Goal {sdg}: {SDG_NAMES[sdg]}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
