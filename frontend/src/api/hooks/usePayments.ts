import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { gatewayApi } from '@/api/client'
import { isNotFound, unwrap } from '@/api/errors'
import { PAYMENT_PAGE_SIZE, type PaymentSearch } from '@/pages/product/payments/paymentSearch'

// Ops views of the gateway (analyst / admin JWT). Keys share the 'payments' prefix so the
// checkout's actions refresh them.

export function usePayments(search: PaymentSearch) {
  return useQuery({
    queryKey: ['payments', 'ops-list', search],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      unwrap(
        await gatewayApi.GET('/api/v1/ops/payments', {
          signal,
          params: {
            query: {
              page: search.page,
              size: PAYMENT_PAGE_SIZE,
              status: search.status,
              merchantId: search.merchantId,
              customerId: search.customerId,
              sort: 'createdAt,desc',
            },
          },
        }),
      ),
  })
}

export function usePaymentDetail(paymentId: string) {
  return useQuery({
    queryKey: ['payments', 'ops-detail', paymentId],
    retry: (failureCount, error) => !isNotFound(error) && failureCount < 1,
    queryFn: async ({ signal }) =>
      unwrap(
        await gatewayApi.GET('/api/v1/ops/payments/{paymentId}', {
          signal,
          params: { path: { paymentId } },
        }),
      ),
  })
}
