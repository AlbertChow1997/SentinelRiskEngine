import { LogIn } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { ROLES, roleLabel, type Role } from '@/auth/roles'
import { safeReturnTo, useSession } from '@/auth/session'
import { Button } from '@/components/ui/button'

const roleHint: Record<Role, string> = {
  merchant: 'Create payments, manage API keys, see your own dashboard.',
  analyst: 'Work the review queue and the risk analytics.',
  admin: 'Everything, including the LLM Console.',
  developer: 'The LLM Console for every model call.',
}

/**
 * /login and /signup (RISK-124). With Cognito configured, it hands over to the Hosted UI
 * (Authorization Code + PKCE); otherwise it offers demo sign-in with a role of your choice.
 */
export function LoginPage({ intent = 'login' }: { intent?: 'login' | 'signup' }) {
  const { session, mode, signIn } = useSession()
  const [searchParams] = useSearchParams()
  const returnTo = safeReturnTo(searchParams.get('returnTo'))
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const title = intent === 'signup' ? 'Create your account' : 'Log in to Sentinel Pay'

  if (session.status === 'authenticated') return <Navigate replace to={returnTo} />

  const start = (roles?: Role[]) => {
    setPending(true)
    setError(null)
    signIn({ returnTo, roles }).catch((reason: unknown) => {
      setPending(false)
      setError(reason instanceof Error ? reason.message : 'Sign-in could not start.')
    })
  }

  return (
    <section className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {mode === 'oidc' ? (
        <>
          <p className="mt-2 text-muted-foreground">
            {intent === 'signup'
              ? 'You will create your account on our secure sign-in page. New accounts start as merchants.'
              : 'You will continue on our secure sign-in page and come straight back here.'}
          </p>
          <Button className="mt-8 w-full" size="lg" disabled={pending} onClick={() => start()}>
            <LogIn aria-hidden="true" className="size-4" />
            {pending ? 'Redirecting…' : 'Continue to secure sign-in'}
          </Button>
        </>
      ) : (
        <DemoSignIn intent={intent} pending={pending} onSubmit={start} />
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}

function DemoSignIn({
  intent,
  pending,
  onSubmit,
}: {
  intent: 'login' | 'signup'
  pending: boolean
  onSubmit: (roles: Role[]) => void
}) {
  const [role, setRole] = useState<Role>(intent === 'signup' ? 'merchant' : 'analyst')
  const hintId = useId()

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit([role])
  }

  return (
    <form onSubmit={submit} className="mt-6 grid gap-6">
      <p id={hintId} className="rounded-xl border bg-accent/50 p-4 text-sm">
        <strong>Demo sign-in.</strong> No identity provider is configured for this build, so pick
        the role you want to try. Nothing is sent anywhere.
      </p>
      <fieldset className="grid gap-3" aria-describedby={hintId}>
        <legend className="mb-1 text-sm font-medium">Sign in as</legend>
        {(intent === 'signup' ? (['merchant'] as const) : ROLES).map((option) => (
          <label
            key={option}
            className="flex cursor-pointer gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-accent/40 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40"
          >
            <input
              type="radio"
              name="role"
              value={option}
              checked={role === option}
              onChange={() => setRole(option)}
              className="mt-0.5 size-4 accent-current"
            />
            <span>
              <span className="font-medium">{roleLabel[option]}</span>
              <span className="block text-muted-foreground">{roleHint[option]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="lg" disabled={pending}>
        {intent === 'signup' ? 'Create demo account' : 'Log in'}
      </Button>
    </form>
  )
}
