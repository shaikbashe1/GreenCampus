import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api.js'
import { formatDateTime } from '../../lib/format.js'
import { Button, Dialog, ErrorState, SkeletonList, useToast } from '../ui/index.js'
import { CopyField } from './CopyField.jsx'
import { EmailState } from './EmailState.jsx'

// The saved email cannot be clicked in the preview, so a set-password link is also shown as text.
function passwordLinkIn(html) {
  const match = html.match(/href="([^"]*\/set-password\?token=[^"]+)"/)
  return match ? match[1].replaceAll('&amp;', '&') : null
}

export function EmailDialog({ id, onClose }) {
  return (
    <Dialog wide open={Boolean(id)} onClose={onClose} title="Saved email">
      {id ? <Email key={id} id={id} /> : null}
    </Dialog>
  )
}

function Email({ id }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [height, setHeight] = useState(400)
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin', 'outbox', 'email', id],
    queryFn: () => api(`/admin/outbox/${id}`),
  })
  const retry = useMutation({
    mutationFn: () => api(`/admin/outbox/${id}/retry`, { method: 'POST' }),
    onSuccess: ({ email }) => (email.state === 'not_sent' ? toast.error(email.error) : toast('Sending again')),
    onError: (problem) => toast.error(problem.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'outbox'] }),
  })

  if (isPending) return <SkeletonList rows={3} className="h-20" label="Loading email" />
  if (error) return <ErrorState error={error} onRetry={refetch} />

  const { email } = data
  const link = passwordLinkIn(email.html)
  const canRetry = email.state === 'failed' || email.state === 'not_sent'

  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold break-words">{email.subject}</p>
        <p className="break-all text-muted">
          To {email.to}, {formatDateTime(email.createdAt)}
        </p>
        <EmailState state={email.state} />
        {email.error ? <p className="text-muted">{email.error}</p> : null}
      </div>

      {canRetry && email.sensitive ? (
        <p className="text-muted">This held a login code, so it cannot be sent again. Log in again to get a new code.</p>
      ) : canRetry ? (
        <div>
          <Button variant="secondary" icon={RotateCcw} busy={retry.isPending} onClick={() => retry.mutate()}>
            Send again
          </Button>
        </div>
      ) : null}

      {link ? (
        <CopyField label="Set-password link" hint={`If the email cannot be sent, give this link to ${email.to} yourself. It works once.`} value={link} />
      ) : null}

      <iframe
        title={`Preview of ${email.subject}`}
        sandbox="allow-same-origin"
        srcDoc={email.html}
        style={{ height }}
        onLoad={(event) => setHeight(event.currentTarget.contentDocument.documentElement.scrollHeight)}
        className="w-full rounded-lg border border-line"
      />
    </>
  )
}
