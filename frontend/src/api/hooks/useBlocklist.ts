import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { riskEngineApi } from '@/api/client'
import { ApiError, unwrap } from '@/api/errors'
import type { BlocklistEntry, BlocklistEntryRequest, BlocklistType } from '@/api/types'

const blocklistKey = (type?: BlocklistType) => ['blocklist', type ?? 'ALL'] as const

export function useBlocklist(type?: BlocklistType) {
  return useQuery({
    queryKey: blocklistKey(type),
    queryFn: async ({ signal }) =>
      unwrap(
        await riskEngineApi.GET('/api/v1/blocklist', {
          params: { query: type ? { type } : {} },
          signal,
        }),
      ),
  })
}

export function useAddBlocklistEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: BlocklistEntryRequest) =>
      unwrap(await riskEngineApi.POST('/api/v1/blocklist', { body })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['blocklist'] }),
  })
}

/**
 * Removes an entry optimistically: it leaves every cached list at once and comes back if the
 * call fails. A 404 means someone else removed it already, which is the outcome we wanted.
 */
export function useRemoveBlocklistEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (entry: BlocklistEntry) => {
      const { error, response } = await riskEngineApi.DELETE('/api/v1/blocklist/{entryId}', {
        params: { path: { entryId: entry.id } },
      })
      if (error !== undefined && response.status !== 404) {
        throw new ApiError(response.status, `Could not remove ${entry.value}.`)
      }
    },
    onMutate: async (entry) => {
      await queryClient.cancelQueries({ queryKey: ['blocklist'] })
      const snapshot = queryClient.getQueriesData<BlocklistEntry[]>({ queryKey: ['blocklist'] })
      queryClient.setQueriesData<BlocklistEntry[]>({ queryKey: ['blocklist'] }, (entries) =>
        entries?.filter((item) => item.id !== entry.id),
      )
      return { snapshot }
    },
    onError: (_error, _entry, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['blocklist'] }),
  })
}
