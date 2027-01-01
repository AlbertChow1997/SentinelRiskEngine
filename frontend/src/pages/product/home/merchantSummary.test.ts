import { describe, expect, it } from 'vitest'
import type { Payment } from '@/api/types'
import { summarise } from './merchantSummary'

const base: Payment = {
  id: 'pay_mockxxxxxxxxxxxxxxxx',
  merchantId: 'merch-001',
  amount: 10,
  currency: 'EUR',
  customerId: 'cust-001',
  countryCode: 'IE',
  captureMethod: 'AUTOMATIC',
  status: 'CAPTURED',
  amountCaptured: 10,
  amountRefunded: 0,
  createdAt: '2026-11-27T12:00:00Z',
  updatedAt: '2026-11-27T12:00:00Z',
}

describe('summarise', () => {
  it('counts approvals among decided payments and groups declines by reason', () => {
    const summary = summarise([
      base,
      { ...base, status: 'REFUNDED' },
      { ...base, status: 'PENDING_RISK_REVIEW' },
      { ...base, status: 'DECLINED', declineReason: 'RISK_DECLINED' },
      { ...base, status: 'DECLINED', declineReason: 'RISK_DECLINED' },
      { ...base, status: 'DECLINED', declineReason: 'CARD_DECLINED' },
    ])
    expect(summary).toMatchObject({ total: 6, approved: 2, held: 1, refunded: 1 })
    expect(summary.approvalRate).toBeCloseTo(2 / 5)
    expect(summary.declinesByReason).toEqual([
      { reason: 'RISK_DECLINED', count: 2 },
      { reason: 'CARD_DECLINED', count: 1 },
    ])
  })

  it('has no approval rate before any decision', () => {
    expect(summarise([]).approvalRate).toBeNull()
  })
})
