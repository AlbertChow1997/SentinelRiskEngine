/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `true` serves /api from the MSW mocks in src/mocks (development only). */
  readonly VITE_USE_MOCKS?: string
  /** Cognito user pool issuer URL; empty means demo sign-in. */
  readonly VITE_COGNITO_AUTHORITY?: string
  /** Cognito app client ID (public, no secret). */
  readonly VITE_COGNITO_CLIENT_ID?: string
  /** Cognito Hosted UI / managed login domain, for logout. */
  readonly VITE_COGNITO_DOMAIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
