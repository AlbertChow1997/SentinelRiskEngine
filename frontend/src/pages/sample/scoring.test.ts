import { describe, expect, it } from 'vitest'
import { explainScore, scoreAssessment, scoring, type SampleRuleHit } from './scoring'

const hit = (scoreImpact: number, hardDecline = false): SampleRuleHit => ({
  code: `RULE_${scoreImpact}`,
  description: 'test rule',
  scoreImpact,
  hardDecline,
})

describe('scoreAssessment (DESIGN.md §4.4)', () => {
  it('approves below the review threshold', () => {
    expect(scoreAssessment([], 8)).toMatchObject({ riskScore: 4, decision: 'APPROVE' })
  })

  it('reviews from 40 and declines from 70', () => {
    expect(scoreAssessment([hit(40)], 40).decision).toBe('REVIEW')
    expect(scoreAssessment([hit(40)], 39)).toMatchObject({ riskScore: 40, decision: 'REVIEW' })
    expect(scoreAssessment([hit(60)], 80)).toMatchObject({ riskScore: 70, decision: 'DECLINE' })
  })

  it('caps the rule score at 100', () => {
    expect(scoreAssessment([hit(60), hit(70)], 0).ruleScore).toBe(100)
  })

  it('declines with score 100 when a hard-decline rule matches', () => {
    expect(scoreAssessment([hit(100, true)], 5)).toMatchObject({
      riskScore: 100,
      decision: 'DECLINE',
      hardDecline: true,
    })
  })

  it('escalates an approval to review when one signal is 80 or more', () => {
    // With the default 0.5/0.5 weights a signal of 80 already reaches 40, so escalation only
    // shows with other weights, such as the rules-dominant option in DESIGN.md Q3.
    const rulesDominant = { ...scoring, ruleWeight: 0.6, mlWeight: 0.4 }
    expect(scoreAssessment([], 85, rulesDominant)).toMatchObject({
      riskScore: 34,
      decision: 'REVIEW',
      escalated: true,
    })
    expect(scoreAssessment([], 79, rulesDominant)).toMatchObject({
      decision: 'APPROVE',
      escalated: false,
    })
  })

  it('uses the rule score alone when the ML score is unavailable', () => {
    expect(scoreAssessment([hit(35)], null)).toMatchObject({
      riskScore: 35,
      decision: 'APPROVE',
      degraded: true,
    })
  })

  it('explains how the score was combined', () => {
    expect(explainScore(scoreAssessment([hit(20)], 66))).toBe('round(0.5 × 20 + 0.5 × 66) = 43')
    expect(explainScore(scoreAssessment([hit(100, true)], 5))).toMatch(/hard-decline/)
    expect(explainScore(scoreAssessment([], null))).toMatch(/rule score alone/)
  })
})
