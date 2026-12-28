import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { focusFirstProblem, passwordProblem } from '../../components/account/rules.js'
import { Button, ButtonLink, FormError, PageHeader, PasswordField, useToast } from '../../components/ui/index.js'
import { api } from '../../lib/api.js'
import { homeFor, useAuth } from '../../lib/auth.jsx'

export default function ChangePassword() {
  const { user, setUser, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const form = useRef(null)
  const [values, setValues] = useState({ currentPassword: '', newPassword: '' })
  const [errors, setErrors] = useState({})
  const [focusProblem, setFocusProblem] = useState(0)
  useEffect(() => {
    if (focusProblem) focusFirstProblem(form.current)
  }, [focusProblem])
  const showFirstProblem = () => setFocusProblem((count) => count + 1)

  const forced = user.mustChangePassword
  const min = user.role === 'campus_admin' ? 10 : 8

  const change = useMutation({
    mutationFn: () => api('/auth/change-password', { method: 'POST', body: values }),
    onSuccess: ({ user: updated }) => {
      toast('Password changed')
      setUser(updated)
      navigate(homeFor(updated), { replace: true })
    },
    onError: (error) => {
      setErrors(error.fields)
      showFirstProblem()
    },
  })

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
      currentPassword: values.currentPassword ? undefined : 'Enter your current password.',
      newPassword:
        passwordProblem(values.newPassword, min) ??
        (values.newPassword === values.currentPassword ? 'Choose a password that is different from the current one.' : undefined),
    }
    setErrors(found)
    change.reset()
    if (found.currentPassword || found.newPassword) showFirstProblem()
    else change.mutate()
  }
  const leave = async () => {
    await logout()
    navigate('/')
  }

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title={forced ? 'Choose your own password' : 'Change password'}>
        {forced
          ? 'The password you just used was set up for you. Choose one that only you know to continue.'
          : 'This logs you out on every other device.'}
      </PageHeader>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
        <input type="email" name="email" autoComplete="username" value={user.email} readOnly hidden />
        <PasswordField label="Current password" autoComplete="current-password" {...bind('currentPassword')} />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          hint={`${min} characters or more, and different from the current one.`}
          {...bind('newPassword')}
        />
        <FormError>{change.error && Object.keys(change.error.fields).length === 0 ? change.error.message : null}</FormError>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" busy={change.isPending}>
            Change password
          </Button>
          {forced ? (
            <Button variant="secondary" onClick={leave}>
              Log out
            </Button>
          ) : (
            <ButtonLink to={homeFor(user)} variant="secondary">
              Cancel
            </ButtonLink>
          )}
        </div>
      </form>
    </div>
  )
}
