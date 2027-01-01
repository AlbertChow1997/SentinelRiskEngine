import { InMemoryWebStorage, WebStorageStateStore, type User } from 'oidc-client-ts'
import { useEffect, useMemo, type ReactNode } from 'react'
import { AuthProvider, useAuth } from 'react-oidc-context'
import { setAccessTokenGetter, UNAUTHORIZED_EVENT } from '@/api/auth'
import { CALLBACK_PATH, type OidcConfig } from './config'
import { rolesFromClaims } from './roles'
import { SessionContext, safeReturnTo, type Session, type SessionApi } from './session'

// Cognito sign-in with OIDC Authorization Code + PKCE (root CLAUDE.md §6). Tokens stay in
// memory (InMemoryWebStorage), never in localStorage or sessionStorage, so a reload asks the
// user to sign in again; Cognito's own session usually makes that a single click.

interface ReturnState {
  returnTo: string
}

function isReturnState(value: unknown): value is ReturnState {
  return typeof value === 'object' && value !== null && 'returnTo' in value
}

export function OidcSessionProvider({
  config,
  children,
}: {
  config: OidcConfig
  children: ReactNode
}) {
  const origin = globalThis.location.origin
  return (
    <AuthProvider
      authority={config.authority}
      client_id={config.clientId}
      redirect_uri={`${origin}${CALLBACK_PATH}`}
      post_logout_redirect_uri={origin}
      scope="openid profile"
      userStore={new WebStorageStateStore({ store: new InMemoryWebStorage() })}
      // Drop ?code=&state= from the address bar once the tokens are exchanged.
      onSigninCallback={(user: User | undefined) => {
        const returnTo = safeReturnTo(isReturnState(user?.state) ? user.state.returnTo : null)
        globalThis.history.replaceState(
          {},
          document.title,
          `${CALLBACK_PATH}?returnTo=${encodeURIComponent(returnTo)}`,
        )
      }}
    >
      <OidcSessionBridge config={config}>{children}</OidcSessionBridge>
    </AuthProvider>
  )
}

function OidcSessionBridge({ config, children }: { config: OidcConfig; children: ReactNode }) {
  const auth = useAuth()
  const user = auth.user

  useEffect(() => {
    // The access token (not the ID token) is the API credential.
    setAccessTokenGetter(() => (user && !user.expired ? user.access_token : undefined))
  }, [user])

  useEffect(() => {
    const onUnauthorized = () => void auth.removeUser()
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [auth])

  const api = useMemo<SessionApi>(() => {
    let session: Session
    if (auth.isLoading) session = { status: 'loading', user: null }
    else if (auth.isAuthenticated && user) {
      const claims = user.profile as Record<string, unknown>
      const username =
        typeof claims['cognito:username'] === 'string'
          ? claims['cognito:username']
          : user.profile.sub
      session = {
        status: 'authenticated',
        user: { sub: user.profile.sub, username, roles: rolesFromClaims(claims) },
      }
    } else session = { status: 'anonymous', user: null }

    return {
      session,
      mode: 'oidc',
      signIn: ({ returnTo }) =>
        auth.signinRedirect({ state: { returnTo: safeReturnTo(returnTo) } }),
      signOut: async () => {
        await auth.removeUser()
        // Cognito's logout endpoint also ends its own session, so the next sign-in asks again.
        const url = new URL(`${config.domain}/logout`)
        url.searchParams.set('client_id', config.clientId)
        url.searchParams.set('logout_uri', globalThis.location.origin)
        globalThis.location.assign(url.toString())
      },
    }
  }, [auth, user, config])

  return <SessionContext value={api}>{children}</SessionContext>
}
