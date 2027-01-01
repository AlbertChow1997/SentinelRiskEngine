import type { MlFactor, RiskAssessment, RiskAssessmentRequest, RuleHit } from '@/api/types'
import { DECLINE_AT, decide } from './fixtures/assessments'

// How the mock risk engine scores a new transaction (POST /risk-assessments). The rule table
// follows DESIGN.md §7.3 and the score model §4.4; the ML score is a simple stand-in, tuned so
// the simulator presets land where the end-to-end scenarios E1–E4 (§12.3) expect. It is not a
// fraud model.

/** Pseudonymous IDs the mock treats as blocklisted. The simulator's preset uses the customer. */
export const MOCK_BLOCKLIST: Blocklist = {
  customers: ['cust-blocked-001'],
  merchants: ['merch-blocked-001'],
}

/** The blocked IDs one assessment is checked against; the blocklist handlers keep it live. */
export interface Blocklist {
  customers: readonly string[]
  merchants: readonly string[]
}

const AMOUNT_THRESHOLDS: Record<string, number> = { EUR: 5000, GBP: 4300, USD: 5500 }
const DEFAULT_AMOUNT_THRESHOLD = 5000
// The illustrative list from DESIGN.md §7.3.
const HIGH_RISK_COUNTRIES = ['KP', 'IR', 'SY', 'RU']
const VELOCITY_MAX_PER_HOUR = 5
// A customer with no history is compared with a typical small payment.
const DEFAULT_AVERAGE_AMOUNT = 50
const HOUR_MS = 3_600_000

interface CustomerContext {
  paymentsLastHour: number
  averageAmount: number
  usualCountry: string | null
}

function customerContext(store: RiskAssessment[], customerId: string, at: number): CustomerContext {
  const history = store.filter(
    (a) => a.customerId === customerId && Date.parse(a.transactionTime) < at,
  )
  const countries = new Map<string, number>()
  for (const a of history) countries.set(a.countryCode, (countries.get(a.countryCode) ?? 0) + 1)
  const [usualCountry] = [...countries.entries()].sort((x, y) => y[1] - x[1])[0] ?? [null]
  return {
    paymentsLastHour: history.filter((a) => at - Date.parse(a.transactionTime) <= HOUR_MS).length,
    averageAmount:
      history.length === 0
        ? DEFAULT_AVERAGE_AMOUNT
        : history.reduce((sum, a) => sum + a.amount, 0) / history.length,
    usualCountry,
  }
}

