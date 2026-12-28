import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BadgeProgress } from '../../components/issues/BadgeProgress.jsx'
import { Avatar, Button, ButtonLink, ErrorState, FormError, PageHeader, PhotoInput, SkeletonList, TextField, useToast } from '../../components/ui/index.js'
import { api, toFormData } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { ROLE_LABELS } from '../../lib/constants.js'

export default function Profile() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const badges = useQuery({ queryKey: ['leaderboard'], queryFn: () => api('/leaderboard') })

  const details = [
    ['Name', user.name],
    ['Role', ROLE_LABELS[user.role]],
    ['Department', user.department?.name],
    ['Email', user.email],
    ['College email', user.collegeEmail],
    ['Mobile number', user.mobile],
    ['Roll number', user.rollNo],
    ['Registration number', user.regNo],
  ].filter(([, value]) => value)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <section>
        <PageHeader title="Your profile" actions={<Avatar photo={user.photo} name={user.name} size="size-14" />} />
        <dl className="divide-y divide-line border-y border-line">
          {details.map(([label, value]) => (
            <div key={label} className="grid gap-x-4 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="text-muted">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-muted">Your numbers are shown only to you, your HOD and the campus admin.</p>
      </section>

      <EditProfile user={user} />

      <section>
        <h2 className="mb-3 text-xl">Your badges</h2>
        {badges.isPending ? (
          <SkeletonList rows={1} className="h-20" label="Loading badges" />
        ) : badges.error ? (
          <ErrorState error={badges.error} onRetry={badges.refetch} title="Your badges did not load" />
        ) : badges.data.me ? (
          <BadgeProgress me={badges.data.me} />
        ) : null}
      </section>

      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/change-password" variant="secondary" icon={KeyRound}>
          Change password
        </ButtonLink>
        <Button
          variant="secondary"
          icon={LogOut}
          onClick={async () => {
            await logout()
            navigate('/')
          }}
        >
          Log out
        </Button>
      </div>
    </div>
  )
}

function EditProfile({ user }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [mobile, setMobile] = useState(user.mobile ?? '')
  const [photo, setPhoto] = useState([])
  const changed = mobile.trim() !== (user.mobile ?? '') || photo.length > 0
  const save = useMutation({
    mutationFn: () =>
      api('/auth/profile', {
        method: 'PATCH',
        body: toFormData({ mobile: mobile.trim() === (user.mobile ?? '') ? '' : mobile.trim(), photo }),
      }),
    onSuccess: async () => {
      // Refetches the signed-in account, so the new photo shows everywhere.
      await queryClient.invalidateQueries()
      setPhoto([])
      toast('Profile saved')
    },
  })
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (changed && !save.isPending) save.mutate()
      }}
    >
      <h2 className="text-xl">Edit your profile</h2>
      <TextField label="Mobile number" type="tel" inputMode="numeric" value={mobile} onChange={(event) => setMobile(event.target.value)} error={save.error?.fields.mobile} />
      <PhotoInput label="New photo (optional)" camera="user" value={photo} onChange={setPhoto} error={save.error?.fields.photo} />
      <FormError>{save.error?.message}</FormError>
      <Button type="submit" busy={save.isPending} disabled={!changed} className="self-start">
        Save profile
      </Button>
    </form>
  )
}
