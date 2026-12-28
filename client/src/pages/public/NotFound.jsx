import { MapPinOff } from 'lucide-react'
import { ButtonLink, EmptyState } from '../../components/ui/index.js'
import { homeFor, useAuth } from '../../lib/auth.jsx'
import { useTitle } from '../../lib/useTitle.js'

export default function NotFound() {
  useTitle('Page not found')
  const { user } = useAuth()
  return (
    <div className="mx-auto max-w-xl">
      <EmptyState
        icon={MapPinOff}
        title="We could not find this page"
        action={<ButtonLink to={user ? homeFor(user) : '/'}>{user ? 'Go to your home screen' : 'Go to the campus map'}</ButtonLink>}
      >
        The link may be old, or the address may have a typing mistake.
      </EmptyState>
    </div>
  )
}
