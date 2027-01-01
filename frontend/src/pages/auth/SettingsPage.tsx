import { roleLabel } from '@/auth/roles'
import { useSession } from '@/auth/session'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

/** /settings: who you are signed in as. Roles change only through an admin (Cognito groups). */
export function SettingsPage() {
  const { session, mode, signOut } = useSession()
  const user = session.user
  if (!user) return null

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-8 gap-y-4 rounded-2xl border p-6 text-sm">
        <dt className="text-muted-foreground">Username</dt>
        <dd>{user.username}</dd>
        <dt className="text-muted-foreground">Roles</dt>
        <dd className="flex flex-wrap gap-1">
          {user.roles.map((role) => (
            <Badge key={role} variant="brand">
              {roleLabel[role]}
            </Badge>
          ))}
        </dd>
        <dt className="text-muted-foreground">Reviews recorded as</dt>
        <dd>{user.username}</dd>
        <dt className="text-muted-foreground">Sign-in</dt>
        <dd>{mode === 'oidc' ? 'Amazon Cognito' : 'Demo sign-in (no identity provider)'}</dd>
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">Only an admin can give you another role.</p>
      <Button className="mt-6" variant="outline" onClick={() => void signOut()}>
        Log out
      </Button>
    </section>
  )
}
