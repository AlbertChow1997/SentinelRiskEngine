// Demo pricing for a portfolio project. Fees are worked out in integer euro cents so the
// calculator never shows floating-point artefacts; nothing here is charged to anyone.

export interface Plan {
  id: 'starter' | 'growth' | 'enterprise'
  name: string
  summary: string
  /** Percentage fee in basis points (1 bp = 0.01 %). Null for custom pricing. */
  rateBps: number | null
  /** Fixed fee per payment, in cents. Null for custom pricing. */
  fixedCents: number | null
  /** Monthly platform fee, in cents. */
  monthlyCents: number
  features: string[]
}

export const plans: readonly Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    summary: 'For side projects and first integrations.',
    rateBps: 150,
    fixedCents: 25,
    monthlyCents: 0,
    features: ['Rules and ML risk scoring', 'Payment and refund API', 'Email support'],
  },
  {
    id: 'growth',
    name: 'Growth',
    summary: 'For teams with steady volume and a review queue.',
    rateBps: 120,
    fixedCents: 20,
    monthlyCents: 4900,
    features: ['Everything in Starter', 'Analyst review queue', 'Advisory AI case summaries'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    summary: 'For high volume, custom rules and dedicated support.',
    rateBps: null,
    fixedCents: null,
    monthlyCents: 0,
    features: ['Everything in Growth', 'Custom rules and thresholds', 'Named support engineer'],
  },
]

/** Estimated monthly cost in cents, or null when the plan is priced on request. */
export function monthlyCostCents(plan: Plan, volumeCents: number, payments: number): number | null {
  if (plan.rateBps === null || plan.fixedCents === null) return null
  const percentage = Math.round((volumeCents * plan.rateBps) / 10_000)
  return percentage + plan.fixedCents * payments + plan.monthlyCents
}

/** The cheapest plan with published pricing for the given volume. */
export function cheapestPlan(volumeCents: number, payments: number): Plan['id'] {
  let best: { id: Plan['id']; cost: number } | null = null
  for (const plan of plans) {
    const cost = monthlyCostCents(plan, volumeCents, payments)
    if (cost !== null && (best === null || cost < best.cost)) best = { id: plan.id, cost }
  }
  return best?.id ?? 'starter'
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100)
}

export function formatRate(plan: Plan): string {
  if (plan.rateBps === null || plan.fixedCents === null) return 'Custom'
  return `${(plan.rateBps / 100).toFixed(1)}% + ${formatCents(plan.fixedCents)}`
}
