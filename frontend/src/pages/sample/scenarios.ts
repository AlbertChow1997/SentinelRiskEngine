// Bundled mock dataset for /sample (DESIGN.md §8.8.2). Everything here is fictional: merchant names,
// pseudonymous IDs and card tokens are made up, and no card numbers or personal data appear.
// Field names follow the Risk Engine and LLM Insights contracts so the demo reads like the product.
import type { Decision, SampleRuleHit } from './scoring'

export interface SampleMlFactor {
  feature: string
  description: string
  /** Positive increases risk, negative decreases it. */
  contribution: number
}

export interface SampleInsight {
  summary: string
  keySignals: string[]
  suggestedAction: 'APPROVE' | 'DECLINE' | 'NEEDS_MORE_INFO'
  confidence: 'LOW' | 'MEDIUM' | 'HIGH'
  caveats: string[]
}

export interface SampleReview {
  decision: Exclude<Decision, 'REVIEW'>
  reviewer: string
  note: string
}

export interface Scenario {
  id: string
  title: string
  blurb: string
  payment: {
    transactionId: string
    customerId: string
    merchantName: string
    amount: number
    currency: string
    countryCode: string
    cardToken: string
  }
  ruleHits: SampleRuleHit[]
  ml: { score: number; modelVersion: string; factors: SampleMlFactor[] }
  /** Null when the LLM step did not run for this assessment (approvals are only sampled). */
  insight: SampleInsight | null
  review?: SampleReview
}

const modelVersion = 'hgb-1.0.0'

