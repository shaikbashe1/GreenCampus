import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, CircleCheck, ThumbsUp } from 'lucide-react'
import { api } from '../../lib/api.js'
import { useAuth } from '../../lib/auth.jsx'
import { Button, useToast } from '../ui/index.js'

const KINDS = {
  support: { label: 'Me too', done: 'Me too added', icon: ThumbsUp, count: 'supportCount', mine: 'supportedByMe', after: 'You tapped Me too' },
  verify: { label: 'Verify', done: 'Issue verified', icon: BadgeCheck, count: 'verifyCount', mine: 'verifiedByMe', after: 'You verified this' },
}

// "Me too" for students, "Verify" for faculty. Shows nothing when this person can do neither.
export function ReactionButton({ issue, onDone, variant = 'secondary', className = '' }) {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const kind = user?.role === 'faculty' ? 'verify' : 'support'
  const { label, done, icon, count, mine, after } = KINDS[kind]

  const react = useMutation({
    mutationFn: () => api(`/issues/${issue.id}/${kind}`, { method: 'POST' }),
    onSuccess: ({ issue: updated }) => {
      toast(done)
      queryClient.setQueryData(['issue', issue.id], { issue: updated })
      for (const key of ['issues', 'map', 'dashboard']) queryClient.invalidateQueries({ queryKey: [key] })
      onDone?.(updated)
    },
    onError: (error) => {
      toast.error(error.message)
      queryClient.invalidateQueries({ queryKey: ['issues'] })
      queryClient.invalidateQueries({ queryKey: ['issue', issue.id] })
    },
  })

  const reacted = issue[mine] || react.isSuccess
  if (reacted) {
    return (
      <span className={`tabular inline-flex min-h-11 items-center gap-2 font-semibold text-brand ${className}`}>
        <CircleCheck size={20} aria-hidden="true" />
        {after}
      </span>
    )
  }
  if (!issue.can?.[kind]) return null
  return (
    <Button variant={variant} icon={icon} busy={react.isPending} onClick={() => react.mutate()} className={`tabular ${className}`}>
      {label}
      {issue[count] ? <span aria-hidden="true">({issue[count]})</span> : null}
      {issue[count] ? <span className="sr-only">, {issue[count]} so far</span> : null}
    </Button>
  )
}
