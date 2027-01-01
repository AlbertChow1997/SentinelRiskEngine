import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setAccessTokenGetter, UNAUTHORIZED_EVENT } from '@/api/auth'
import { ROLES, type Role } from './roles'
import { demoUser, SessionContext, type Session, type SessionApi } from './session'

// Demo sign-in for local development, tests and mock mode, when no Cognito pool is configured.
// It holds no token and sends none: the chosen roles only decide what the UI shows. The choice
// is kept in sessionStorage so a reload keeps you signed in; it is not a credential.

const STORAGE_KEY = 'sentinel-demo-roles'

function readStoredRoles(): Role[] | null {
  try {
    const parsed: unknown = JSON.parse(globalThis.sessionStorage?.getItem(STORAGE_KEY) ?? 'null')
    if (!Array.isArray(parsed)) return null
    const roles = ROLES.filter((role) => parsed.includes(role))
    return roles.length > 0 ? roles : null
  } catch {
    return null
  }
}

interface DemoSessionProviderProps {
  children: ReactNode
  /** Start signed in with these roles (tests and stories); otherwise read the stored choice. */
  initialRoles?: Role[] | null
}

export function DemoSessionProvider({ children, initialRoles }: DemoSessionProviderProps) {
  const [roles, setRoles] = useState<Role[] | null>(() =>
    initialRoles === undefined ? readStoredRoles() : initialRoles,
  )

  useEffect(() => {
    setAccessTokenGetter(() => undefined)
  }, [])

  const store = useCallback((next: Role[] | null) => {
    if (next) globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(next))
    else globalThis.sessionStorage?.removeItem(STORAGE_KEY)
    setRoles(next)
  }, [])

  useEffect(() => {
    const onUnauthorized = () => store(null)
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [store])

  const api = useMemo<SessionApi>(() => {
    const session: Session = roles
      ? { status: 'authenticated', user: demoUser(roles) }
      : { status: 'anonymous', user: null }
    return {
      session,
      mode: 'demo',
      // The login page navigates to returnTo itself once the session is authenticated.
      signIn: ({ roles: chosen }) => {
        store(chosen && chosen.length > 0 ? chosen : ['merchant'])
        return Promise.resolve()
      },
      signOut: () => {
        store(null)
        return Promise.resolve()
      },
    }
  }, [roles, store])

  return <SessionContext value={api}>{children}</SessionContext>
}
