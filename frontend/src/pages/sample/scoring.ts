// Client-side copy of the scoring model in DESIGN.md §4.4, used only by the /sample demo so that
// every mock scenario's decision is computed the same way the Risk Engine would compute it.
// The Risk Engine remains the source of truth; these thresholds mirror `risk.scoring.*`.

export type Decision = 'APPROVE' | 'REVIEW' | 'DECLINE'

/** Display model for a matched rule; mirrors the fields of `RuleHit` in the Risk Engine contract. */
export interface SampleRuleHit {
  code: string
  description: string
  scoreImpact: number
  hardDecline: boolean
}

export interface ScoringConfig {
  ruleWeight: number
  mlWeight: number
  reviewThreshold: number
  declineThreshold: number
  escalationThreshold: number
}

export const scoring: ScoringConfig = {
  ruleWeight: 0.5,
  mlWeight: 0.5,
  reviewThreshold: 40,
  declineThreshold: 70,
  escalationThreshold: 80,
}

export interface ScoreResult {
  ruleScore: number
  mlScore: number | null
  riskScore: number
  decision: Decision
  hardDecline: boolean
  /** True when an APPROVE was raised to REVIEW because one signal was very strong. */
  escalated: boolean
  /** True when the ML score was unavailable and the decision came from rules only. */
  degraded: boolean
}

export function scoreAssessment(
  ruleHits: readonly SampleRuleHit[],
  mlScore: number | null,
  config: ScoringConfig = scoring,
): ScoreResult {
  const ruleScore = Math.min(
    100,
    ruleHits.reduce((sum, hit) => sum + hit.scoreImpact, 0),
  )
  const hardDecline = ruleHits.some((hit) => hit.hardDecline)
  const degraded = mlScore === null

  let riskScore: number
  if (hardDecline) riskScore = 100
  else if (mlScore === null) riskScore = ruleScore
  else riskScore = Math.round(config.ruleWeight * ruleScore + config.mlWeight * mlScore)

  let decision: Decision
  if (hardDecline || riskScore >= config.declineThreshold) decision = 'DECLINE'
  else if (riskScore >= config.reviewThreshold) decision = 'REVIEW'
  else decision = 'APPROVE'

  const escalated =
    decision === 'APPROVE' &&
    (ruleScore >= config.escalationThreshold || (mlScore ?? 0) >= config.escalationThreshold)
  if (escalated) decision = 'REVIEW'

  return { ruleScore, mlScore, riskScore, decision, hardDecline, escalated, degraded }
}

/** One-line explanation of how the score was combined, shown in the decision step. */
export function explainScore(result: ScoreResult): string {
  if (result.hardDecline) return 'A hard-decline rule matched, so the risk score is 100.'
  if (result.mlScore === null) {
    return `ML score unavailable, so the decision uses the rule score alone: ${result.ruleScore}.`
  }
  const combined = `round(0.5 × ${result.ruleScore} + 0.5 × ${result.mlScore}) = ${result.riskScore}`
  return result.escalated
    ? `${combined}, escalated to review because one signal is ${scoring.escalationThreshold} or higher.`
    : combined
}
