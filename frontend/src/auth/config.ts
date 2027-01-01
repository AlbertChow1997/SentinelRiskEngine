// Cognito settings for the OIDC Authorization Code + PKCE flow. They are public identifiers
// (no secret: the app client has none), set per environment in VITE_ variables. When they are
// missing (local development, tests, the mock mode), the app uses demo sign-in instead.

export interface OidcConfig {
  /** The user pool issuer, e.g. https://cognito-idp.<region>.amazonaws.com/<pool id>. */
  authority: string
  clientId: string
  /** The Hosted UI / managed login domain, used for logout (Cognito has no end_session_endpoint). */
  domain: string
}

export function readOidcConfig(
  env: Partial<Record<string, string>> = import.meta.env,
): OidcConfig | null {
  const authority = env.VITE_COGNITO_AUTHORITY?.trim()
  const clientId = env.VITE_COGNITO_CLIENT_ID?.trim()
  const domain = env.VITE_COGNITO_DOMAIN?.trim()
  if (!authority || !clientId || !domain) return null
  return { authority, clientId, domain: domain.replace(/\/$/, '') }
}

export const CALLBACK_PATH = '/auth/callback'
