import { createContext, useContext } from 'react'
import { primaryRole, type Role } from './roles'

export interface SessionUser {
  /** The Cognito `sub`, or a fixed ID in demo mode. Pseudonymous: never an email. */
  sub: string
  /** What the app shows and records as the reviewer: the Cognito username, never an email. */
  username: string
  roles: Role[]
}

export type Session =
  | { status: 'loading'; user: null }
  | { status: 'anonymous'; user: null }
  | { status: 'authenticated'; user: SessionUser }

export interface SessionApi {
  session: Session
  /** 'oidc' signs in through Cognito; 'demo' picks a role locally when Cognito is not set up. */
  mode: 'oidc' | 'demo'
  /** Starts sign-in and comes back to `returnTo` afterwards. Demo mode takes the chosen roles. */
  signIn: (options: { returnTo: string; roles?: Role[] }) => Promise<void>
  signOut: () => Promise<void>
}

export const SessionContext = createContext<SessionApi | null>(null)

export function useSession(): SessionApi {
  const api = useContext(SessionContext)
  if (!api) throw new Error('useSession must be used inside a SessionProvider')
  return api
}

/** Only same-site paths, so a crafted ?returnTo= link cannot send users to another site. */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/product'
  }
  return value
}

/** The identity demo sign-in uses for a set of roles, e.g. demo-analyst. */
export function demoUser(roles: readonly Role[]): SessionUser {
  const role = primaryRole(roles)
  return { sub: `demo-${role}-sub`, username: `demo-${role}`, roles: [...roles] }
}
