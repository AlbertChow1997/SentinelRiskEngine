import { Link } from 'react-router'
import { ANALYST_ROLES, hasAnyRole, MERCHANT_ROLES } from '@/auth/roles'
import { useSession } from '@/auth/session'
import { DashboardPage } from './DashboardPage'
import { MerchantDashboardPage } from './MerchantDashboardPage'

/**
 * /dashboard is role-based (root CLAUDE.md §5.2): analysts and admins get the risk analytics,
 * merchants their own payments. A developer-only account is pointed to the LLM Console.
 */
export function DashboardRoute() {
  const roles = useSession().session.user?.roles ?? []
  if (hasAnyRole(roles, ANALYST_ROLES)) return <DashboardPage />
  if (hasAnyRole(roles, MERCHANT_ROLES)) return <MerchantDashboardPage />
  return (
    <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">
        Dashboards are for merchants and analysts. Your developer tools are in the{' '}
        <Link to="/internal/llm" className="text-brand underline-offset-4 hover:underline">
          LLM Console
        </Link>
        .
      </p>
    </section>
  )
}
