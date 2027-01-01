import { ShieldX } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { hasAnyRole, roleLabel, type Role } from './roles'
import { useSession } from './session'

/**
 * Route guard. Signed-out users go to /login?returnTo=<this page>; signed-in users without one
 * of `roles` see a 403 page. It only decides what to render: the APIs enforce access.
 */
export function RequireAuth({ roles }: { roles?: readonly Role[] }) {
  const { session } = useSession()
  const location = useLocation()

  if (session.status === 'loading') {
    return (
      <p role="status" className="mx-auto max-w-6xl px-4 py-12 text-muted-foreground sm:px-6">
        Checking your sign-in…
      </p>
    )
  }
  if (session.status === 'anonymous') {
    const returnTo = `${location.pathname}${location.search}`
    return <Navigate replace to={`/login?returnTo=${encodeURIComponent(returnTo)}`} />
  }
  if (roles && !hasAnyRole(session.user.roles, roles)) {
    return <Forbidden roles={roles} />
  }
  return <Outlet />
}

function Forbidden({ roles }: { roles: readonly Role[] }) {
  return (
    <section className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
      <ShieldX aria-hidden="true" className="mx-auto size-10 text-muted-foreground" />
      <h1 className="mt-4 text-3xl font-bold tracking-tight">You don't have access to this page</h1>
      <p className="mt-2 text-muted-foreground">
        It is for {roles.map((role) => roleLabel[role].toLowerCase()).join(' or ')} accounts. An
        admin can change your role.
      </p>
      <Button asChild className="mt-6">
        <Link to="/product">Go to the product</Link>
      </Button>
    </section>
  )
}
