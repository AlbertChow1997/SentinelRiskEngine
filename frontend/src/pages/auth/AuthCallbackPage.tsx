import { Navigate, useSearchParams } from 'react-router'
import { safeReturnTo, useSession } from '@/auth/session'

/**
 * Cognito redirects here with ?code=&state=. The OIDC provider exchanges the code (PKCE) on
 * load and rewrites the URL to ?returnTo=; this page then sends the user on.
 */
export function AuthCallbackPage() {
  const { session } = useSession()
  const [searchParams] = useSearchParams()

  if (session.status === 'authenticated') {
    return <Navigate replace to={safeReturnTo(searchParams.get('returnTo'))} />
  }
  if (session.status === 'anonymous' && !searchParams.has('code')) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight">Sign-in did not complete</h1>
        <p className="mt-2 text-muted-foreground">
          The sign-in page sent no answer we could use. Please try again.
        </p>
        <a
          href="/login"
          className="mt-4 inline-block text-brand underline-offset-4 hover:underline"
        >
          Back to log in
        </a>
      </section>
    )
  }
  return (
    <p role="status" className="mx-auto max-w-md px-4 py-16 text-muted-foreground sm:px-6">
      Signing you in…
    </p>
  )
}
