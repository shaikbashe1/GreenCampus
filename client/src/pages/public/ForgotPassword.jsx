import { useMutation } from '@tanstack/react-query'
import { MailCheck } from 'lucide-react'
import { useState } from 'react'
import { Button, ButtonLink, EmptyState, FormError, PageHeader, TextField } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { useTitle } from '../../lib/useTitle.js'

export default function ForgotPassword() {
  useTitle('Forgot password')
  const [email, setEmail] = useState('')
  const [problem, setProblem] = useState(null)
  const send = useMutation({
    mutationFn: () => api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } }),
    onError: (error) => setProblem(error.fields.email ?? null),
  })

  if (send.isSuccess) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          icon={MailCheck}
          title="Check your email"
          action={
            <ButtonLink to="/login" variant="secondary">
              Go to log in
            </ButtonLink>
          }
        >
          If an account uses {email.trim()}, we sent a link to its main email address. It works once, for 24 hours. Look in
          spam too.
        </EmptyState>
      </div>
    )
  }

  const submit = (event) => {
    event.preventDefault()
    if (!email.trim()) return setProblem('Enter your email address.')
    setProblem(null)
    send.mutate()
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Forgot password">Enter your email and we will send you a link to choose a new one.</PageHeader>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <TextField
          label="Email or college email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={problem}
        />
        <FormError>{send.error && !send.error.fields.email ? send.error.message : null}</FormError>
        <Button type="submit" busy={send.isPending}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">The campus admin cannot reset their password here.</p>
    </div>
  )
}
