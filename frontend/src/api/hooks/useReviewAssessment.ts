import { useMutation, useQueryClient } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { ReviewRequest } from '@/api/types'

/**
 * Records an analyst's decision. Whatever the outcome (success, or a 409 because someone else
 * reviewed it first), every assessment query is refreshed so no screen shows a stale status.
 */
export function useReviewAssessment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ assessmentId, body }: { assessmentId: string; body: ReviewRequest }) =>
      unwrap(
        await riskEngineApi.POST('/api/v1/risk-assessments/{assessmentId}/review', {
          params: { path: { assessmentId } },
          body,
        }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['risk-assessments'] }),
  })
}
