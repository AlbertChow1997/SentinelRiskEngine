import { useQuery } from '@tanstack/react-query'
import { checkHealth } from '@/api/health'

export type BackendStatus = 'checking' | 'up' | 'sleeping'

// While the backend sleeps, look again every minute so the banner goes away soon after the
// scheduled start; while it is up, every five minutes is enough.
const RECHECK_SLEEPING_MS = 60_000
const RECHECK_UP_MS = 5 * 60_000

/** Whether the backend answers. One shared query, so every caller costs one probe. */
export function useBackendStatus(): BackendStatus {
  const health = useQuery({
    queryKey: ['health'],
    // checkHealth never throws, so there is nothing to retry: a failed probe is simply false.
    queryFn: () => checkHealth(),
    refetchInterval: (query) => (query.state.data === true ? RECHECK_UP_MS : RECHECK_SLEEPING_MS),
    refetchOnWindowFocus: true,
  })
  if (health.isPending) return 'checking'
  return health.data === true ? 'up' : 'sleeping'
}
