// The dashboard's time range. It lives in the URL (?range=7d) so a view can be shared, and the
// window is computed when the data is fetched, so every refetch covers the latest period.

export const STATS_RANGES = ['24h', '7d'] as const
export type StatsRange = (typeof STATS_RANGES)[number]

export const DEFAULT_RANGE: StatsRange = '24h'

const HOUR_MS = 3_600_000
const RANGE_MS: Record<StatsRange, number> = { '24h': 24 * HOUR_MS, '7d': 7 * 24 * HOUR_MS }

export const rangeLabel: Record<StatsRange, string> = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
}

export interface StatsWindow {
  /** Inclusive, ISO 8601. */
  from: string
  /** Exclusive, ISO 8601. */
  to: string
}

export function parseRange(value: string | null): StatsRange {
  return STATS_RANGES.find((range) => range === value) ?? DEFAULT_RANGE
}

/** The window that ends now (or at `now`) and spans the range. */
export function rangeWindow(range: StatsRange, now: number = Date.now()): StatsWindow {
  return {
    from: new Date(now - RANGE_MS[range]).toISOString(),
    to: new Date(now).toISOString(),
  }
}
