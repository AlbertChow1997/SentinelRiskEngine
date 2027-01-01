import { describe, expect, it } from 'vitest'
import { gatewayApi } from '@/api/client'
import type { CreatePaymentRequest } from '@/api/types'
import { groupJournals } from '@/pages/product/payments/ledger'
import { startMockServer } from '@/test/mockServer'
import { createAssessmentFixtures } from './fixtures/assessments'
import { createPaymentFixtures } from './fixtures/payments'

startMockServer()

const CARD_NUMBER = /\b\d{12,19}\b/
const assessments = createAssessmentFixtures()
const payments = createPaymentFixtures(assessments)
const order: CreatePaymentRequest = {
  amount: 49.99,
  currency: 'EUR',
  customerId: 'cust-001',
  countryCode: 'IE',
  paymentMethodToken: 'tok_visa_success',
  captureMethod: 'MANUAL',
}

describe('payment fixtures', () => {
  it('link every payment to its assessment and follow the decision', () => {
    for (const [index, p] of payments.entries()) {
      const a = assessments[index]
      expect(p.risk?.assessmentId).toBe(a?.assessmentId)
      if (a?.decision === 'DECLINE') expect(p.status).toBe('DECLINED')
      if (a?.status === 'PENDING_REVIEW') expect(p.status).toBe('PENDING_RISK_REVIEW')
    }
    expect(new Set(payments.map((p) => p.status)).size).toBeGreaterThanOrEqual(5)
  })

  it('keep every ledger journal balanced and carry no card numbers', () => {
    for (const p of payments) {
      for (const journal of groupJournals(p.ledgerEntries)) expect(journal.balanced).toBe(true)
      expect(p.id).toMatch(/^pay_[A-Za-z0-9]{20,}$/)
    }
    expect(JSON.stringify(payments)).not.toMatch(CARD_NUMBER)
  })
})

describe('mock gateway', () => {
  it('filters the ops list by status', async () => {
    const { data } = await gatewayApi.GET('/api/v1/ops/payments', {
      params: { query: { status: 'DECLINED', size: 100 } },
    })
    expect(data?.page.totalElements).toBe(payments.filter((p) => p.status === 'DECLINED').length)
    expect(data?.content.every((p) => p.status === 'DECLINED')).toBe(true)
  })

  it('replays an Idempotency-Key with the same body and refuses a different one', async () => {
    const params = { header: { 'Idempotency-Key': 'key-00000001' } }
    const first = await gatewayApi.POST('/api/v1/payments', { params, body: order })
    const again = await gatewayApi.POST('/api/v1/payments', { params, body: order })
    expect(first.response.status).toBe(201)
    expect(again.data?.id).toBe(first.data?.id)
    expect(again.response.headers.get('Idempotent-Replayed')).toBe('true')

    const other = await gatewayApi.POST('/api/v1/payments', {
      params,
      body: { ...order, amount: 50 },
    })
    expect(other.response.status).toBe(409)
    expect(other.error?.code).toBe('IDEMPOTENCY_KEY_REUSED')
  })

  it('captures an authorised payment once and then refuses to cancel it', async () => {
    const created = await gatewayApi.POST('/api/v1/payments', {
      params: { header: { 'Idempotency-Key': 'key-00000002' } },
      body: order,
    })
    const paymentId = created.data?.id ?? ''
    expect(created.data?.status).toBe('AUTHORIZED')

    const captured = await gatewayApi.POST('/api/v1/payments/{paymentId}/capture', {
      params: { path: { paymentId }, header: { 'Idempotency-Key': 'key-00000003' } },
    })
    expect(captured.data?.status).toBe('CAPTURED')

    const cancel = await gatewayApi.POST('/api/v1/payments/{paymentId}/cancel', {
      params: { path: { paymentId }, header: { 'Idempotency-Key': 'key-00000004' } },
    })
    expect(cancel.response.status).toBe(409)
    expect(cancel.error?.code).toBe('INVALID_PAYMENT_STATE')
  })

  it('declines a card the simulated acquirer rejects', async () => {
    const { data } = await gatewayApi.POST('/api/v1/payments', {
      params: { header: { 'Idempotency-Key': 'key-00000005' } },
      body: { ...order, paymentMethodToken: 'tok_insufficient_funds' },
    })
    expect(data?.status).toBe('DECLINED')
    expect(data?.declineReason).toBe('INSUFFICIENT_FUNDS')
  })
})
