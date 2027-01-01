import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { llmInsightsApi } from '@/api/client'
import { isNotFound, unwrap } from '@/api/errors'
import type { FeedbackRequest } from '@/api/types'

/**
 * The latest valid AI insight for an assessment, or `null` when there is none. A 404 is a
 * normal answer here (not every case gets an insight, and the LLM step may be down), so it is
 * returned as data rather than thrown, and never retried.
 */
export function useInsight(assessmentId: string) {
  return useQuery({
    queryKey: ['insights', assessmentId],
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 1,
    queryFn: async ({ signal }) => {
      const result = await llmInsightsApi.GET('/api/v1/insights/{assessmentId}', {
        signal,
        params: { path: { assessmentId } },
      })
      if (result.response.status === 404) return null
      return unwrap(result)
    },
  })
}

/** Records an analyst's thumbs up or down on one insight. It never touches the risk decision. */
export function useInsightFeedback(invocationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: FeedbackRequest) =>
      unwrap(
        await llmInsightsApi.POST('/api/v1/llm/invocations/{id}/feedback', {
          params: { path: { id: invocationId } },
          body,
        }),
      ),
    // The console shows feedback on the invocation and in the stats.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['llm'] }),
  })
}
