import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CircleCheck, Phone, Plus, Send, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { IssueCard } from '../../components/issues/IssueCard.jsx'
import { useLocations } from '../../components/issues/IssueFilters.jsx'
import { PlacePicker } from '../../components/issues/PlacePicker.jsx'
import { ReactionButton } from '../../components/issues/ReactionButton.jsx'
import {
  Button,
  ButtonLink,
  ChoiceField,
  FormError,
  PageHeader,
  PhotoInput,
  TextAreaField,
  TextField,
} from '../../components/ui/index.js'
import { tipForCategory } from '../../data/tips.js'
import { api, toFormData } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { CATEGORIES, SEVERITIES } from '../../lib/constants.js'

const STEPS = ['Photo', 'Place', 'Details']
const EMPTY = { photos: [], location: '', exactSpot: '', category: '', severity: '', description: '' }
// Which step each field is on, so an error from the server opens the right one.
const FIELD_STEP = { photos: 1, location: 2, exactSpot: 2, category: 3, severity: 3, description: 3 }

export default function Report() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const { data: places } = useLocations()
  const form = useRef(null)

  const [step, setStep] = useState(1)
  // A QR code opens /report?loc=<location id>, which fills in the place.
  const [values, setValues] = useState({ ...EMPTY, location: params.get('loc') ?? '' })
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)

  // Ignores a place that is no longer in use, for example from an old QR code.
  const placeExists = places?.departments.some((item) => item.locations.some((place) => place.id === values.location))
  const location = placeExists ? values.location : ''

  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
  }
  const goTo = (next) => {
    setStep(next)
    window.scrollTo(0, 0)
  }

  const send = useMutation({
    mutationFn: () => api('/issues', { method: 'POST', body: toFormData({ ...values, location }) }),
    onSuccess: (data) => {
      setResult(data)
      window.scrollTo(0, 0)
      for (const key of ['issues', 'map', 'dashboard']) queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (error) => {
      setErrors(error.fields)
      goTo(Math.min(3, ...Object.keys(error.fields).map((name) => FIELD_STEP[name] ?? 3)))
    },
  })

  const findProblems = () => {
    if (step === 1) return values.photos.length ? {} : { photos: 'Add at least one photo so the HOD can see the problem.' }
    if (step === 2) return location ? {} : { location: 'Choose the place first.' }
    return {
      ...(values.category ? {} : { category: 'Choose what kind of problem it is.' }),
      ...(values.severity ? {} : { severity: 'Choose how serious it is.' }),
      ...(values.description.trim() ? {} : { description: 'Describe the problem in a few words.' }),
    }
  }

  const submit = (event) => {
    event.preventDefault()
    const problems = findProblems()
    setErrors(problems)
    const first = Object.keys(problems)[0]
    if (first) form.current.querySelector(`[name="${first}"]`)?.focus()
    else if (step < 3) goTo(step + 1)
    else if (!send.isPending) send.mutate()
  }

  if (result) {
    return (
      <Sent
        result={result}
        onAnother={() => {
          setResult(null)
          setValues(EMPTY)
          setErrors({})
          send.reset()
          goTo(1)
        }}
      />
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Report a problem" />
      <ol aria-label="Progress" className="mb-6 grid grid-cols-3 gap-2">
        {STEPS.map((name, index) => (
          <li
            key={name}
            aria-current={index + 1 === step ? 'step' : undefined}
            className={`border-t-4 pt-1.5 text-sm ${index < step ? 'border-leaf font-bold text-brand' : 'border-line text-muted'}`}
          >
            {index + 1}. {name}
          </li>
        ))}
      </ol>

      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-6">
        {step === 1 ? (
          <PhotoInput
            label="Add a photo"
            hint="Photograph the problem, not people. You can add up to 3."
            max={3}
            value={values.photos}
            onChange={(photos) => set('photos', photos)}
            error={errors.photos}
          />
        ) : null}

        {step === 2 ? (
          <>
            <PlacePicker
              value={location}
              onChange={(id) => set('location', id)}
              ownDepartment={user.department?.id}
              error={errors.location}
            />
            <TextField
              label="Exact spot"
              optional
              hint="For example: second tap from the left."
              name="exactSpot"
              maxLength={120}
              value={values.exactSpot}
              onChange={(event) => set('exactSpot', event.target.value)}
              error={errors.exactSpot}
            />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <ChoiceField
              legend="What kind of problem is it?"
              name="category"
              options={CATEGORIES}
              value={values.category}
              onChange={(value) => set('category', value)}
              error={errors.category}
              columns="grid-cols-2 sm:grid-cols-3"
            />
            <SimilarIssues location={location} category={values.category} />
            <ChoiceField
              legend="How serious is it?"
              name="severity"
              options={SEVERITIES}
              value={values.severity}
              onChange={(value) => set('severity', value)}
              error={errors.severity}
              columns="grid-cols-1 sm:grid-cols-3"
            />
            {values.category === 'electricity' && values.severity === 'high' ? <ElectricalWarning /> : null}
            <TextAreaField
              label="Describe the problem"
              name="description"
              rows={3}
              maxLength={1000}
              value={values.description}
              onChange={(event) => set('description', event.target.value)}
              error={errors.description}
            />
          </>
        ) : null}

        <FormError>{send.isError ? send.error.message : null}</FormError>

        <div className="flex gap-2">
          {step > 1 ? (
            <Button variant="secondary" icon={ArrowLeft} onClick={() => goTo(step - 1)}>
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button type="submit" className="flex-1">
              Next: {STEPS[step].toLowerCase()}
            </Button>
          ) : (
            <Button type="submit" icon={Send} busy={send.isPending} className="flex-1">
              Send report
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}

// Shown when the same kind of problem is already open at this place. It never blocks sending.
function SimilarIssues({ location, category }) {
  const { data } = useQuery({
    queryKey: ['issues', 'similar', location, category],
    queryFn: () => api('/issues/similar', { query: { location, category } }),
    enabled: Boolean(location && category),
  })
  if (!data?.items.length) return null
  const allMine = data.items.every((issue) => issue.isMine)
  return (
    <section className="rounded-xl border border-leaf px-4 pt-4">
      <h2 className="text-lg">
        {allMine ? 'You already reported this here.' : 'Someone already reported this. Add your support instead?'}
      </h2>
      <p className="text-muted">If yours is a different problem, carry on below.</p>
      <ul className="divide-y divide-line">
        {data.items.map((issue) => (
          <li key={issue.id}>
            <IssueCard issue={issue} showSupport={false} action={<ReactionButton issue={issue} />} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ElectricalWarning() {
  const { data } = useQuery({ queryKey: ['options'], queryFn: () => api('/public/options') })
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl bg-urgent-tint p-4 font-semibold text-urgent">
      <p className="flex gap-2">
        <TriangleAlert size={22} className="mt-0.5 shrink-0" aria-hidden="true" />
        If you see sparks or an exposed wire, call campus security now. Don’t wait for this app.
      </p>
      {data?.securityPhone ? (
        <a
          href={`tel:${data.securityPhone.replace(/[^\d+]/g, '')}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-urgent bg-surface px-4"
        >
          <Phone size={20} aria-hidden="true" />
          Call {data.securityPhone}
        </a>
      ) : null}
    </div>
  )
}

function Sent({ result: { issue, notified }, onAnother }) {
  const tip = tipForCategory(issue.category)
  return (
    <div role="status" className="mx-auto flex max-w-xl flex-col gap-5">
      <CircleCheck size={40} className="text-brand" aria-hidden="true" />
      <PageHeader title="Report sent">
        Your issue ID is <strong className="text-ink">{issue.code}</strong>. The {notified} has been notified.
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to={`/issues/${issue.id}`}>Track this report</ButtonLink>
        <Button variant="secondary" icon={Plus} onClick={onAnother}>
          Report another problem
        </Button>
      </div>
      {tip ? (
        <section className="border-t border-line pt-5">
          <p className="text-sm text-muted">A tip while you wait</p>
          <h2 className="text-lg">{tip.title}</h2>
          <p>{tip.detail}</p>
        </section>
      ) : null}
    </div>
  )
}
