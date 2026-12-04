import { useQuery } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { isNotFound, unwrap } from '@/api/errors'

// A 404 is an answer, not a glitch: never retry it.
const retryUnlessNotFound = (failureCount: number, error: Error) =>
  !isNotFound(error) && failureCount < 1

/** One assessment by ID. Shares the 'risk-assessments' prefix so a review can invalidate both. */
export function useAssessment(assessmentId: string) {
  return useQuery({
    queryKey: ['risk-assessments', 'detail', assessmentId],
    retry: retryUnlessNotFound,
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/risk-assessments/{assessmentId}', {
          signal,
          params: { path: { assessmentId } },
        }),
      ),
  })
}

/** The assessment's audit trail, oldest first as the API returns it. */
export function useAuditEvents(assessmentId: string) {
  return useQuery({
    queryKey: ['risk-assessments', 'audit-events', assessmentId],
    retry: retryUnlessNotFound,
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/risk-assessments/{assessmentId}/audit-events', {
          signal,
          params: { path: { assessmentId } },
        }),
      ),
  })
}
