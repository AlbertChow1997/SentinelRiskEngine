import type { Scenario } from './scenarios'
import type { Decision, ScoreResult } from './scoring'

export const decisionLabel: Record<Decision, string> = {
  APPROVE: 'Approved',
  REVIEW: 'Held for review',
  DECLINE: 'Declined',
}

/** Plain-language outcome announced when a scenario finishes. */
export function outcomeText(scenario: Scenario, result: ScoreResult): string {
  if (scenario.review) return `${decisionLabel[scenario.review.decision]} after analyst review.`
  if (result.decision === 'REVIEW') return 'Held for analyst review.'
  return `${decisionLabel[result.decision]} automatically.`
}
