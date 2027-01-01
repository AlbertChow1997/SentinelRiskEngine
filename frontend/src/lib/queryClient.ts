import { QueryCache, QueryClient } from '@tanstack/react-query'
import { UNAUTHORIZED_EVENT } from '@/api/auth'
import { ApiError } from '@/api/errors'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    // A 401 means the session ended (token expired or revoked): tell the session provider,
    // which signs the user out so the route guard sends them to log in again.
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ApiError && error.status === 401) {
          window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Never retry an authentication or permission failure.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && (error.status === 401 || error.status === 403)) &&
          failureCount < 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}
