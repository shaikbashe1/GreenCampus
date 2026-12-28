import { Component, lazy } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router'
import { Assistant } from './components/assistant/Assistant.jsx'
import { Logo } from './components/Logo.jsx'
import { ErrorState, SkeletonList } from './components/ui/index.js'
import PublicLayout from './layouts/PublicLayout.jsx'
import ReporterLayout from './layouts/ReporterLayout.jsx'
import StaffLayout from './layouts/StaffLayout.jsx'
import { homeFor, safeNext, useAuth } from './lib/auth.jsx'
import { isReporter, isStaff } from './lib/constants.js'
import { useRealtime } from './lib/realtime.js'

const Landing = lazy(() => import('./pages/public/Landing.jsx'))
const Login = lazy(() => import('./pages/public/Login.jsx'))
const SignUp = lazy(() => import('./pages/public/SignUp.jsx'))
const ForgotPassword = lazy(() => import('./pages/public/ForgotPassword.jsx'))
const SetPassword = lazy(() => import('./pages/public/SetPassword.jsx'))
const ChangePassword = lazy(() => import('./pages/public/ChangePassword.jsx'))
const Waiting = lazy(() => import('./pages/public/Waiting.jsx'))
const NotFound = lazy(() => import('./pages/public/NotFound.jsx'))

const Home = lazy(() => import('./pages/reporter/Home.jsx'))
const Report = lazy(() => import('./pages/reporter/Report.jsx'))
const MyReports = lazy(() => import('./pages/reporter/MyReports.jsx'))
const Browse = lazy(() => import('./pages/reporter/Browse.jsx'))
const IssuePage = lazy(() => import('./pages/reporter/IssuePage.jsx'))
const Rankings = lazy(() => import('./pages/reporter/Rankings.jsx'))
const Profile = lazy(() => import('./pages/reporter/Profile.jsx'))

const Guide = lazy(() => import('./pages/shared/Guide.jsx'))
const Tips = lazy(() => import('./pages/shared/Tips.jsx'))
const DashboardPage = lazy(() => import('./pages/shared/DashboardPage.jsx'))

const Queue = lazy(() => import('./pages/staff/Queue.jsx'))
const Insights = lazy(() => import('./pages/staff/Insights.jsx'))
const Approvals = lazy(() => import('./pages/staff/Approvals.jsx'))
const Departments = lazy(() => import('./pages/staff/Departments.jsx'))
const Places = lazy(() => import('./pages/staff/Places.jsx'))
const People = lazy(() => import('./pages/staff/People.jsx'))
const Audit = lazy(() => import('./pages/staff/Audit.jsx'))
const Outbox = lazy(() => import('./pages/staff/Outbox.jsx'))
const QrSheets = lazy(() => import('./pages/staff/QrSheets.jsx'))
const Workers = lazy(() => import('./pages/staff/Workers.jsx'))
const WorkerTaskPage = lazy(() => import('./pages/public/WorkerTaskPage.jsx'))

class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto max-w-2xl p-6">
        <ErrorState title="This page stopped working" error={{ message: 'Reload the page to continue.' }} onRetry={() => window.location.reload()} />
      </div>
    )
  }
}

const Splash = () => (
  <div className="mx-auto flex max-w-xl flex-col gap-6 p-6">
    <Logo className="text-brand" />
    <SkeletonList rows={3} />
  </div>
)

// Signed-in, approved people with the right role. Everyone else goes where they belong.
function Guard({ allow }) {
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />
  if (user.accountStatus !== 'active' || user.mustChangePassword) return <Navigate to={homeFor(user)} replace />
  if (allow && !allow(user)) return <Navigate to={homeFor(user)} replace />
  return <Outlet />
}

// Login and sign-up pages. A signed-in person continues to where they were heading.
function VisitorsOnly() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  if (!user) return <Outlet />
  const home = homeFor(user)
  const ready = user.accountStatus === 'active' && !user.mustChangePassword
  return <Navigate to={(ready && safeNext(params.get('next'))) || home} replace />
}

function LayoutForRole() {
  const { user } = useAuth()
  if (!user || user.accountStatus !== 'active' || user.mustChangePassword) return <PublicLayout />
  return isStaff(user) ? <StaffLayout /> : <ReporterLayout />
}

// Emails, notifications and QR codes use one address for everyone. Staff continue to the queue.
function StaffRedirect({ to, children }) {
  const { user } = useAuth()
  const params = useParams()
  const [search] = useSearchParams()
  return isStaff(user) ? <Navigate to={to(params, search)} replace /> : children
}

export default function App() {
  const { user, loading, error, refetch } = useAuth()
  const { pathname } = useLocation()
  useRealtime()

  if (loading) return <Splash />
  if (error) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <ErrorState title="GreenCampus did not load" error={error} onRetry={refetch} />
      </div>
    )
  }

  return (
    <ErrorBoundary resetKey={pathname}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route element={<VisitorsOnly />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/signup/:role" element={<SignUp />} />
          </Route>
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/set-password" element={<SetPassword />} />
          <Route path="/task/:token" element={<WorkerTaskPage />} />
          <Route path="/waiting" element={user ? <Waiting /> : <Navigate to="/login" replace />} />
          <Route path="/change-password" element={user ? <ChangePassword /> : <Navigate to="/login" replace />} />
        </Route>

        <Route element={<LayoutForRole />}>
          <Route path="/tips" element={<Tips />} />
          <Route path="/guide" element={<Guide />} />
          <Route element={<Guard />}>
            <Route path="/rankings" element={<Rankings />} />
            <Route
              path="/issues/:id"
              element={
                <StaffRedirect to={({ id }) => `/manage/queue?issue=${id}`}>
                  <IssuePage />
                </StaffRedirect>
              }
            />
            <Route
              path="/report"
              element={
                <StaffRedirect to={(_, search) => `/manage/queue${search.get('loc') ? `?location=${encodeURIComponent(search.get('loc'))}` : ''}`}>
                  <Report />
                </StaffRedirect>
              }
            />
          </Route>
          <Route element={<Guard allow={isReporter} />}>
            <Route path="/home" element={<Home />} />
            <Route path="/my-reports" element={<MyReports />} />
            <Route path="/issues" element={<Browse />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
          <Route element={<Guard allow={isStaff} />}>
            <Route path="/manage" element={<Navigate to={homeFor(user)} replace />} />
            <Route path="/manage/queue" element={<Queue />} />
            <Route path="/manage/dashboard" element={<DashboardPage />} />
            <Route path="/manage/insights" element={<Insights />} />
            <Route path="/manage/approvals" element={<Approvals />} />
          </Route>
          <Route element={<Guard allow={(person) => person.role === 'campus_admin'} />}>
            <Route path="/manage/departments" element={<Departments />} />
            <Route path="/manage/places" element={<Places />} />
            <Route path="/manage/users" element={<People />} />
            <Route path="/manage/audit" element={<Audit />} />
            <Route path="/manage/outbox" element={<Outbox />} />
            <Route path="/manage/qr" element={<QrSheets />} />
            <Route path="/manage/workers" element={<Workers />} />
          </Route>
        </Route>

        <Route element={<PublicLayout />}>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <Assistant />
    </ErrorBoundary>
  )
}
