import { useMutation, useQueryClient } from '@tanstack/react-query'
import { gatewayApi } from '@/api/client'
import { unwrap } from '@/api/errors'
import type { CreatePaymentRequest, CreateRefundRequest } from '@/api/types'

// Merchant calls for the demo checkout (RISK-93). The gateway authenticates these with a
// merchant API key (X-API-Key): DESIGN.md §8.7 uses a local *test* key from
// VITE_DEMO_MERCHANT_KEY. Anything in a VITE_ variable ships to the browser, so it must never be
// a real key. Every write carries an Idempotency-Key the caller chooses.

/** The demo merchant's test key, when this build has one. */
export function demoMerchantKeyHeader(): Record<string, string> {
  const apiKey = import.meta.env.VITE_DEMO_MERCHANT_KEY
  return apiKey ? { 'X-API-Key': apiKey } : {}
}

function merchantHeaders(idempotencyKey: string) {
  return { 'Idempotency-Key': idempotencyKey, ...demoMerchantKeyHeader() }
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

export function useCreatePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      body,
      idempotencyKey,
    }: {
      body: CreatePaymentRequest
      idempotencyKey: string
    }) => {
      const result = await gatewayApi.POST('/api/v1/payments', {
        params: { header: { 'Idempotency-Key': idempotencyKey } },
        headers: merchantHeaders(idempotencyKey),
        body,
      })
      const payment = unwrap(result)
      return { payment, replayed: result.response.headers.get('Idempotent-Replayed') === 'true' }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['payments'] }),
  })
}

type Action =
  | { kind: 'capture'; paymentId: string }
  | { kind: 'cancel'; paymentId: string }
  | { kind: 'refund'; paymentId: string; refund: CreateRefundRequest }

/** Capture, cancel or refund; each call has its own Idempotency-Key. Returns the new status source. */
export function usePaymentAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (action: Action) => {
      const key = newIdempotencyKey()
      const path = { paymentId: action.paymentId }
      const header = { 'Idempotency-Key': key }
      const headers = merchantHeaders(key)
      if (action.kind === 'capture') {
        return unwrap(
          await gatewayApi.POST('/api/v1/payments/{paymentId}/capture', {
            params: { path, header },
            headers,
          }),
        )
      }
      if (action.kind === 'cancel') {
        return unwrap(
          await gatewayApi.POST('/api/v1/payments/{paymentId}/cancel', {
            params: { path, header },
            headers,
          }),
        )
      }
      unwrap(
        await gatewayApi.POST('/api/v1/payments/{paymentId}/refunds', {
          params: { path, header },
          headers,
          body: action.refund,
        }),
      )
      // A refund answers with the refund; read the payment again for its new status.
      return unwrap(
        await gatewayApi.GET('/api/v1/payments/{paymentId}', { params: { path }, headers }),
      )
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['payments'] }),
  })
}
