import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { llmInsightsApi } from '@/api/client'
import { isNotFound, unwrap } from '@/api/errors'
import type { InvocationDetail } from '@/api/types'
import { rangeWindow, type StatsRange } from '@/pages/dashboard/statsRange'
import { INVOCATION_PAGE_SIZE, type InvocationSearch } from '@/pages/internal/llm/invocationSearch'

// LLM Console queries (RISK-129). All keys start with 'llm', so recording feedback on an
// insight refreshes the console's stats and the invocation that was rated.

/** Aggregates for a range; the window is computed at fetch time, like the dashboard's. */
export function useLlmStats(range: StatsRange) {
  return useQuery({
    queryKey: ['llm', 'stats', range],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await llmInsightsApi.GET('/api/v1/llm/stats', {
          signal,
          params: { query: rangeWindow(range) },
        }),
      ),
  })
}

/** One page of invocation metadata; every filter is in the key. */
export function useInvocations(search: InvocationSearch) {
  return useQuery({
    queryKey: ['llm', 'invocations', search],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await llmInsightsApi.GET('/api/v1/llm/invocations', {
          signal,
          params: {
            query: {
              ...rangeWindow(search.range),
              page: search.page,
              size: INVOCATION_PAGE_SIZE,
              status: search.status,
              model: search.model,
              promptVersion: search.promptVersion,
              assessmentId: search.assessmentId,
            },
          },
        }),
      ),
  })
}

/** One invocation with its prompt, raw response, parsed output and feedback. */
export function useInvocation(invocationId: string) {
  return useQuery({
    queryKey: ['llm', 'invocation', invocationId],
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 1,
    queryFn: async ({ signal }): Promise<InvocationDetail> => {
      const data: unknown = unwrap(
        await llmInsightsApi.GET('/api/v1/llm/invocations/{id}', {
          signal,
          params: { path: { id: invocationId } },
        }),
      )
      // openapi-fetch infers the response from the contract's allOf + oneOf with an open index
      // signature, which TypeScript cannot relate to the InvocationDetail alias of the same
      // schema. Both come from the generated file, so this only re-labels the same shape.
      return data as InvocationDetail
    },
  })
}
