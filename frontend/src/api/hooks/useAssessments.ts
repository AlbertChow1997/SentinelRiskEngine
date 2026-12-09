import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import type { ProblemDetail } from '@/api/types'
import type { AssessmentSearch } from '@/pages/product/assessments/assessmentSearch'
import { PAGE_SIZE } from '@/pages/product/assessments/assessmentSearch'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/**
 * One page of assessments. Paging, filtering and sorting happen on the server; every input is
 * in the query key so each view has its own cache entry. The previous page stays on screen
 * while the next one loads.
 */
export function useAssessments(search: AssessmentSearch) {
  return useQuery({
    queryKey: ['risk-assessments', search],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await riskEngineApi.GET('/api/v1/risk-assessments', {
        signal,
        params: {
          query: {
            page: search.page,
            size: PAGE_SIZE,
            sort: `${search.sort.field},${search.sort.descending ? 'desc' : 'asc'}`,
            decision: search.decision,
            status: search.status,
            customerId: search.customerId,
            minScore: search.minScore,
          },
        },
      })
      if (error !== undefined || data === undefined) {
        const detail = (error as ProblemDetail | undefined)?.detail
        throw new ApiError(response.status, detail ?? `Request failed (${response.status})`)
      }
      return data
    },
  })
}
