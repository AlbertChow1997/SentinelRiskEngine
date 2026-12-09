import { useMutation, useQueryClient } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { RiskAssessmentRequest } from '@/api/types'

/**
 * Sends a transaction to the risk engine and returns its assessment. The API is idempotent on
 * `transactionId`: the same payload returns the original assessment, a different one is a 409.
 * Every assessment query is refreshed afterwards, so lists and the dashboard include it.
 */
export function useCreateAssessment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: RiskAssessmentRequest) =>
      unwrap(await riskEngineApi.POST('/api/v1/risk-assessments', { body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['risk-assessments'] }),
  })
}
