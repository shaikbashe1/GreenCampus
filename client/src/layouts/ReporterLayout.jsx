import { ChartColumn, ClipboardList, House, Lightbulb, ListChecks, Plus, Trophy } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { AccountMenu } from '../components/AccountMenu.jsx'
import { Logo } from '../components/Logo.jsx'
import { BellWithCount } from '../components/NotificationBell.jsx'
import { PageArea, SkipLink } from './shared.jsx'

const DESKTOP = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/my-reports', label: 'My reports', icon: ClipboardList },
  { to: '/issues', label: 'All issues', icon: ListChecks },
  { to: '/dashboard', label: 'Dashboard', icon: ChartColumn },
  { to: '/rankings', label: 'Rankings', icon: Trophy },
  { to: '/tips', label: 'Tips', icon: Lightbulb },
]
const PHONE_LEFT = [DESKTOP[0], DESKTOP[1]]
const PHONE_RIGHT = [DESKTOP[4], DESKTOP[5]]

const PhoneTab = ({ to, label, icon: Icon }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-sm whitespace-nowrap ${isActive ? 'font-bold text-brand' : 'text-muted'}`
    }
  >
    {({ isActive }) => (
      <>
        <Icon size={22} strokeWidth={isActive ? 2.5 : 2} aria-hidden="true" />
        {label}
      </>
    )}
  </NavLink>
)

export default function ReporterLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="print:hidden sticky top-0 z-30 border-b border-line bg-surface text-brand">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2">
          <Link to="/home" className="inline-flex min-h-11 items-center rounded-lg" aria-label="GreenCampus home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
            {DESKTOP.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex min-h-14 items-center gap-1.5 border-b-3 px-2.5 font-semibold ${isActive ? 'border-leaf text-brand' : 'border-transparent text-muted hover:text-brand'}`
                }
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link
              to="/report"
              className="hidden"
            >
              <Plus size={20} aria-hidden="true" />
              Report a problem
            </Link>
            <BellWithCount />
            <AccountMenu />
          </div>
        </div>
      </header>

      <PageArea className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 lg:pb-12" />

      <nav aria-label="Main" className="print:hidden pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-[1fr_1fr_5rem_1fr_1fr] items-end px-1 py-1">
          {PHONE_LEFT.map((item) => (
            <PhoneTab key={item.to} {...item} />
          ))}
          <Link to="/report" className="-mt-6 flex flex-col items-center gap-0.5 rounded-lg pb-1 text-sm font-bold text-brand">
            <span className="inline-flex size-15 items-center justify-center rounded-full border-4 border-surface bg-leaf text-on-leaf">
              <Plus size={30} strokeWidth={2.5} aria-hidden="true" />
            </span>
            Report
          </Link>
          {PHONE_RIGHT.map((item) => (
            <PhoneTab key={item.to} {...item} />
          ))}
        </div>
      </nav>
    </div>
  )
}
