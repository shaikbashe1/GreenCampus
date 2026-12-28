import { useMutation, useQuery } from '@tanstack/react-query'
import { Link2Off } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { focusFirstProblem, passwordProblem } from '../../components/account/rules.js'
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  FormError,
  PageHeader,
  PasswordField,
  SkeletonList,
  useToast,
} from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { homeFor, useAuth } from '../../lib/auth.jsx'
import { useTitle } from '../../lib/useTitle.js'

function DeadLink() {
  useTitle('Link no longer works')
  return (
    <div className="mx-auto max-w-xl">
      <EmptyState
        icon={Link2Off}
        title="This link no longer works"
        action={
          <ButtonLink to="/login" variant="secondary">
            Go to log in
          </ButtonLink>
        }
      >
        A password link works once, for 24 hours. Use "Forgot password?" on the login page to get a new one. If you have already chosen a
        password, you can log in with it.
      </EmptyState>
    </div>
  )
}

function PasswordForm({ token, person }) {
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const form = useRef(null)
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState(null)
  useEffect(() => {
    if (problem) focusFirstProblem(form.current)
  }, [problem])

  const save = useMutation({
    mutationFn: () => api('/auth/set-password', { method: 'POST', body: { token, password } }),
    onSuccess: ({ user }) => {
      toast('Password saved')
      setUser(user)
      navigate(homeFor(user), { replace: true })
    },
    onError: (error) => setProblem(error.fields.password ?? null),
  })
  if (save.error?.status === 404) return <DeadLink />

  const submit = (event) => {
    event.preventDefault()
    const found = passwordProblem(password) ?? null
    setProblem(found)
    if (found) focusFirstProblem(form.current)
    else save.mutate()
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title={`Welcome, ${person.name}`}>
        {person.department ? `${person.department.name} (${person.department.code}). ` : ''}Choose a password to open your
        account.
      </PageHeader>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
        {/* Lets password managers save the new password against the right account. */}
        <input type="email" name="email" autoComplete="username" value={person.email} readOnly hidden />
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          hint="8 characters or more."
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            if (problem) setProblem(passwordProblem(event.target.value) ?? null)
          }}
          error={problem}
        />
        <FormError>{save.error && !save.error.fields.password ? save.error.message : null}</FormError>
        <Button type="submit" busy={save.isPending}>
          Save password
        </Button>
      </form>
      <p className="mt-6 text-sm break-words text-muted">You will log in with {person.email}.</p>
    </div>
  )
}

export default function SetPassword() {
  const [params] = useSearchParams()
  // Kept from the first render: the link stops working as soon as it is used.
  const [token] = useState(params.get('token') ?? '')
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['set-password', token],
    queryFn: () => api(`/auth/set-password/${encodeURIComponent(token)}`),
    enabled: Boolean(token),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const [person, setPerson] = useState(null)
  useEffect(() => {
    if (data) setPerson(data)
  }, [data])

  if (person) return <PasswordForm token={token} person={person} />
  if (!token || error?.status === 404) return <DeadLink />
  if (error) {
    return (
      <div className="mx-auto max-w-md">
        <ErrorState title="We could not check your link" error={error} onRetry={refetch} />
      </div>
    )
  }
  if (isPending || data) {
    return (
      <div className="mx-auto max-w-md">
        <SkeletonList rows={3} className="h-12" label="Checking your link" />
      </div>
    )
  }
  return null
}
