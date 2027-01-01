import { useQuery } from '@tanstack/react-query'
import { gatewayApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import { demoMerchantKeyHeader } from './useCheckout'

/**
 * Links the signed-in merchant to a merchant record (root CLAUDE.md §6): `POST
 * /api/v1/merchants/me` is idempotent on the JWT sub, so calling it on every visit to /product
 * is safe; it runs once per session and is cached. Enabled only for merchants.
 */
export function useCurrentMerchant(enabled: boolean) {
  return useQuery({
    queryKey: ['merchants', 'me'],
    enabled,
    staleTime: Infinity,
    queryFn: async () => unwrap(await gatewayApi.POST('/api/v1/merchants/me')),
  })
}

/** The merchant's latest payments (up to 100), for the product area and merchant dashboard. */
export function useMerchantPayments(enabled: boolean) {
  return useQuery({
    queryKey: ['payments', 'merchant-latest'],
    enabled,
    queryFn: async ({ signal }) =>
      unwrap(
        await gatewayApi.GET('/api/v1/payments', {
          signal,
          headers: demoMerchantKeyHeader(),
          params: { query: { page: 0, size: 100 } },
        }),
      ),
  })
}
