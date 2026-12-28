import { useMutation } from '@tanstack/react-query'
import { Clock, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ApplicantFields } from '../../components/account/ApplicantFields.jsx'
import { ApplicantPhotos } from '../../components/account/ApplicantPhotos.jsx'
import { focusFirstProblem } from '../../components/account/rules.js'
import { useApplicantForm } from '../../components/account/useApplicantForm.js'
import { Button, FormError, PageHeader, useToast } from '../../components/ui/index.js'
import { api, toFormData } from '../../lib/api.js'
import { homeFor, useAuth } from '../../lib/auth.jsx'
import { ROLE_LABELS } from '../../lib/constants.js'
import { formatDate } from '../../lib/format.js'

const CHECK_EVERY = 15_000

function SubmittedDetails({ user }) {
  const [cardFailed, setCardFailed] = useState(false)
  const rows = [
    ['Name', user.name],
    ['Role', ROLE_LABELS[user.role]],
    ['Department', user.department?.name],
    [user.role === 'student' ? 'Roll number' : 'Registration number', user.rollNo ?? user.regNo],
    ['Email', user.email],
    ['College email', user.collegeEmail],
    ['Mobile number', user.mobile],
    ['Sent on', formatDate(user.createdAt)],
  ].filter(([, value]) => value)
  return (
    <section aria-labelledby="sent">
      <h2 id="sent" className="mb-3 text-lg">
        What you sent
      </h2>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_16rem]">
        <dl className="border-t border-line">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-x-4 border-b border-line py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="text-muted">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {cardFailed ? null : (
          <figure className="max-w-64">
            <img
              src={`/api/id-documents/${user.id}`}
              alt="The ID card you sent"
              onError={() => setCardFailed(true)}
              className="w-full rounded-lg border border-line bg-sunken"
            />
            <figcaption className="mt-1.5 text-sm text-muted">Only you and the person approving you can open this.</figcaption>
          </figure>
        )}
      </div>
    </section>
  )
}

function Pending({ user, refetch }) {
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  const check = async () => {
    setChecking(true)
    const { data, error } = await refetch()
    setChecking(false)
    if (error) toast.error(error.message)
    else if (data?.user?.accountStatus === 'pending_approval') toast('Still waiting for approval')
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10">
      <section>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-md bg-pending-tint px-2 py-0.5 text-sm font-semibold text-pending">
          <Clock size={16} aria-hidden="true" />
          Not approved yet
        </span>
        <PageHeader
          title="Waiting for approval"
          actions={
            <Button variant="secondary" icon={RotateCcw} busy={checking} onClick={check}>
              Check again
            </Button>
          }
        >
          The HOD of {user.department?.name ?? 'your department'} compares your details with your ID card. If the department
          has no HOD yet, the campus admin does it.
        </PageHeader>
        <h2 className="mb-2 text-lg">What happens next</h2>
        <ol className="ml-5 flex max-w-prose list-decimal flex-col gap-1.5 marker:font-semibold marker:text-brand">
          <li>
            You get an email at <span className="font-semibold break-all">{user.email}</span> with the decision.
          </li>
          <li>Once you are approved, this page opens your home screen by itself and your ID card photo is deleted.</li>
          <li>If something needs correcting, you will see the reason here and can send your details again.</li>
        </ol>
      </section>
      <SubmittedDetails user={user} />
    </div>
  )
}

function Rejected({ user }) {
  const { setUser } = useAuth()
  const toast = useToast()
  const details = useApplicantForm({
    role: user.role,
    initial: {
      name: user.name,
      email: user.email,
      collegeEmail: user.collegeEmail,
      mobile: user.mobile,
      rollNo: user.rollNo,
      regNo: user.regNo,
      department: user.department?.id,
    },
  })
  const [photo, setPhoto] = useState([])
  const [idCard, setIdCard] = useState([])
  const [photoErrors, setPhotoErrors] = useState({})
  const [focusProblem, setFocusProblem] = useState(0)
  const form = useRef(null)
  useEffect(() => {
    if (focusProblem) focusFirstProblem(form.current)
  }, [focusProblem])
  const showFirstProblem = () => setFocusProblem((count) => count + 1)

  const send = useMutation({
    mutationFn: () =>
      api('/auth/application', {
        method: 'PUT',
        body: toFormData({ ...details.cleaned(), idCard: idCard[0], photo: photo[0] }),
      }),
    onSuccess: ({ user: updated }) => {
      toast('Sent for approval again')
      window.scrollTo(0, 0)
      setUser(updated)
    },
    onError: (error) => {
      details.takeServerErrors(error.fields)
      setPhotoErrors({ idCard: error.fields.idCard, photo: error.fields.photo })
      showFirstProblem()
    },
  })
  const submit = (event) => {
    event.preventDefault()
    send.reset()
    if (details.validate()) send.mutate()
    else showFirstProblem()
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Your account was not approved">
        Correct what the reviewer asked for, then send your details again.
      </PageHeader>
      <div className="mb-8 border-l-4 border-leaf pl-4">
        <h2 className="text-lg">Reason</h2>
        <p className="mt-1 break-words whitespace-pre-line">{user.rejectReason || 'No reason was given. Ask your department office.'}</p>
      </div>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-6">
        <ApplicantFields role={user.role} form={details} />
        <ApplicantPhotos
          keep
          role={user.role}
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
        <FormError>{send.error?.message}</FormError>
        <div>
          <Button type="submit" busy={send.isPending} className="max-sm:w-full">
            Send for approval again
          </Button>
        </div>
      </form>
    </div>
  )
}

export default function Waiting() {
  const { user, refetch } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const status = user.accountStatus
  const [startedWaiting] = useState(status !== 'active')

  // Live updates usually bring the news first. This covers a phone that lost its connection.
  useEffect(() => {
    if (status !== 'pending_approval') return undefined
    const timer = setInterval(() => {
      if (!document.hidden) refetch()
    }, CHECK_EVERY)
    return () => clearInterval(timer)
  }, [status, refetch])

  useEffect(() => {
    if (status !== 'active' || !startedWaiting) return
    toast('Your account is approved')
    navigate(homeFor(user), { replace: true })
  }, [status, startedWaiting, user, navigate, toast])

  if (status === 'active') return startedWaiting ? null : <Navigate to={homeFor(user)} replace />
  if (status === 'rejected') return <Rejected key={user.id} user={user} />
  return <Pending user={user} refetch={refetch} />
}
