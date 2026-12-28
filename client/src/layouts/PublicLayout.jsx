import { Link, useLocation } from 'react-router'
import { AccountMenu } from '../components/AccountMenu.jsx'
import { Logo } from '../components/Logo.jsx'
import { useAuth } from '../lib/auth.jsx'
import { PageArea, SkipLink } from './shared.jsx'

const LINK = 'inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 sm:px-3 font-semibold hover:bg-leaf-tint'

export default function PublicLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b border-line bg-surface text-brand">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2">
          <Link to="/" className="inline-flex min-h-11 items-center rounded-lg" aria-label="GreenCampus home">
            <Logo />
          </Link>
          {user ? (
            <AccountMenu />
          ) : (
            <nav aria-label="Main" className="flex items-center">
              <Link to="/guide" className={LINK}>
                Guide
              </Link>
              <Link to="/tips" className={`${LINK} max-sm:hidden`}>
                Tips
              </Link>
              {pathname === '/login' ? null : (
                <Link to="/login" className={LINK}>
                  Log in
                </Link>
              )}
              {pathname.startsWith('/signup') ? null : (
                <Link to="/signup" className={LINK}>
                  Sign up
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>
      <PageArea className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10" />
      <footer className="border-t border-line px-4 py-6">
        <p className="mx-auto max-w-6xl text-sm text-muted">
          GreenCampus supports Sustainable Development Goals 6, 7, 11, 12 and 13. Built for SustainTech Sprint 2K26 by Team T34, LBRCE.
        </p>
      </footer>
    </div>
  )
}
