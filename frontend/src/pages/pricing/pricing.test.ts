import { describe, expect, it } from 'vitest'
import { cheapestPlan, formatRate, monthlyCostCents, plans } from './pricing'

const plan = (id: string) => {
  const found = plans.find((p) => p.id === id)
  if (!found) throw new Error(id)
  return found
}

describe('demo pricing', () => {
  it('computes the monthly cost in whole cents', () => {
    // €10,000 over 200 payments on Starter: 1.5 % = €150 plus 200 × €0.25 = €50.
    expect(monthlyCostCents(plan('starter'), 1_000_000, 200)).toBe(20_000)
    // Growth: 1.2 % = €120, 200 × €0.20 = €40, plus €49 a month.
    expect(monthlyCostCents(plan('growth'), 1_000_000, 200)).toBe(20_900)
  })

  it('rounds the percentage fee to the nearest cent', () => {
    expect(monthlyCostCents(plan('starter'), 333, 0)).toBe(5)
  })

  it('has no price for Enterprise', () => {
    expect(monthlyCostCents(plan('enterprise'), 1_000_000, 200)).toBeNull()
    expect(formatRate(plan('enterprise'))).toBe('Custom')
  })

  it('recommends Growth once volume pays for the monthly fee', () => {
    expect(cheapestPlan(1_000_000, 200)).toBe('starter')
    expect(cheapestPlan(5_000_000, 1_000)).toBe('growth')
  })

  it('formats the published rates', () => {
    expect(formatRate(plan('starter'))).toBe('1.5% + €0.25')
    expect(formatRate(plan('growth'))).toBe('1.2% + €0.20')
  })
})
