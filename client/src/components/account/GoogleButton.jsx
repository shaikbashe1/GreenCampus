import { useEffect, useRef, useState } from 'react'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const SRC = 'https://accounts.google.com/gsi/client'

let loading
// Loads Google's script once, however many buttons ask for it.
function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve()
    const existing = document.querySelector(`script[src="${SRC}"]`)
    const script = existing ?? document.createElement('script')
    script.addEventListener('load', resolve)
    script.addEventListener('error', () => reject(new Error('Google sign-in did not load.')))
    if (!existing) {
      script.src = SRC
      script.async = true
      document.head.append(script)
    }
    return undefined
  })
  return loading
}

// Renders nothing at all until GOOGLE_CLIENT_ID is set up, so the app works without it.
export function GoogleButton({ onCredential, text = 'signin_with' }) {
  const holder = useRef(null)
  const latest = useRef(onCredential)
  latest.current = onCredential
  const [problem, setProblem] = useState(null)

  useEffect(() => {
    if (!CLIENT_ID) return undefined
    let cancelled = false
    loadGoogle()
      .then(() => {
        if (cancelled || !holder.current) return
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: ({ credential }) => latest.current(credential),
        })
        // Clears the old button first, so a second run in development does not draw two.
        holder.current.replaceChildren()
        window.google.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: 320,
          text,
        })
      })
      .catch(() => {
        if (!cancelled) setProblem('Google sign-in did not load. Use your email and password instead.')
      })
    return () => {
      cancelled = true
    }
  }, [text])

  if (!CLIENT_ID) return null
  return (
    <div className="flex flex-col gap-2">
      <div ref={holder} className="flex min-h-11 justify-center [color-scheme:light]" />
      {problem ? <p className="text-sm text-muted">{problem}</p> : null}
    </div>
  )
}

// Reads the name and address out of our own sign-up token, only to fill the form in.
// The server checks the token again when the form is sent, so this is never a security decision.
export function readSignupToken(token) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const text = decodeURIComponent(
      atob(base64)
        .split('')
        .map((letter) => `%${letter.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    const data = JSON.parse(text)
    if (data.purpose === 'google_signup' && data.email) return { token, email: data.email, name: data.name ?? '' }
  } catch {
    // An unreadable token is refused by the server when the form is sent.
  }
  return null
}