export const scenarios: readonly Scenario[] = [
  {
    id: 'normal',
    title: 'Normal payment',
    blurb: 'A regular customer buys a coffee subscription in their usual country.',
    payment: {
      transactionId: 'tx-demo-1001',
      customerId: 'cust-demo-017',
      merchantName: 'Harbour Coffee',
      amount: 42.5,
      currency: 'EUR',
      countryCode: 'IE',
      cardToken: 'tok_demo_visa',
    },
    ruleHits: [],
    ml: {
      score: 8,
      modelVersion,
      factors: [
        {
          feature: 'amountToAvgRatio',
          description: 'Amount is close to the 30-day average',
          contribution: -0.21,
        },
        {
          feature: 'customerAgeDays',
          description: 'Customer has paid this merchant for 14 months',
          contribution: -0.12,
        },
      ],
    },
    insight: null,
  },
  {
    id: 'high-amount',
    title: 'High amount',
    blurb: 'EUR 7,500 from a customer who usually spends about EUR 50, paid from another country.',
    payment: {
      transactionId: 'tx-demo-1002',
      customerId: 'cust-demo-042',
      merchantName: 'Volt Electronics',
      amount: 7500,
      currency: 'EUR',
      countryCode: 'PT',
      cardToken: 'tok_demo_mastercard',
    },
    ruleHits: [
      {
        code: 'AMOUNT_ABOVE_THRESHOLD',
        description: 'Amount 7,500.00 EUR is above the 5,000.00 threshold',
        scoreImpact: 40,
        hardDecline: false,
      },
      {
        code: 'COUNTRY_MISMATCH',
        description: 'Payment country PT differs from the usual country IE',
        scoreImpact: 20,
        hardDecline: false,
      },
    ],
    ml: {
      score: 91,
      modelVersion,
      factors: [
        {
          feature: 'amountToAvgRatio',
          description: 'Amount is 150x the customer 30-day average',
          contribution: 0.58,
        },
        {
          feature: 'newCountry',
          description: 'First payment from this country',
          contribution: 0.19,
        },
      ],
    },
    insight: {
      summary:
        'The amount is far above anything this customer has paid before and comes from a new country. Both the rules and the model rate it as high risk.',
      keySignals: ['Amount is 150x the 30-day average', 'First payment from PT'],
      suggestedAction: 'DECLINE',
      confidence: 'HIGH',
      caveats: ['Sampled for quality monitoring; the decision was already final.'],
    },
  },
  {
    id: 'blocklisted',
    title: 'Blocklisted customer',
    blurb: 'A customer on the blocklist tries a small payment. One rule is enough to decline.',
    payment: {
      transactionId: 'tx-demo-1003',
      customerId: 'cust-demo-666',
      merchantName: 'Northwind Books',
      amount: 19.99,
      currency: 'EUR',
      countryCode: 'IE',
      cardToken: 'tok_demo_visa',
    },
    ruleHits: [
      {
        code: 'BLOCKLISTED_CUSTOMER',
        description: 'Customer cust-demo-666 is on the blocklist',
        scoreImpact: 100,
        hardDecline: true,
      },
    ],
    ml: {
      score: 34,
      modelVersion,
      factors: [
        {
          feature: 'amountToAvgRatio',
          description: 'Amount is typical for this customer',
          contribution: -0.08,
        },
        {
          feature: 'chargebackHistory',
          description: 'Two earlier chargebacks',
          contribution: 0.27,
        },
      ],
    },
    insight: {
      summary:
        'The customer is on the blocklist, which declines the payment regardless of the score. The model alone would have rated it medium-low risk.',
      keySignals: ['Customer is blocklisted', 'Two earlier chargebacks'],
      suggestedAction: 'DECLINE',
      confidence: 'HIGH',
      caveats: ['The model score did not affect this decision.'],
    },
  },
  {
    id: 'burst',
    title: 'Burst of payments',
    blurb: 'The sixth payment in ten minutes from the same customer.',
    payment: {
      transactionId: 'tx-demo-1004',
      customerId: 'cust-demo-208',
      merchantName: 'Pixel Games Store',
      amount: 25,
      currency: 'EUR',
      countryCode: 'IE',
      cardToken: 'tok_demo_visa',
    },
    ruleHits: [
      {
        code: 'VELOCITY_1H',
        description: '6 payments in the last hour (limit 5)',
        scoreImpact: 35,
        hardDecline: false,
      },
    ],
    ml: {
      score: 58,
      modelVersion,
      factors: [
        { feature: 'txnCount1h', description: '6 payments in the last hour', contribution: 0.34 },
        {
          feature: 'merchantCategory',
          description: 'Digital goods are resold more often',
          contribution: 0.11,
        },
      ],
    },
    insight: {
      summary:
        'Six small payments in ten minutes can be card testing, but the amounts are normal for digital goods. An analyst should check whether the customer usually buys in bursts.',
      keySignals: ['6 payments in the last hour', 'Digital goods merchant'],
      suggestedAction: 'NEEDS_MORE_INFO',
      confidence: 'MEDIUM',
      caveats: ['Purchase history beyond 30 days was not available.'],
    },
  },
  {
    id: 'review-approve',
    title: 'Review, then approve',
    blurb: 'A held payment from abroad. The analyst reads the evidence and approves it.',
    payment: {
      transactionId: 'tx-demo-1005',
      customerId: 'cust-demo-131',
      merchantName: 'Cliffside Hotels',
      amount: 1200,
      currency: 'EUR',
      countryCode: 'ES',
      cardToken: 'tok_demo_amex',
    },
    ruleHits: [
      {
        code: 'COUNTRY_MISMATCH',
        description: 'Payment country ES differs from the usual country IE',
        scoreImpact: 20,
        hardDecline: false,
      },
    ],
    ml: {
      score: 66,
      modelVersion,
      factors: [
        {
          feature: 'amountToAvgRatio',
          description: 'Amount is 9x the customer 30-day average',
          contribution: 0.31,
        },
        {
          feature: 'merchantCategory',
          description: 'Travel merchants see larger one-off payments',
          contribution: -0.06,
        },
      ],
    },
    insight: {
      summary:
        'A larger-than-usual hotel payment from Spain. Travel bookings often come from abroad, and nothing else looks unusual for this customer.',
      keySignals: ['Payment country differs from the usual one', 'Amount is 9x the 30-day average'],
      suggestedAction: 'APPROVE',
      confidence: 'MEDIUM',
      caveats: ['The model does not know whether the customer is travelling.'],
    },
    review: {
      decision: 'APPROVE',
      reviewer: 'analyst-demo',
      note: 'Hotel booking matches earlier travel bookings. Approved.',
    },
  },
]

export type StageId = 'gateway' | 'rules' | 'ml' | 'insight' | 'decision' | 'review'

export const stageTitles: Record<StageId, string> = {
  gateway: 'Payment gateway',
  rules: 'Risk rules',
  ml: 'ML score',
  insight: 'AI summary',
  decision: 'Decision',
  review: 'Analyst review',
}

/** The pipeline steps a scenario plays through, in order. */
export function stagesFor(scenario: Scenario): StageId[] {
  const stages: StageId[] = ['gateway', 'rules', 'ml', 'insight', 'decision']
  if (scenario.review) stages.push('review')
  return stages
}

/** Looks up a scenario by ID, falling back to the first one. */
export function findScenario(id: string): Scenario {
  const found = scenarios.find((s) => s.id === id) ?? scenarios[0]
  if (!found) throw new Error('The sample dataset has no scenarios')
  return found
}
