import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { focusFirstProblem } from '../../components/account/rules.js'
import { Button, FormError, PageHeader, PasswordField, TextField } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { safeNext, useAuth } from '../../lib/auth.jsx'

// Shown only to the campus admin, when two-step login is switched on.
function CodeStep({ challenge, onRestart }) {
  const { setUser } = useAuth()
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState(null)
  const input = useRef(null)
  const verify = useMutation({
    mutationFn: () => api('/auth/verify-code', { method: 'POST', body: { challenge, code: code.replace(/\s/g, '') } }),
    onSuccess: ({ user }) => setUser(user),
    onError: (error) => {
      setProblem(error.fields.code ?? error.message)
      input.current?.querySelector('input')?.select()
    },
  })

  useEffect(() => input.current?.querySelector('input')?.focus(), [])

  const submit = (event) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code.replace(/\s/g, ''))) {
      setProblem('Enter the 6-digit code.')
      input.current?.querySelector('input')?.focus()
      return
    }
    setProblem(null)
    verify.mutate()
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Enter your login code">We emailed you a 6-digit code. It works once, for 10 minutes.</PageHeader>
      <form ref={input} noValidate onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          label="6-digit code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={problem}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={verify.isPending}>
            Check code
          </Button>
          <Button variant="quiet" onClick={onRestart}>
            Get a new code
          </Button>
        </div>
      </form>
    </div>
  )
}

export default function Login() {
  const { setUser } = useAuth()
  const [params] = useSearchParams()
  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [challenge, setChallenge] = useState(null)
  const form = useRef(null)
  const next = safeNext(params.get('next'))
  const signUpLink = `/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`

  const login = useMutation({
    mutationFn: () => api('/auth/login', { method: 'POST', body: { email: values.email.trim(), password: values.password } }),
    onSuccess: ({ user, twoFactorRequired, challenge: issued }) => {
      if (twoFactorRequired) setChallenge(issued)
      // The route guard then continues to `next`, or to this person's home.
      else setUser(user)
    },
    onError: (error) => {
      setErrors(error.fields)
      requestAnimationFrame(() => focusFirstProblem(form.current))
    },
  })

  if (challenge) {
    const restart = () => {
      setChallenge(null)
      setValues((current) => ({ ...current, password: '' }))
      login.reset()
    }
    return <CodeStep challenge={challenge} onRestart={restart} />
  }

  const bind = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues((current) => ({ ...current, [name]: event.target.value }))
      setErrors((current) => ({ ...current, [name]: undefined }))
    },
  })
  const submit = (event) => {
    event.preventDefault()
    const found = {
      ...(values.email.trim() ? {} : { email: 'Enter your email address.' }),
      ...(values.password ? {} : { password: 'Enter your password.' }),
    }
    setErrors(found)
    login.reset()
    if (Object.keys(found).length) requestAnimationFrame(() => focusFirstProblem(form.current))
    else login.mutate()
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Log in">
        {next?.startsWith('/report') ? 'Log in to report a problem here.' : 'Students, faculty and HODs all log in here.'}
      </PageHeader>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          label="Email or college email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          {...bind('email')}
        />
        <PasswordField label="Password" autoComplete="current-password" {...bind('password')} />
        <FormError>{login.error && Object.keys(login.error.fields).length === 0 ? login.error.message : null}</FormError>
        <Button type="submit" busy={login.isPending}>
          Log in
        </Button>
      </form>
      <div className="mt-8 flex flex-col gap-2 border-t border-line pt-5">
        <p>
          New to GreenCampus?{' '}
          <Link to={signUpLink} className="inline-flex min-h-11 items-center font-semibold text-brand underline">
            Sign up
          </Link>
        </p>
        <p className="text-muted">Forgot your password? Ask the campus admin to email you a new link.</p>
      </div>
    </div>
  )
}
