import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { AssessmentSearch } from '@/pages/product/assessments/assessmentSearch'
import { PAGE_SIZE } from '@/pages/product/assessments/assessmentSearch'

/**
 * One page of assessments. Paging, filtering and sorting happen on the server; every input is
 * in the query key so each view has its own cache entry. The previous page stays on screen
 * while the next one loads.
 */
export function useAssessments(search: AssessmentSearch) {
  return useQuery({
    queryKey: ['risk-assessments', 'list', search],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/risk-assessments', {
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
        }),
      ),
  })
}
