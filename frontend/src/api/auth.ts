import type { Middleware } from 'openapi-fetch'

// The session provider registers how to read the current access token; the API clients ask
// for it on every request. The token itself lives only in the OIDC library's in-memory store.

type TokenGetter = () => string | undefined

let getAccessToken: TokenGetter = () => undefined

export function setAccessTokenGetter(getter: TokenGetter): void {
  getAccessToken = getter
}

/** Adds `Authorization: Bearer <access token>` when the user is signed in. */
export const bearerTokenMiddleware: Middleware = {
  onRequest({ request }) {
    const token = getAccessToken()
    if (token && !request.headers.has('Authorization')) {
      request.headers.set('Authorization', `Bearer ${token}`)
    }
    return request
  },
}

/** Fired when an API call answers 401, so the session can send the user back to sign-in. */
export const UNAUTHORIZED_EVENT = 'sentinel:unauthorized'