const money = (value: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function rule(code: string, description: string, scoreImpact: number, hardDecline = false) {
  return { code, description, scoreImpact, hardDecline } satisfies RuleHit
}

const round2 = (value: number) => Math.round(value * 100) / 100

/** Scores one request against the store's history, the way the risk engine would. */
export function assessRequest(
  request: RiskAssessmentRequest,
  store: RiskAssessment[],
  now: number = Date.now(),
  blocklist: Blocklist = MOCK_BLOCKLIST,
): RiskAssessment {
  const at = Date.parse(request.transactionTime)
  const context = customerContext(store, request.customerId, at)
  const threshold = AMOUNT_THRESHOLDS[request.currency] ?? DEFAULT_AMOUNT_THRESHOLD
  const highRiskCountry = HIGH_RISK_COUNTRIES.includes(request.countryCode)
  const countryChanged =
    context.usualCountry !== null && context.usualCountry !== request.countryCode
  const burst = context.paymentsLastHour >= VELOCITY_MAX_PER_HOUR

  const ruleHits: RuleHit[] = [
    ...(blocklist.customers.includes(request.customerId)
      ? [rule('BLOCKLISTED_CUSTOMER', 'Customer is on the blocklist', 100, true)]
      : []),
    ...(blocklist.merchants.includes(request.merchantId)
      ? [rule('BLOCKLISTED_MERCHANT', 'Merchant is on the blocklist', 100, true)]
      : []),
    ...(request.amount >= threshold
      ? [
          rule(
            'AMOUNT_ABOVE_THRESHOLD',
            `Amount ${money(request.amount)} ${request.currency} is above the ${money(threshold)} threshold`,
            40,
          ),
        ]
      : []),
    ...(highRiskCountry
      ? [rule('HIGH_RISK_COUNTRY', `Country ${request.countryCode} is on the high-risk list`, 30)]
      : []),
    ...(burst
      ? [
          rule(
            'VELOCITY_1H',
            `${context.paymentsLastHour} earlier payments from this customer in the last hour`,
            35,
          ),
        ]
      : []),
    ...(countryChanged
      ? [
          rule(
            'COUNTRY_MISMATCH',
            `Country ${request.countryCode} differs from the usual ${context.usualCountry ?? ''}`,
            20,
          ),
        ]
      : []),
  ]
  const ruleScore = Math.min(
    100,
    ruleHits.reduce((sum, hit) => sum + hit.scoreImpact, 0),
  )

  const ratio = request.amount / context.averageAmount
  const amountPart = Math.min(60, Math.round(12 * Math.log2(Math.max(1, ratio))))
  const velocityPart = Math.min(25, context.paymentsLastHour * 5)
  const mlScore = Math.min(
    99,
    5 + amountPart + (highRiskCountry ? 40 : 0) + (countryChanged ? 10 : 0) + velocityPart,
  )
  const mlFactors: MlFactor[] = [
    {
      feature: 'amountToAvgRatio',
      description: `Amount is ${ratio.toFixed(1)}x the customer's average`,
      contribution: ratio <= 1 ? -0.12 : round2(amountPart / 100),
    },
    {
      feature: 'txCount1h',
      description: `${context.paymentsLastHour} payments from this customer in the last hour`,
      contribution: context.paymentsLastHour === 0 ? -0.05 : round2(velocityPart / 100),
    },
    {
      feature: 'countryRisk',
      description: highRiskCountry
        ? 'Country is on the high-risk list'
        : countryChanged
          ? 'Country differs from the usual one'
          : 'Usual or low-risk country',
      contribution: highRiskCountry ? 0.4 : countryChanged ? 0.1 : -0.03,
    },
  ]

  const hardDecline = ruleHits.some((hit) => hit.hardDecline)
  const riskScore = hardDecline ? 100 : Math.round(0.5 * ruleScore + 0.5 * mlScore)
  const decision = hardDecline ? 'DECLINE' : decide(riskScore)

  return {
    assessmentId: crypto.randomUUID(),
    ...request,
    decision,
    finalDecision: decision === 'REVIEW' ? null : decision,
    status: decision === 'REVIEW' ? 'PENDING_REVIEW' : 'AUTO_DECIDED',
    riskScore,
    ruleScore,
    mlScore,
    modelVersion: 'hgb-1.0.0',
    degraded: false,
    reasons: [
      ...ruleHits.map((hit) => hit.code),
      ...(mlScore >= DECLINE_AT ? ['ML_HIGH_RISK'] : []),
    ],
    ruleHits,
    mlFactors,
    review: null,
    assessedAt: new Date(now).toISOString(),
    paymentStatus: null,
    fraudConfirmed: false,
  }
}

const ID_FIELDS = ['transactionId', 'customerId', 'merchantId'] as const

/**
 * Field errors as the risk engine's Bean Validation reports them (contract `ValidationProblem`),
 * or an empty object when the request is valid.
 */
export function validateRequest(body: unknown, now: number = Date.now()): Record<string, string> {
  const fields = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const errors: Record<string, string> = {}
  for (const field of ID_FIELDS) {
    const value = fields[field]
    if (typeof value !== 'string' || value.trim() === '') errors[field] = 'must not be blank'
    else if (value.length > 64) errors[field] = 'size must be between 1 and 64'
  }
  const amount = fields.amount
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    errors.amount = 'must not be null'
  } else if (amount <= 0) {
    errors.amount = 'must be greater than 0'
  } else if (!/^\d{1,12}(\.\d{1,2})?$/.test(String(amount))) {
    errors.amount = 'numeric value out of bounds (<12 digits>.<2 digits> expected)'
  }
  if (typeof fields.currency !== 'string' || !/^[A-Z]{3}$/.test(fields.currency)) {
    errors.currency = 'must match "^[A-Z]{3}$"'
  }
  if (typeof fields.countryCode !== 'string' || !/^[A-Z]{2}$/.test(fields.countryCode)) {
    errors.countryCode = 'must match "^[A-Z]{2}$"'
  }
  const time = typeof fields.transactionTime === 'string' ? Date.parse(fields.transactionTime) : NaN
  if (Number.isNaN(time)) errors.transactionTime = 'must be a valid date-time'
  else if (time > now) errors.transactionTime = 'must be a date in the past or in the present'
  return errors
}

/** True when a replayed request carries the same payload as the stored assessment. */
export function samePayload(request: RiskAssessmentRequest, stored: RiskAssessment): boolean {
  return (
    request.customerId === stored.customerId &&
    request.merchantId === stored.merchantId &&
    request.amount === stored.amount &&
    request.currency === stored.currency &&
    request.countryCode === stored.countryCode &&
    Date.parse(request.transactionTime) === Date.parse(stored.transactionTime)
  )
}
