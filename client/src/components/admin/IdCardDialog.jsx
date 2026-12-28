import { useState } from 'react'
import { Dialog, Skeleton } from '../ui/index.js'

// Shows an ID card from the private route. The image is never cached and has no public address.
export function IdCardDialog({ person, onClose }) {
  return (
    <Dialog open={Boolean(person)} onClose={onClose} title={person ? `ID card of ${person.name}` : ''}>
      {person ? <IdCard key={person.id} person={person} /> : null}
    </Dialog>
  )
}

function IdCard({ person }) {
  const [state, setState] = useState('loading')
  if (state === 'missing') {
    return (
      <p className="text-muted">
        There is no ID card on file for {person.name}. Faculty who are promoted to HOD were checked when their account was first approved, and
        that card was deleted then.
      </p>
    )
  }
  return (
    <>
      {state === 'loading' ? <Skeleton className="aspect-8/5 w-full" /> : null}
      <img
        src={`/api/id-documents/${person.id}`}
        alt={`College ID card of ${person.name}`}
        onLoad={() => setState('ready')}
        onError={() => setState('missing')}
        className={`w-full rounded-lg border border-line ${state === 'ready' ? '' : 'sr-only'}`}
      />
      <p className="text-sm text-muted">Only you and {person.name} can open this card.</p>
    </>
  )
}
