import { http, HttpResponse } from 'msw'
import type {
  CreatePaymentRequest,
  CreateRefundRequest,
  GatewayProblem,
  Payment,
  PaymentDetail,
  PaymentPage,
  PaymentStats,
  PaymentStatus,
  RiskAssessment,
} from '@/api/types'
import { createAssessmentFixtures } from './fixtures/assessments'
import { createPaymentFixtures } from './fixtures/payments'

// Mock payment gateway (contracts/openapi-payment-gateway-v1.yaml) for `VITE_USE_MOCKS=true`
// and tests: the ops views (RISK-91/92) and the merchant endpoints the demo checkout uses
// (RISK-93), with Idempotency-Key replay, 409 state conflicts and Problem Details.

const STATUSES: readonly PaymentStatus[] = [
  'RISK_CHECKING',
  'PENDING_RISK_REVIEW',
  'AUTHORIZING',
  'AUTHORIZED',
  'CAPTURED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'CANCELED',
  'DECLINED',
  'FAILED',
]
const APPROVED: readonly PaymentStatus[] = [
  'AUTHORIZED',
  'CAPTURED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]
// The signed-in demo merchant owns the fixtures of merch-001, so its pages have data.
export const MOCK_MERCHANT = 'merch-001'
const MERCHANT_CREATED_AT = '2026-11-20T10:00:00Z'

function problem(status: number, title: string, detail: string, code?: string) {
  const body: GatewayProblem = { type: 'about:blank', title, status, detail, code }
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function summaryOf(detail: PaymentDetail): Payment {
  const { statusHistory: _h, refunds: _r, ledgerEntries: _l, ...payment } = detail
  void _h
  void _r
  void _l
  return payment
}

function page(rows: PaymentDetail[], url: URL): PaymentPage {
  const number = Math.max(0, Number(url.searchParams.get('page') ?? 0) || 0)
  const size = Math.min(100, Math.max(1, Number(url.searchParams.get('size') ?? 20) || 20))
  return {
    content: rows.slice(number * size, number * size + size).map(summaryOf),
    page: {
      number,
      size,
      totalElements: rows.length,
      totalPages: Math.ceil(rows.length / size),
    },
  }
}

const round2 = (value: number) => Math.round(value * 100) / 100

export function createGatewayHandlers(assessments: RiskAssessment[] = createAssessmentFixtures()) {
  const store = createPaymentFixtures(assessments)
  /** Idempotency-Key → the request body and the response it produced. */
  const replays = new Map<string, { body: string; status: number; payload: unknown }>()
  let sequence = 0
  let provisioned = false
  const find = (id: unknown) => store.find((p) => p.id === id)

  const withIdempotency = async (
    request: Request,
    run: (body: unknown) => Promise<Response> | Response,
  ): Promise<Response> => {
    const key = request.headers.get('Idempotency-Key')
    if (!key || key.length < 8 || key.length > 64) {
      return problem(
        400,
        'Validation failed',
        'Idempotency-Key header is required.',
        'MISSING_IDEMPOTENCY_KEY',
      )
    }
    const text = await request.text()
    const scoped = `${new URL(request.url).pathname}:${key}`
    const previous = replays.get(scoped)
    if (previous) {
      if (previous.body !== text) {
        return problem(
          409,
          'Conflict',
          'This Idempotency-Key was already used with a different request.',
          'IDEMPOTENCY_KEY_REUSED',
        )
      }
      return HttpResponse.json(previous.payload as Record<string, unknown>, {
        status: previous.status,
        headers: { 'Idempotent-Replayed': 'true' },
      })
    }
    const response = await run(text ? (JSON.parse(text) as unknown) : null)
    if (response.ok) {
      replays.set(scoped, {
        body: text,
        status: response.status,
        payload: await response.clone().json(),
      })
    }
    return response
  }

  const transition = (p: PaymentDetail, status: PaymentStatus, reason: string | null = null) => {
    const occurredAt = new Date().toISOString()
    p.statusHistory.push({ fromStatus: p.status, status, reason, actor: 'merchant', occurredAt })
    p.status = status
    p.updatedAt = occurredAt
  }

  return [
    http.get('*/api/v1/ops/payments', ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      if (status && !(STATUSES as readonly string[]).includes(status)) {
        return problem(400, 'Validation failed', 'status is not a known payment status.')
      }
      const merchantId = url.searchParams.get('merchantId')
      const customerId = url.searchParams.get('customerId')
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      const ascending = url.searchParams.get('sort') === 'createdAt,asc'
      const rows = store
        .filter(
          (p) =>
            (!status || p.status === status) &&
            (!merchantId || p.merchantId === merchantId) &&
            (!customerId || p.customerId === customerId) &&
            (!from || Date.parse(p.createdAt) >= Date.parse(from)) &&
            (!to || Date.parse(p.createdAt) < Date.parse(to)),
        )
        .sort((a, b) => (Date.parse(b.createdAt) - Date.parse(a.createdAt)) * (ascending ? -1 : 1))
      return HttpResponse.json(page(rows, url))
    }),

    http.get('*/api/v1/ops/payments/:paymentId', ({ params }) => {
      const p = find(params.paymentId)
      return p ? HttpResponse.json(p) : problem(404, 'Not Found', 'Payment not found.')
    }),

    http.get('*/api/v1/ops/stats/summary', ({ request }) => {
      const url = new URL(request.url)
      const to = Date.parse(url.searchParams.get('to') ?? new Date().toISOString())
      const from = Date.parse(
        url.searchParams.get('from') ?? new Date(to - 86_400_000).toISOString(),
      )
      const rows = store.filter(
        (p) => Date.parse(p.createdAt) >= from && Date.parse(p.createdAt) < to,
      )
      const byStatus: Record<string, number> = {}
      const capturedVolume: Record<string, number> = {}
      const refundedVolume: Record<string, number> = {}
      for (const p of rows) {
        byStatus[p.status] = (byStatus[p.status] ?? 0) + 1
        if (p.amountCaptured > 0) {
          capturedVolume[p.currency] = round2((capturedVolume[p.currency] ?? 0) + p.amountCaptured)
        }
        if (p.amountRefunded > 0) {
          refundedVolume[p.currency] = round2((refundedVolume[p.currency] ?? 0) + p.amountRefunded)
        }
      }
      const approved = rows.filter((p) => APPROVED.includes(p.status)).length
      const stats: PaymentStats = {
        from: new Date(from).toISOString(),
        to: new Date(to).toISOString(),
        totalPayments: rows.length,
        byStatus,
        approvalRate: rows.length === 0 ? 0 : approved / rows.length,
        capturedVolume,
        refundedVolume,
        pendingRiskReview: byStatus.PENDING_RISK_REVIEW ?? 0,
      }
      return HttpResponse.json(stats)
    }),

    // First login of a merchant: idempotent on the JWT sub (201 once, then 200).
    http.post('*/api/v1/merchants/me', () => {
      const status = provisioned ? 200 : 201
      provisioned = true
      return HttpResponse.json(
        { merchantId: MOCK_MERCHANT, createdAt: MERCHANT_CREATED_AT },
        { status },
      )
    }),

    // Merchant endpoints used by the demo checkout, scoped to the demo merchant.
    http.get('*/api/v1/payments', ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      const rows = store.filter(
        (p) => p.merchantId === MOCK_MERCHANT && (!status || p.status === status),
      )
      return HttpResponse.json(page(rows, url))
    }),

    http.get('*/api/v1/payments/:paymentId', ({ params }) => {
      const p = find(params.paymentId)
      return p && p.merchantId === MOCK_MERCHANT
        ? HttpResponse.json(summaryOf(p))
        : problem(404, 'Not Found', 'Payment not found.')
    }),

    http.post('*/api/v1/payments', ({ request }) =>
      withIdempotency(request, (raw) => {
        const body = raw as Partial<CreatePaymentRequest> | null
        const errors: Record<string, string> = {}
        if (!body || typeof body.amount !== 'number' || body.amount <= 0)
          errors.amount = 'must be greater than 0'
        if (!body?.currency || !/^[A-Z]{3}$/.test(body.currency))
          errors.currency = 'must be a 3-letter ISO code'
        if (!body?.customerId) errors.customerId = 'must not be blank'
        if (!body?.countryCode || !/^[A-Z]{2}$/.test(body.countryCode))
          errors.countryCode = 'must be a 2-letter ISO code'
        if (!body?.paymentMethodToken) errors.paymentMethodToken = 'must not be null'
        if (Object.keys(errors).length > 0 || !body) {
          return HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Validation failed',
              status: 400,
              detail: 'One or more fields are invalid.',
              errors,
            },
            { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
          )
        }
        const req = body as CreatePaymentRequest
        sequence += 1
        const now = new Date().toISOString()
        const amount = req.amount
        // A simple stand-in for the risk engine: big amounts are held for review.
        const held = amount >= 5000
        const payment: PaymentDetail = {
          id: `pay_checkout${sequence.toString(36).padStart(12, 'x')}`,
          merchantId: MOCK_MERCHANT,
          merchantReference: req.merchantReference ?? null,
          amount,
          currency: req.currency,
          customerId: req.customerId,
          countryCode: req.countryCode,
          paymentMethodBrand: req.paymentMethodToken.startsWith('tok_mastercard')
            ? 'MASTERCARD'
            : 'VISA',
          captureMethod: req.captureMethod ?? 'AUTOMATIC',
          status: 'RISK_CHECKING',
          declineReason: null,
          amountCaptured: 0,
          amountRefunded: 0,
          authorizationCode: null,
          risk: {
            assessmentId: null,
            decision: held ? 'REVIEW' : 'APPROVE',
            riskScore: held ? 55 : 12,
            fallbackApplied: false,
          },
          createdAt: now,
          updatedAt: now,
          statusHistory: [
            {
              fromStatus: null,
              status: 'RISK_CHECKING',
              reason: null,
              actor: 'system',
              occurredAt: now,
            },
          ],
          refunds: [],
          ledgerEntries: [],
        }
        const declines: Partial<Record<string, PaymentDetail['declineReason']>> = {
          tok_insufficient_funds: 'INSUFFICIENT_FUNDS',
          tok_card_declined: 'CARD_DECLINED',
          tok_expired_card: 'EXPIRED_CARD',
        }
        if (held) transition(payment, 'PENDING_RISK_REVIEW')
        else {
          transition(payment, 'AUTHORIZING')
          const decline = declines[req.paymentMethodToken]
          if (decline) {
            transition(payment, 'DECLINED', decline)
            payment.declineReason = decline
          } else if (req.paymentMethodToken === 'tok_acquirer_timeout') {
            transition(payment, 'FAILED', 'ACQUIRER_TIMEOUT')
          } else {
            payment.authorizationCode = `A${sequence.toString(36).toUpperCase().padStart(5, 'X')}`
            transition(payment, 'AUTHORIZED')
            if (payment.captureMethod === 'AUTOMATIC') {
              transition(payment, 'CAPTURED')
              payment.amountCaptured = amount
            }
          }
        }
        store.unshift(payment)
        return HttpResponse.json(summaryOf(payment), {
          status: 201,
          headers: { Location: `/api/v1/payments/${payment.id}` },
        })
      }),
    ),

    http.post('*/api/v1/payments/:paymentId/capture', ({ params, request }) =>
      withIdempotency(request, (raw) => {
        const p = find(params.paymentId)
        if (!p || p.merchantId !== MOCK_MERCHANT)
          return problem(404, 'Not Found', 'Payment not found.')
        if (p.status !== 'AUTHORIZED') {
          return problem(
            409,
            'Conflict',
            `Payment ${p.id} is ${p.status} and cannot be captured.`,
            'INVALID_PAYMENT_STATE',
          )
        }
        const amount = (raw as { amount?: number } | null)?.amount ?? p.amount
        if (amount > p.amount) {
          return problem(
            409,
            'Conflict',
            'The capture is larger than the authorised amount.',
            'CAPTURE_EXCEEDS_AUTHORIZED',
          )
        }
        transition(p, 'CAPTURED')
        p.amountCaptured = amount
        return HttpResponse.json(summaryOf(p))
      }),
    ),

    http.post('*/api/v1/payments/:paymentId/cancel', ({ params, request }) =>
      withIdempotency(request, () => {
        const p = find(params.paymentId)
        if (!p || p.merchantId !== MOCK_MERCHANT)
          return problem(404, 'Not Found', 'Payment not found.')
        if (p.status !== 'AUTHORIZED' && p.status !== 'PENDING_RISK_REVIEW') {
          return problem(
            409,
            'Conflict',
            `Payment ${p.id} is ${p.status} and cannot be canceled.`,
            'INVALID_PAYMENT_STATE',
          )
        }
        transition(p, 'CANCELED')
        return HttpResponse.json(summaryOf(p))
      }),
    ),

    http.post('*/api/v1/payments/:paymentId/refunds', ({ params, request }) =>
      withIdempotency(request, (raw) => {
        const p = find(params.paymentId)
        if (!p || p.merchantId !== MOCK_MERCHANT)
          return problem(404, 'Not Found', 'Payment not found.')
        const body = raw as Partial<CreateRefundRequest> | null
        if (!body || typeof body.amount !== 'number' || body.amount <= 0 || !body.reason) {
          return HttpResponse.json(
            {
              type: 'about:blank',
              title: 'Validation failed',
              status: 400,
              detail: 'One or more fields are invalid.',
              errors: { amount: 'must be greater than 0' },
            },
            { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
          )
        }
        if (p.status !== 'CAPTURED' && p.status !== 'PARTIALLY_REFUNDED') {
          return problem(
            409,
            'Conflict',
            `Payment ${p.id} is ${p.status} and cannot be refunded.`,
            'INVALID_PAYMENT_STATE',
          )
        }
        const remaining = round2(p.amountCaptured - p.amountRefunded)
        if (body.amount > remaining) {
          return problem(
            409,
            'Conflict',
            'The refund is larger than what is left to refund.',
            'REFUND_EXCEEDS_CAPTURED',
          )
        }
        p.amountRefunded = round2(p.amountRefunded + body.amount)
        transition(
          p,
          p.amountRefunded >= p.amountCaptured ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          body.reason,
        )
        const refund = {
          id: `re_checkout${(p.refunds.length + 1).toString(36).padStart(10, 'x')}`,
          paymentId: p.id,
          amount: body.amount,
          currency: p.currency,
          reason: body.reason,
          status: 'SUCCEEDED' as const,
          createdAt: new Date().toISOString(),
        }
        p.refunds.push(refund)
        return HttpResponse.json(refund, { status: 201 })
      }),
    ),
  ]
}
