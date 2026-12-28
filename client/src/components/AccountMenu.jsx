import { BookOpen, KeyRound, LogOut, Moon, Sun, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth.jsx'
import { ROLE_LABELS, isReporter } from '../lib/constants.js'
import { useTheme } from '../lib/theme.js'
import { Popover } from './Popover.jsx'
import { Avatar } from './ui/index.js'

const ITEM = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-sunken'

export function AccountMenu() {
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  if (!user) return null
  const ThemeIcon = theme === 'dark' ? Sun : Moon

  return (
    <Popover
      className="absolute top-full right-0 mt-2 w-72 p-2"
      trigger={(props) => (
        <button type="button" aria-label="Your account" className="inline-flex size-11 items-center justify-center rounded-full" {...props}>
          <Avatar photo={user.photo} name={user.name} size="size-9" />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="border-b border-line px-3 pt-1 pb-3">
            <p className="font-semibold break-words">{user.name}</p>
            <p className="text-sm text-muted">
              {ROLE_LABELS[user.role]}
              {user.department ? `, ${user.department.code}` : ''}
            </p>
          </div>
          <div className="pt-2">
            {isReporter(user) && user.accountStatus === 'active' ? (
              <Link to="/profile" onClick={close} className={ITEM}>
                <UserRound size={20} aria-hidden="true" />
                Your profile
              </Link>
            ) : null}
            <Link to="/guide" onClick={close} className={ITEM}>
              <BookOpen size={20} aria-hidden="true" />
              User guide
            </Link>
            <button type="button" onClick={toggle} className={ITEM}>
              <ThemeIcon size={20} aria-hidden="true" />
              {theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
            </button>
            <Link to="/change-password" onClick={close} className={ITEM}>
              <KeyRound size={20} aria-hidden="true" />
              Change password
            </Link>
            <button
              type="button"
              className={ITEM}
              onClick={async () => {
                close()
                await logout()
                navigate('/')
              }}
            >
              <LogOut size={20} aria-hidden="true" />
              Log out
            </button>
          </div>
        </>
      )}
    </Popover>
  )
}
