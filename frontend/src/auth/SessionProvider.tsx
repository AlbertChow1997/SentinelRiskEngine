import type { ReactNode } from 'react'
import { readOidcConfig } from './config'
import { DemoSessionProvider } from './DemoSessionProvider'
import { OidcSessionProvider } from './OidcSessionProvider'

const oidcConfig = readOidcConfig()

/** Cognito when it is configured for this build, demo sign-in otherwise. */
export function SessionProvider({ children }: { children: ReactNode }) {
  return oidcConfig ? (
    <OidcSessionProvider config={oidcConfig}>{children}</OidcSessionProvider>
  ) : (
    <DemoSessionProvider>{children}</DemoSessionProvider>
  )
}
