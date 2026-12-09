import { Sparkles } from 'lucide-react'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { formatMoney } from '@/pages/home/decisionFeed'
import type { Scenario, StageId } from './scenarios'
import { decisionLabel } from './outcome'
import { explainScore, type ScoreResult } from './scoring'

interface StageDetailsProps {
  stage: StageId
  scenario: Scenario
  result: ScoreResult
}

const decisionVariant = {
  APPROVE: 'risk-low',
  REVIEW: 'risk-medium',
  DECLINE: 'risk-high',
} as const

const actionLabel = {
  APPROVE: 'Approve',
  DECLINE: 'Decline',
  NEEDS_MORE_INFO: 'Needs more information',
} as const

/** The output of one pipeline stage, shown once the player has reached it. */
export function StageDetails({ stage, scenario, result }: StageDetailsProps) {
  const { payment } = scenario

  switch (stage) {
    case 'gateway':
      return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Amount</dt>
          <dd className="font-medium tabular-nums">
            {formatMoney(payment.amount, payment.currency)}
          </dd>
          <dt className="text-muted-foreground">Merchant</dt>
          <dd>{payment.merchantName}</dd>
          <dt className="text-muted-foreground">Country</dt>
          <dd>{payment.countryCode}</dd>
          <dt className="text-muted-foreground">Card</dt>
          <dd>
            <code>{payment.cardToken}</code> (test token, no card number)
          </dd>
          <dt className="text-muted-foreground">Next</dt>
          <dd>Idempotency key checked; risk check requested synchronously.</dd>
        </dl>
      )

    case 'rules':
      return scenario.ruleHits.length === 0 ? (
        <p className="text-sm">No rule matched. Rule score: 0.</p>
      ) : (
        <div className="space-y-2 text-sm">
          <ul className="space-y-1">
            {scenario.ruleHits.map((hit) => (
              <li key={hit.code}>
                <code className="font-semibold">{hit.code}</code> +{hit.scoreImpact}
                {hit.hardDecline && <strong> (hard decline)</strong>}
                <span className="block text-muted-foreground">{hit.description}</span>
              </li>
            ))}
          </ul>
          <p>Rule score: {result.ruleScore}.</p>
        </div>
      )

    case 'ml':
      return (
        <div className="space-y-2 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            Model <code>{scenario.ml.modelVersion}</code> scored
            <ScoreBadge score={scenario.ml.score} />
          </p>
          <ul className="space-y-1">
            {scenario.ml.factors.map((factor) => (
              <li key={factor.feature}>
                {factor.description}{' '}
                <span className="text-muted-foreground">
                  ({factor.contribution > 0 ? 'raises' : 'lowers'} risk)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )

    case 'insight':
      return scenario.insight === null ? (
        <p className="text-sm">
          Not generated. Approvals are only sampled for quality monitoring, and this one was not
          sampled. The payment does not wait for this step.
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          <Badge variant="brand">
            <Sparkles aria-hidden="true" />
            AI-generated, advisory
          </Badge>
          <p>{scenario.insight.summary}</p>
          <p>
            Suggestion: <strong>{actionLabel[scenario.insight.suggestedAction]}</strong>, confidence{' '}
            {scenario.insight.confidence.toLowerCase()}.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {scenario.insight.caveats.map((caveat) => (
              <li key={caveat}>{caveat}</li>
            ))}
          </ul>
          <p className="text-muted-foreground">The AI summary never changes the decision.</p>
        </div>
      )

    case 'decision':
      return (
        <div className="space-y-2 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <Badge variant={decisionVariant[result.decision]}>
              {decisionLabel[result.decision]}
            </Badge>
            <ScoreBadge score={result.riskScore} />
          </p>
          <p className="text-muted-foreground">{explainScore(result)}</p>
        </div>
      )

    case 'review':
      return scenario.review ? (
        <div className="space-y-2 text-sm">
          <p>
            <Badge variant={decisionVariant[scenario.review.decision]}>
              {decisionLabel[scenario.review.decision]} by {scenario.review.reviewer}
            </Badge>
          </p>
          <p className="text-muted-foreground">“{scenario.review.note}”</p>
        </div>
      ) : null
  }
}
