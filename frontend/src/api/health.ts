// The backend health probe behind the "Demo environment is sleeping" banner (DESIGN.md §8.8.3).
// Staging runs only part of the day (CLAUDE.md §7.2); when the hosts are stopped, CloudFront can
// take tens of seconds to give up on the origin, so the browser stops waiting after a few seconds.

export const HEALTH_TIMEOUT_MS = 3_000

/**
 * True only when `/api/health` answers in time with Spring Boot's `{"status":"UP"}`. A timeout,
 * a network error, an error status or any other body (such as an HTML error page) is false.
 * Never throws.
 */
export async function checkHealth(timeoutMs: number = HEALTH_TIMEOUT_MS): Promise<boolean> {
  try {
    const response = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return false
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null && 'status' in body && body.status === 'UP'
  } catch {
    return false
  }
}
