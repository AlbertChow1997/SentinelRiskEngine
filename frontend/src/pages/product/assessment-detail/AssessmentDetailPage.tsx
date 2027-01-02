import { ArrowLeft, Ban, CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { isNotFound } from '@/api/errors'
import { useAssessment, useAuditEvents } from '@/api/hooks/useAssessment'
import type { AuditEvent, MlFactor, RiskAssessment, RuleHit } from '@/api/types'
import { DecisionChip } from '@/components/risk/DecisionChip'
import { InsightPanel } from '@/components/insights/InsightPanel'
import { ReviewActions } from '@/components/risk/ReviewActions'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { statusLabel } from '../assessments/assessmentColumns'

/** Assessment detail (RISK-34): why the engine decided what it decided, and what happened since. */
export function AssessmentDetailPage() {
  const { assessmentId = '' } = useParams()
  const assessment = useAssessment(assessmentId)

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link
        to="/product/assessments"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All assessments
      </Link>

      {assessment.isPending ? (
        <p className="mt-8 text-muted-foreground" role="status">
          Loading assessment…
        </p>
      ) : assessment.isError ? (
        isNotFound(assessment.error) ? (
          <div className="mt-8">
            <h1 className="text-3xl font-bold tracking-tight">Assessment not found</h1>
            <p className="mt-2 text-muted-foreground">
              It may belong to another merchant, or the link is wrong.
            </p>
          </div>
        ) : (
          <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
            <h1 className="font-semibold">The assessment could not be loaded.</h1>
            <p className="mt-1 text-sm text-muted-foreground">{assessment.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void assessment.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : (
        <AssessmentDetail assessment={assessment.data} />
      )}
    </section>
  )
}

function AssessmentDetail({ assessment: a }: { assessment: RiskAssessment }) {
  const hardDecline = a.ruleHits.some((hit) => hit.hardDecline)

  return (
    <>
      <header className="mt-6 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Transaction {a.transactionId}</h1>
        <DecisionChip decision={a.decision} />
        <Badge variant="outline">{statusLabel[a.status]}</Badge>
      </header>

      {a.degraded && (
        <div className="mt-6 flex gap-3 rounded-2xl border border-risk-medium/40 bg-risk-medium-surface p-4 text-sm">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-risk-medium" />
          <p>
            <strong>Degraded assessment.</strong> The ML scorer was unavailable, so this decision
            used the rules only.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel title="Transaction">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <Field label="Amount">
              <span className="tabular-nums">{formatMoney(a.amount, a.currency)}</span>
            </Field>
            <Field label="Customer">{a.customerId}</Field>
            <Field label="Merchant">{a.merchantId}</Field>
            <Field label="Country">{a.countryCode}</Field>
            <Field label="Transaction time">
              <DateTime iso={a.transactionTime} />
            </Field>
            <Field label="Assessed">
              <DateTime iso={a.assessedAt} />
            </Field>
            <Field label="Payment status">{a.paymentStatus ?? 'Not reported'}</Field>
            <Field label="Assessment ID">
              <span className="font-mono text-xs break-all">{a.assessmentId}</span>
            </Field>
          </dl>
        </Panel>

        <Panel title="Score breakdown">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3 text-sm">
            <Field label="Final score">
              <ScoreBadge score={a.riskScore} />
            </Field>
            <Field label="Rule score">
              <span className="tabular-nums">{a.ruleScore}</span>
            </Field>
            <Field label="ML score">
              {a.mlScore == null ? (
                'Unavailable'
              ) : (
                <span className="tabular-nums">
                  {a.mlScore}
                  {a.modelVersion && (
                    <span className="ml-2 text-muted-foreground">model {a.modelVersion}</span>
                  )}
                </span>
              )}
            </Field>
          </dl>
          {hardDecline && (
            <p className="mt-4 flex gap-2 text-sm">
              <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-risk-high" />A
              hard-decline rule fired, so the payment was declined whatever the score.
            </p>
          )}
        </Panel>
      </div>

      <InsightPanel assessmentId={a.assessmentId} className="mt-6" />

      <Panel title="Rule hits" className="mt-6">
        <RuleHits hits={a.ruleHits} />
      </Panel>

      <Panel title="ML factors" className="mt-6">
        <MlFactors factors={a.mlFactors} degraded={a.degraded} />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Review">
          <ReviewSummary assessment={a} />
        </Panel>
        <Panel title="Audit trail">
          <AuditTrail assessmentId={a.assessmentId} />
        </Panel>
      </div>
    </>
  )
}

function Panel({
  title,
  className,
  children,
}: {
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={title} className={cn('rounded-2xl border p-6', className)}>
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

function DateTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={`${formatDateTime(iso, 'UTC')} UTC`}>
      {formatDateTime(iso)}
    </time>
  )
}

function RuleHits({ hits }: { hits: RuleHit[] }) {
  if (hits.length === 0) return <p className="text-sm text-muted-foreground">No rules fired.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Rule
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Why it fired
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Score impact
            </th>
          </tr>
        </thead>
        <tbody>
          {hits.map((hit) => (
            <tr key={hit.code} className="border-t">
              <td className="py-3 pr-4 align-top">
                <span className="font-mono text-xs">{hit.code}</span>
                {hit.hardDecline && (
                  <Badge variant="risk-high" className="ml-2">
                    Hard decline
                  </Badge>
                )}
              </td>
              <td className="py-3 pr-4">{hit.description}</td>
              <td className="py-3 text-right tabular-nums">+{hit.scoreImpact}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MlFactors({ factors, degraded }: { factors: MlFactor[]; degraded: boolean }) {
  if (factors.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {degraded ? 'No ML factors: the ML scorer was unavailable.' : 'No ML factors reported.'}
      </p>
    )
  }
  const sorted = [...factors].sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution))
  return (
    <ul className="grid gap-3 text-sm">
      {sorted.map((factor) => {
        const raises = factor.contribution > 0
        return (
          <li key={factor.feature} className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              {factor.description}{' '}
              <span className="font-mono text-xs text-muted-foreground">({factor.feature})</span>
            </span>
            <Badge variant={raises ? 'risk-high' : 'risk-low'}>
              {raises ? 'Raises risk' : 'Lowers risk'} {raises ? '+' : '−'}
              {Math.abs(factor.contribution).toFixed(2)}
            </Badge>
          </li>
        )
      })}
    </ul>
  )
}

function ReviewSummary({ assessment: a }: { assessment: RiskAssessment }) {
  if (a.review) {
    return (
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2 text-sm">
        <Field label="Final decision">
          <DecisionChip decision={a.review.decision} />
        </Field>
        <Field label="Reviewer">{a.review.reviewer}</Field>
        <Field label="Reviewed">
          <DateTime iso={a.review.reviewedAt} />
        </Field>
        <Field label="Note">{a.review.note || '—'}</Field>
      </dl>
    )
  }
  if (a.status === 'PENDING_REVIEW') {
    return (
      <div className="grid gap-4 text-sm">
        <p>
          Waiting for an analyst. It is also in the{' '}
          <Link to="/product/review" className="text-brand underline-offset-4 hover:underline">
            review queue
          </Link>
          .
        </p>
        <ReviewActions assessment={a} />
      </div>
    )
  }
  return (
    <p className="text-sm text-muted-foreground">
      Decided automatically; no analyst review was needed.
    </p>
  )
}

const eventLabel: Record<AuditEvent['eventType'], string> = {
  ASSESSED: 'Assessed',
  IDEMPOTENT_REPLAY: 'Repeated request answered from the stored result',
  REVIEWED: 'Reviewed',
}

function AuditTrail({ assessmentId }: { assessmentId: string }) {
  const events = useAuditEvents(assessmentId)
  if (events.isPending) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (events.isError) {
    return <p className="text-sm text-muted-foreground">The audit trail could not be loaded.</p>
  }
  return (
    <ol className="grid gap-4 border-l pl-4 text-sm">
      {events.data.map((event) => (
        <li key={event.id}>
          <p className="font-medium">{eventLabel[event.eventType]}</p>
          <p className="text-muted-foreground">
            <DateTime iso={event.createdAt} /> · by {event.actor}
          </p>
        </li>
      ))}
    </ol>
  )
}
