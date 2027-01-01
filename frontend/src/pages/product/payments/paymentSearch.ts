import type { PaymentStatus } from '@/api/types'
import { PAYMENT_STATUSES } from '@/components/payments/paymentStatusMeta'

// The payments list's filters and page live in the URL, like the assessments list.

export const PAYMENT_PAGE_SIZE = 20

export interface PaymentSearch {
  page: number
  status?: PaymentStatus
  merchantId?: string
  customerId?: string
}

export function parsePaymentSearch(params: URLSearchParams): PaymentSearch {
  const page = Number(params.get('page'))
  const merchantId = params.get('merchantId')?.trim()
  const customerId = params.get('customerId')?.trim()
  return {
    page: Number.isInteger(page) && page > 0 ? page - 1 : 0,
    status: PAYMENT_STATUSES.find((s) => s === params.get('status')),
    merchantId: merchantId || undefined,
    customerId: customerId || undefined,
  }
}

export function toPaymentParams(search: PaymentSearch): URLSearchParams {
  const params = new URLSearchParams()
  if (search.status) params.set('status', search.status)
  if (search.merchantId) params.set('merchantId', search.merchantId)
  if (search.customerId) params.set('customerId', search.customerId)
  if (search.page > 0) params.set('page', String(search.page + 1))
  return params
}
