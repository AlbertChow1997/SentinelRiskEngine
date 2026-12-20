import { describe, expect, it } from 'vitest'
import { findScenario, scenarios, stagesFor } from './scenarios'
import { scoreAssessment } from './scoring'

describe('sample scenarios', () => {
  it('covers the five scenarios from DESIGN.md with unique IDs', () => {
    expect(scenarios.map((s) => s.id)).toEqual([
      'normal',
      'high-amount',
      'blocklisted',
      'burst',
      'review-approve',
    ])
  })

  it.each([
    ['normal', 'APPROVE'],
    ['high-amount', 'DECLINE'],
    ['blocklisted', 'DECLINE'],
    ['burst', 'REVIEW'],
    ['review-approve', 'REVIEW'],
  ])('%s is decided %s by the scoring model', (id, decision) => {
    const scenario = findScenario(id)
    expect(scoreAssessment(scenario.ruleHits, scenario.ml.score).decision).toBe(decision)
  })

  it('generates an AI summary for every held payment, as the LLM step does', () => {
    for (const scenario of scenarios) {
      const { decision } = scoreAssessment(scenario.ruleHits, scenario.ml.score)
      if (decision === 'REVIEW') expect(scenario.insight).not.toBeNull()
    }
  })

  it('adds the analyst step only to the review scenario', () => {
    expect(stagesFor(findScenario('review-approve'))).toEqual([
      'gateway',
      'rules',
      'ml',
      'insight',
      'decision',
      'review',
    ])
    expect(stagesFor(findScenario('normal'))).toHaveLength(5)
  })

  it('contains no card numbers', () => {
    expect(JSON.stringify(scenarios)).not.toMatch(/\d{12,19}/)
  })

  it('falls back to the first scenario for an unknown ID', () => {
    expect(findScenario('missing').id).toBe('normal')
  })
})
