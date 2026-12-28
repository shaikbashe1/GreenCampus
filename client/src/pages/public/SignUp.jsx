import { useMutation } from '@tanstack/react-query'
import { ChevronRight, GraduationCap, Presentation } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { ApplicantFields } from '../../components/account/ApplicantFields.jsx'
import { ApplicantPhotos } from '../../components/account/ApplicantPhotos.jsx'
import { readSignupToken } from '../../components/account/GoogleButton.jsx'
import { focusFirstProblem } from '../../components/account/rules.js'
import { Steps } from '../../components/account/Steps.jsx'
import { useApplicantForm } from '../../components/account/useApplicantForm.js'
import { Button, FormError, PageHeader, useToast } from '../../components/ui/index.js'
import { api, toFormData } from '../../lib/api.js'
import { safeNext, useAuth } from '../../lib/auth.jsx'

const ROLES = [
  {
    role: 'student',
    icon: GraduationCap,
    title: 'Student',
    text: 'Have your roll number and college ID card ready.',
  },
  {
    role: 'faculty',
    icon: Presentation,
    title: 'Faculty',
    text: 'Have your registration number and faculty ID card ready. You also add a photo of yourself.',
  },
]

// Keeps where they were heading, and any Google sign-up in progress, across these pages.
const carryQuery = (params) => {
  const keep = new URLSearchParams()
  const next = safeNext(params.get('next'))
  if (next) keep.set('next', next)
  if (params.get('google')) keep.set('google', params.get('google'))
  const text = keep.toString()
  return text ? `?${text}` : ''
}

function ChooseRole() {
  const [params] = useSearchParams()
  const query = carryQuery(params)
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Sign up">
        Your department checks your ID card before you can report. Tell us who you are to get started.
      </PageHeader>
      <ul className="grid gap-4 sm:grid-cols-2">
        {ROLES.map(({ role, icon: Icon, title, text }) => (
          <li key={role}>
            <Link
              to={`/signup/${role}${query}`}
              className="flex h-full items-start gap-4 rounded-xl border border-line-strong bg-surface p-5 hover:border-leaf hover:bg-leaf-tint"
            >
              <Icon size={28} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-display text-lg font-bold text-brand">{title}</span>
                <span className="text-muted">{text}</span>
              </span>
              <ChevronRight size={22} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8">
        Already have an account?{' '}
        <Link to={`/login${query}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">
          Log in
        </Link>
      </p>
    </div>
  )
}

function SignUpForm({ role }) {
  const student = role === 'student'
  const { setUser } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  // Google has already proved this address, so there is no password step and the address cannot change.
  const [google] = useState(() => (params.get('google') ? readSignupToken(params.get('google')) : null))
  const details = useApplicantForm({
    role,
    withPassword: !google,
    initial: google ? { name: google.name, email: google.email } : {},
  })
  const [photo, setPhoto] = useState([])
  const [idCard, setIdCard] = useState([])
  const [photoErrors, setPhotoErrors] = useState({})
  const [focusProblem, setFocusProblem] = useState(0)
  const form = useRef(null)
  const heading = useRef(null)

  // The step is in the address so the browser's Back button returns to the details without losing them.
  const step = params.get('step') === '2' && details.isComplete() ? 2 : 1
  const goTo = (target, options) => {
    const updated = new URLSearchParams(params)
    if (target === 2) updated.set('step', '2')
    else updated.delete('step')
    setParams(updated, options)
  }

  const lastStep = useRef(step)
  useEffect(() => {
    if (lastStep.current === step) return
    lastStep.current = step
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step])
  useEffect(() => {
    if (focusProblem) focusFirstProblem(form.current)
  }, [focusProblem])
  const showFirstProblem = () => setFocusProblem((count) => count + 1)

  const create = useMutation({
    mutationFn: () =>
      api(`/auth/signup/${role}`, {
        method: 'POST',
        body: toFormData({
          ...details.cleaned(),
          googleToken: google?.token,
          idCard: idCard[0],
          photo: student ? undefined : photo[0],
        }),
      }),
    onSuccess: ({ user }) => {
      toast('Account created')
      setUser(user)
    },
    onError: (error) => {
      const { idCard: cardProblem, photo: photoProblem } = error.fields
      setPhotoErrors({ idCard: cardProblem, photo: photoProblem })
      if (details.takeServerErrors(error.fields)) goTo(1, { replace: true })
      showFirstProblem()
    },
  })

  const submit = (event) => {
    event.preventDefault()
    if (step === 1) {
      create.reset()
      if (details.validate()) goTo(2)
      else showFirstProblem()
      return
    }
    const missing = {
      ...(student || photo.length ? {} : { photo: 'Add a photo of yourself.' }),
      ...(idCard.length ? {} : { idCard: 'Add a photo of your ID card.' }),
    }
    setPhotoErrors(missing)
    create.reset()
    if (Object.keys(missing).length) showFirstProblem()
    else create.mutate()
  }

  const secondStep = student ? 'ID card' : 'Photo and ID card'
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={student ? 'Sign up as a student' : 'Sign up as faculty'}>
        <Link to={`/signup${carryQuery(params)}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">
          {student ? 'Not a student? Change this' : 'Not faculty? Change this'}
        </Link>
      </PageHeader>
      {google ? (
        <p className="mb-5 rounded-lg bg-leaf-tint px-4 py-3">
          Continuing with Google as <span className="font-semibold break-all">{google.email}</span>. You will log in with Google, so
          there is no password to choose.
        </p>
      ) : null}
      <Steps labels={['Your details', secondStep]} current={step} />
      <h2 ref={heading} tabIndex={-1} className="sr-only">
        Step {step} of 2: {step === 1 ? 'Your details' : secondStep}
      </h2>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-6">
        {step === 1 ? (
          <ApplicantFields role={role} form={details} withPassword={!google} lockedEmail={Boolean(google)} />
        ) : (
          <ApplicantPhotos
            role={role}
            photo={photo}
            idCard={idCard}
            errors={photoErrors}
            onPhoto={(files) => {
              setPhoto(files)
              setPhotoErrors((current) => ({ ...current, photo: undefined }))
            }}
            onIdCard={(files) => {
              setIdCard(files)
              setPhotoErrors((current) => ({ ...current, idCard: undefined }))
            }}
          />
        )}
        {create.error?.code === 'GOOGLE_RESTART' ? (
          <FormError>
            {create.error.message}{' '}
            <Link to="/login" className="font-semibold underline">
              Go back to the login page
            </Link>
          </FormError>
        ) : (
          <FormError>{create.error?.message}</FormError>
        )}
        <div className="flex flex-wrap gap-3">
          {step === 1 ? (
            <Button type="submit" className="max-sm:w-full">
              Continue
            </Button>
          ) : (
            <>
              <Button type="submit" busy={create.isPending} className="max-sm:w-full">
                Create account
              </Button>
              <Button variant="secondary" disabled={create.isPending} onClick={() => goTo(1)} className="max-sm:w-full">
                Back to details
              </Button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}

export default function SignUp() {
  const { role } = useParams()
  const [params] = useSearchParams()
  if (!role) return <ChooseRole />
  if (!ROLES.some((item) => item.role === role)) return <Navigate to={`/signup${carryQuery(params)}`} replace />
  // The key gives each role its own fresh form.
  return <SignUpForm key={role} role={role} />
}
