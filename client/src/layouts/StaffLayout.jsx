import {
  BookOpen,
  Building2,
  ChartColumn,
  Download,
  Lightbulb,
  ListChecks,
  Mail,
  MapPin,
  Menu,
  QrCode,
  ScrollText,
  Sparkles,
  UserCheck,
  Wrench,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { AccountMenu } from '../components/AccountMenu.jsx'
import { Logo } from '../components/Logo.jsx'
import { BellWithCount, useNotifications } from '../components/NotificationBell.jsx'
import { IconButton } from '../components/ui/index.js'
import { homeFor, useAuth } from '../lib/auth.jsx'
import { PageArea, SkipLink } from './shared.jsx'

const WORK = [
  { to: '/manage/queue', label: 'Queue', icon: ListChecks },
  { to: '/manage/dashboard', label: 'Dashboard', icon: ChartColumn },
  { to: '/manage/insights', label: 'Insights', icon: Sparkles },
  { to: '/manage/approvals', label: 'Approvals', icon: UserCheck, counted: true },
  { to: '/tips', label: 'Tips', icon: Lightbulb },
  { to: '/guide', label: 'User guide', icon: BookOpen },
]
const SETUP = [
  { to: '/manage/departments', label: 'Departments', icon: Building2 },
  { to: '/manage/places', label: 'Places', icon: MapPin },
  { to: '/manage/users', label: 'People', icon: Users },
  { to: '/manage/workers', label: 'Workers', icon: Wrench },
  { to: '/manage/qr', label: 'QR sheets', icon: QrCode },
  { to: '/manage/outbox', label: 'Email outbox', icon: Mail },
  { to: '/manage/audit', label: 'Audit log', icon: ScrollText },
]
const ITEM = 'flex min-h-11 items-center gap-3 rounded-lg px-3 font-semibold'

function Navigation({ onNavigate }) {
  const { user } = useAuth()
  const { data } = useNotifications()
  const waiting = data?.pendingApprovals ?? 0

  const renderItem = ({ to, label, icon: Icon, counted }) => (
    <li key={to}>
      <NavLink
        to={to}
        onClick={onNavigate}
        className={({ isActive }) =>
          `${ITEM} ${isActive ? 'bg-canopy-raised text-on-canopy' : 'text-on-canopy-muted hover:bg-canopy-raised hover:text-on-canopy'}`
        }
      >
        <Icon size={20} aria-hidden="true" />
        <span className="flex-1">{label}</span>
        {counted && waiting ? (
          <span className="tabular rounded-md bg-on-canopy px-2 text-sm font-bold text-canopy">
            {waiting}
            <span className="sr-only"> waiting</span>
          </span>
        ) : null}
      </NavLink>
    </li>
  )

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      <ul className="flex flex-col gap-1">{WORK.map(renderItem)}</ul>
      {user?.role === 'campus_admin' ? (
        <div>
          <p className="mb-1 px-3 text-sm text-on-canopy-muted">Campus setup</p>
          <ul className="flex flex-col gap-1">{SETUP.map(renderItem)}</ul>
        </div>
      ) : null}
      <a
        href="/api/issues/export.csv"
        download
        onClick={onNavigate}
        className={`${ITEM} mt-auto text-on-canopy-muted hover:bg-canopy-raised hover:text-on-canopy`}
      >
        <Download size={20} aria-hidden="true" />
        Export all as CSV
      </a>
    </nav>
  )
}

export default function StaffLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const drawer = useRef(null)
  const { pathname } = useLocation()

  useEffect(() => {
    if (open && !drawer.current.open) drawer.current.showModal()
    if (!open && drawer.current.open) drawer.current.close()
  }, [open])
  useEffect(() => setOpen(false), [pathname])

  const place = user?.role === 'campus_admin' ? 'All departments' : user?.department?.name

  return (
    <div className="min-h-dvh lg:pl-60 print:pl-0">
      <SkipLink />
      <aside className="on-canopy no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-canopy text-on-canopy lg:flex">
        <Link to={homeFor(user)} className="mx-3 mt-3 inline-flex min-h-11 items-center rounded-lg px-3" aria-label="GreenCampus home">
          <Logo />
        </Link>
        <p className="px-6 text-sm text-on-canopy-muted">{place}</p>
        <Navigation />
      </aside>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onCancel={(event) => {
          event.preventDefault()
          setOpen(false)
        }}
        onClick={(event) => event.target === drawer.current && setOpen(false)}
        className="on-canopy m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-canopy p-0 text-on-canopy lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-3 pt-3">
            <span className="px-3">
              <Logo />
            </span>
            <IconButton icon={X} label="Close menu" onClick={() => setOpen(false)} className="hover:bg-canopy-raised" />
          </div>
          <p className="px-6 text-sm text-on-canopy-muted">{place}</p>
          <Navigation onNavigate={() => setOpen(false)} />
        </div>
      </dialog>

      <header className="on-canopy no-print sticky top-0 z-20 flex items-center gap-2 bg-canopy px-2 py-2 text-on-canopy lg:justify-end lg:border-b lg:border-line lg:bg-surface lg:px-8 lg:text-ink lg:[&_button:hover]:bg-sunken">
        <IconButton icon={Menu} label="Open menu" onClick={() => setOpen(true)} className="hover:bg-canopy-raised lg:hidden" />
        <Link to={homeFor(user)} className="mr-auto inline-flex min-h-11 items-center rounded-lg lg:hidden" aria-label="GreenCampus home">
          <Logo />
        </Link>
        <BellWithCount />
        <AccountMenu />
      </header>

      <PageArea className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8 print:p-0" />
    </div>
  )
}
