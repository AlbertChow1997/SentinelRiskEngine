import type {
  LedgerEntry,
  PaymentDetail,
  PaymentStatus,
  Refund,
  RiskAssessment,
  StatusChange,
} from '@/api/types'

// Mock payments (contracts/openapi-payment-gateway-v1.yaml) for the ops pages, one per
// assessment fixture, so every payment links to a real assessment. Status follows the risk
// decision the way the gateway would apply it (DESIGN.md §6): approve → authorise and capture,
// review → held, decline → declined. Amounts are arithmetic here in the mock only: the UI never
// calculates money. Test tokens only; no card numbers.

const FEE_RATE = 0.014
const FEE_FIXED = 0.25

const round2 = (value: number) => Math.round(value * 100) / 100

function id(prefix: string, index: number, width = 20): string {
  // Base-36 characters after the prefix, matching ^pay_[A-Za-z0-9]{20,}$ without long digit runs.
  const body = `mock${index.toString(36)}`.padEnd(width, 'x')
  return `${prefix}_${body}`
}

function uuid(index: number, salt: string): string {
  return `${salt}-beef-4000-8000-${index.toString(16).padStart(12, 'd')}`
}

function at(base: string, seconds: number): string {
  return new Date(Date.parse(base) + seconds * 1000).toISOString()
}

function change(
  fromStatus: PaymentStatus | null,
  status: PaymentStatus,
  occurredAt: string,
  reason: string | null = null,
  actor = 'system',
): StatusChange {
  return { fromStatus, status, reason, actor, occurredAt }
}

function journal(
  index: number,
  seq: number,
  type: 'CAPTURE' | 'REFUND',
  amount: number,
  currency: string,
  createdAt: string,
): LedgerEntry[] {
  const journalId = uuid(index * 10 + seq, 'a0a0a0a0')
  const fee = round2(amount * FEE_RATE + FEE_FIXED)
  const line = (
    n: number,
    account: LedgerEntry['account'],
    direction: LedgerEntry['direction'],
    value: number,
    entryType: LedgerEntry['entryType'],
  ): LedgerEntry => ({
    entryId: uuid(index * 100 + seq * 10 + n, 'b1b1b1b1'),
    journalId,
    account,
    direction,
    amount: value,
    currency,
    entryType,
    createdAt,
  })
  if (type === 'CAPTURE') {
    return [
      line(1, 'ACQUIRER_RECEIVABLE', 'DEBIT', amount, 'CAPTURE'),
      line(2, 'MERCHANT_PAYABLE', 'CREDIT', amount, 'CAPTURE'),
      line(3, 'MERCHANT_PAYABLE', 'DEBIT', fee, 'FEE'),
      line(4, 'FEE_REVENUE', 'CREDIT', fee, 'FEE'),
    ]
  }
  return [
    line(1, 'MERCHANT_PAYABLE', 'DEBIT', amount, 'REFUND'),
    line(2, 'ACQUIRER_RECEIVABLE', 'CREDIT', amount, 'REFUND'),
  ]
}

function buildPayment(a: RiskAssessment, index: number): PaymentDetail {
  const created = a.transactionTime
  const history: StatusChange[] = [change(null, 'RISK_CHECKING', created)]
  const refunds: Refund[] = []
  const ledgerEntries: LedgerEntry[] = []
  const manual = index % 9 === 3
  let status: PaymentStatus = 'RISK_CHECKING'
  let declineReason: PaymentDetail['declineReason'] = null
  let amountCaptured = 0
  let amountRefunded = 0
  let authorizationCode: string | null = null

  const authorise = (afterSeconds: number) => {
    history.push(change(history.at(-1)?.status ?? null, 'AUTHORIZING', at(created, afterSeconds)))
    if (index % 13 === 6) {
      history.push(
        change('AUTHORIZING', 'DECLINED', at(created, afterSeconds + 1), 'INSUFFICIENT_FUNDS'),
      )
      status = 'DECLINED'
      declineReason = 'INSUFFICIENT_FUNDS'
      return
    }
    authorizationCode = `A${(100000 + index * 7919).toString(36).toUpperCase()}`
    history.push(change('AUTHORIZING', 'AUTHORIZED', at(created, afterSeconds + 1)))
    status = 'AUTHORIZED'
    if (manual) return
    history.push(change('AUTHORIZED', 'CAPTURED', at(created, afterSeconds + 2)))
    status = 'CAPTURED'
    amountCaptured = a.amount
    ledgerEntries.push(
      ...journal(index, 1, 'CAPTURE', a.amount, a.currency, at(created, afterSeconds + 2)),
    )

    if (index % 7 === 2) {
      const full = index % 14 === 2
      const refundAmount = full ? a.amount : round2(a.amount / 2)
      const when = at(created, afterSeconds + 3600)
      refunds.push({
        id: id('re', index),
        paymentId: id('pay', index),
        amount: refundAmount,
        currency: a.currency,
        reason: 'REQUESTED_BY_CUSTOMER',
        status: 'SUCCEEDED',
        createdAt: when,
      })
      ledgerEntries.push(...journal(index, 2, 'REFUND', refundAmount, a.currency, when))
      amountRefunded = refundAmount
      status = full ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
      history.push(change('CAPTURED', status, when, 'REQUESTED_BY_CUSTOMER', 'merchant'))
    }
  }

  if (a.decision === 'DECLINE') {
    history.push(change('RISK_CHECKING', 'DECLINED', at(created, 1), 'RISK_DECLINED'))
    status = 'DECLINED'
    declineReason = 'RISK_DECLINED'
  } else if (a.decision === 'REVIEW') {
    history.push(change('RISK_CHECKING', 'PENDING_RISK_REVIEW', at(created, 1)))
    status = 'PENDING_RISK_REVIEW'
    if (a.review) {
      const reviewedSeconds = (Date.parse(a.review.reviewedAt) - Date.parse(created)) / 1000
      if (a.review.decision === 'APPROVE') {
        authorise(reviewedSeconds)
      } else {
        history.push(
          change(
            'PENDING_RISK_REVIEW',
            'DECLINED',
            a.review.reviewedAt,
            'RISK_REVIEW_REJECTED',
            a.review.reviewer,
          ),
        )
        status = 'DECLINED'
        declineReason = 'RISK_REVIEW_REJECTED'
      }
    }
  } else {
    authorise(1)
  }

  const finalStatus: PaymentStatus = status
  return {
    id: id('pay', index),
    merchantId: a.merchantId,
    merchantReference: `order-${1000 + index}`,
    amount: a.amount,
    currency: a.currency,
    customerId: a.customerId,
    countryCode: a.countryCode,
    paymentMethodBrand: index % 3 === 0 ? 'MASTERCARD' : 'VISA',
    captureMethod: manual ? 'MANUAL' : 'AUTOMATIC',
    status: finalStatus,
    declineReason,
    amountCaptured,
    amountRefunded,
    authorizationCode,
    risk: {
      assessmentId: a.assessmentId,
      decision: a.decision,
      riskScore: a.riskScore,
      fallbackApplied: false,
    },
    createdAt: created,
    updatedAt: history.at(-1)?.occurredAt ?? created,
    statusHistory: history,
    refunds,
    ledgerEntries,
  }
}

/** One payment per assessment, newest first like the assessments. */
export function createPaymentFixtures(assessments: RiskAssessment[]): PaymentDetail[] {
  return assessments.map(buildPayment)
}
