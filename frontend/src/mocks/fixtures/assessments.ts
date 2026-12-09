import type { AuditEvent, MlFactor, RiskAssessment, RiskDecision, RuleHit } from '@/api/types'

// About 50 fictional assessments for building and testing the analyst pages before the
// backend runs. Generated from a fixed seed, so every run (and every test) sees the same data.
// IDs are pseudonymous and there are no card numbers anywhere (CLAUDE.md golden rule 4).

export const FIXTURE_COUNT = 50
export const FIXTURES_NOW = '2026-11-27T12:00:00Z'

// Score model from DESIGN.md §4.4, as the risk engine applies it.
export const REVIEW_AT = 40
export const DECLINE_AT = 70

function seededRandom(seed: number): () => number {
  // mulberry32: tiny, fast and good enough for fixture data.
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const amountRule: RuleHit = {
  code: 'AMOUNT_ABOVE_THRESHOLD',
  description: 'Amount is above the 5,000.00 threshold',
  scoreImpact: 40,
  hardDecline: false,
}

const ruleCatalogue: RuleHit[] = [
  amountRule,
  {
    code: 'HIGH_RISK_COUNTRY',
    description: 'Country is on the high-risk list',
    scoreImpact: 30,
    hardDecline: false,
  },
  {
    code: 'VELOCITY_1H',
    description: '5 or more earlier payments from this customer in the last hour',
    scoreImpact: 35,
    hardDecline: false,
  },
  {
    code: 'NEW_CUSTOMER',
    description: 'First payment from this customer',
    scoreImpact: 10,
    hardDecline: false,
  },
]

const blocklistHit: RuleHit = {
  code: 'BLOCKLISTED_CUSTOMER',
  description: 'Customer is on the blocklist',
  scoreImpact: 100,
  hardDecline: true,
}

const factorCatalogue: Omit<MlFactor, 'contribution'>[] = [
  { feature: 'amountToAvgRatio', description: 'Amount compared with the 30-day average' },
  { feature: 'txCount1h', description: 'Payments from this customer in the last hour' },
  { feature: 'countryChanged', description: 'Country differs from the usual one' },
  { feature: 'customerAgeDays', description: 'Days since the customer first paid' },
]

const countries = ['IE', 'DE', 'FR', 'NL', 'ES', 'PT', 'NG', 'BR']
const currencies = ['EUR', 'EUR', 'EUR', 'GBP', 'USD']
const reviewers = ['analyst-01', 'analyst-02']

function uuid(random: () => number): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16)).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`
}

export function decide(riskScore: number): RiskDecision {
  if (riskScore >= DECLINE_AT) return 'DECLINE'
  if (riskScore >= REVIEW_AT) return 'REVIEW'
  return 'APPROVE'
}

function buildAssessment(index: number, random: () => number, anchor: number): RiskAssessment {
  const ruleHits = ruleCatalogue.filter(() => random() < 0.22)
  if (index % 17 === 5) ruleHits.unshift(blocklistHit)
  const ruleScore = Math.min(
    100,
    ruleHits.reduce((sum, hit) => sum + hit.scoreImpact, 0),
  )
  const degraded = index % 12 === 7
  const mlScore = degraded ? null : Math.round(Math.min(99, ruleScore * 0.6 + random() * 45))
  const hardDecline = ruleHits.some((hit) => hit.hardDecline)
  const riskScore = hardDecline
    ? 100
    : mlScore === null
      ? ruleScore
      : Math.round(0.5 * ruleScore + 0.5 * mlScore)
  const decision = hardDecline ? 'DECLINE' : decide(riskScore)

  const assessedAt = new Date(anchor - index * 37 * 60_000)
  const reviewed = decision === 'REVIEW' && index % 2 === 0
  const reviewDecision = random() < 0.5 ? 'APPROVE' : 'DECLINE'
  const country = countries[Math.floor(random() * countries.length)] ?? 'IE'

  return {
    assessmentId: uuid(random),
    transactionId: `tx-${String(1000 + index)}`,
    customerId: `cust-${String(1 + Math.floor(random() * 20)).padStart(3, '0')}`,
    merchantId: `merch-${String(1 + (index % 3)).padStart(3, '0')}`,
    amount: Math.round((ruleHits.includes(amountRule) ? 5000 : 5) * (1 + random() * 3) * 100) / 100,
    currency: currencies[index % currencies.length] ?? 'EUR',
    countryCode: country,
    transactionTime: new Date(assessedAt.getTime() - 1_000).toISOString(),
    decision,
    finalDecision: decision === 'REVIEW' ? (reviewed ? reviewDecision : null) : decision,
    status: decision === 'REVIEW' ? (reviewed ? 'REVIEWED' : 'PENDING_REVIEW') : 'AUTO_DECIDED',
    riskScore,
    ruleScore,
    mlScore,
    modelVersion: degraded ? null : 'hgb-1.0.0',
    degraded,
    reasons: [
      ...ruleHits.map((hit) => hit.code),
      ...(degraded
        ? ['ML_UNAVAILABLE']
        : mlScore !== null && mlScore >= DECLINE_AT
          ? ['ML_HIGH_RISK']
          : []),
    ],
    ruleHits,
    mlFactors: degraded
      ? []
      : factorCatalogue.slice(0, 3).map((factor) => ({
          ...factor,
          contribution: Math.round((random() - 0.3) * 100) / 100,
        })),
    review: reviewed
      ? {
          decision: reviewDecision,
          reviewer: reviewers[index % reviewers.length] ?? 'analyst-01',
          note: 'Checked the customer history.',
          // Never after the anchor, so mock mode shows no review from the future.
          reviewedAt: new Date(Math.min(assessedAt.getTime() + 20 * 60_000, anchor)).toISOString(),
        }
      : null,
    assessedAt: assessedAt.toISOString(),
    paymentStatus: null,
    fraudConfirmed: false,
  }
}

/**
 * A fresh, independent copy of the fixture set, so handlers can mutate it per test. The newest
 * assessment is at `anchor` and the rest go back 37 minutes each (about 31 hours in all). Tests
 * keep the fixed default; mock mode in the browser anchors them at the current time, so the
 * dashboard's "last 24 hours" window has data.
 */
export function createAssessmentFixtures(anchor: string = FIXTURES_NOW): RiskAssessment[] {
  const random = seededRandom(20261127)
  const anchorMs = Date.parse(anchor)
  return Array.from({ length: FIXTURE_COUNT }, (_, index) =>
    buildAssessment(index, random, anchorMs),
  )
}

/** The audit trail the risk engine would have written for one assessment. */
export function auditEventsFor(assessment: RiskAssessment): AuditEvent[] {
  const events: AuditEvent[] = [
    {
      id: 1,
      eventType: 'ASSESSED',
      actor: 'system',
      details: { decision: assessment.decision, riskScore: assessment.riskScore },
      createdAt: assessment.assessedAt,
    },
  ]
  if (assessment.review) {
    events.push({
      id: 2,
      eventType: 'REVIEWED',
      actor: assessment.review.reviewer,
      details: { decision: assessment.review.decision },
      createdAt: assessment.review.reviewedAt,
    })
  }
  return events
}
