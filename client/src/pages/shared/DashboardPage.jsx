import { Download } from 'lucide-react'
import { DashboardView } from '../../components/dashboard/DashboardView.jsx'
import { ButtonLink, PageHeader } from '../../components/ui/index.js'
import { useAuth } from '../../lib/auth.jsx'
import { isStaff } from '../../lib/constants.js'

export default function DashboardPage() {
  const { user } = useAuth()
  const staff = isStaff(user)
  const title = user.role === 'hod' ? `${user.department.name} dashboard` : 'Campus dashboard'
  return (
    <>
      <PageHeader
        title={title}
        actions={
          staff ? (
            <ButtonLink variant="secondary" icon={Download} to="/api/issues/export.csv" reloadDocument download>
              Export CSV
            </ButtonLink>
          ) : null
        }
      >
        Select any number, bar or block to see the issues behind it.
      </PageHeader>
      <DashboardView listPath={staff ? '/manage/queue' : '/issues'} />
    </>
  )
}
