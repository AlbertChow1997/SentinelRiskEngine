import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import { rangeWindow, type StatsRange, type StatsWindow } from '@/pages/dashboard/statsRange'

export const HIGH_RISK_SCORE = 70 // DESIGN.md §8.3: 70–100 is the High band.
const HIGH_RISK_LIMIT = 5

/**
 * The KPI summary for a time range. The window is computed at fetch time, so a refetch covers
 * the latest period. The key shares the `risk-assessments` prefix, so a review refreshes it.
 */
export function useStatsSummary(range: StatsRange) {
  return useQuery({
    queryKey: ['risk-assessments', 'stats', range],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/stats/summary', {
          signal,
          params: { query: rangeWindow(range) },
        }),
      ),
  })
}

/**
 * The most recent high-risk assessments in exactly the window the summary used (its echoed
 * `from` and `to`), so the list and the KPIs always describe the same period.
 */
export function useHighRiskCases(window: StatsWindow | undefined) {
  return useQuery({
    queryKey: ['risk-assessments', 'high-risk', window],
    enabled: window !== undefined,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/risk-assessments', {
          signal,
          params: {
            query: {
              minScore: HIGH_RISK_SCORE,
              size: HIGH_RISK_LIMIT,
              sort: 'assessedAt,desc',
              from: window?.from,
              to: window?.to,
            },
          },
        }),
      ),
  })
}
