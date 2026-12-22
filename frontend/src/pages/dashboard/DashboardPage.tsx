import { Activity, ArrowRight, Ban, Gauge, Inbox, Unplug } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { HIGH_RISK_SCORE, useHighRiskCases, useStatsSummary } from '@/api/hooks/useStats'
import type { StatsSummary } from '@/api/types'
import { StatTile } from '@/components/charts/StatTile'
import { DecisionBars } from '@/components/risk/DecisionBars'
import { DecisionChip } from '@/components/risk/DecisionChip'
import { toneClass } from '@/components/risk/riskStyles'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { ScoreHistogram } from '@/components/risk/ScoreHistogram'
import { scoreBand, scoreBandLabel } from '@/components/risk/scoreBand'
import { Button } from '@/components/ui/button'
import { formatCount, formatDateTime, formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DEFAULT_RANGE, parseRange, rangeLabel, STATS_RANGES, type StatsWindow } from './statsRange'

/**
 * Analyst dashboard (RISK-36): how the risk engine decided in a period, to judge whether the
 * rules need tuning. The merchant variant and role switching follow with login (RISK-126).
 */
export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const range = parseRange(searchParams.get('range'))
  const stats = useStatsSummary(range)
  const period = stats.data ? { from: stats.data.from, to: stats.data.to } : undefined

  return (
    <div className="relative isolate">
      {/* A soft wash of the brand lavender and sky, as on the homepage, behind the header and KPIs. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 -z-10 h-112 bg-gradient-to-br from-accent via-background to-hero-accent/50 mask-b-from-40%"
      />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-brand">Analyst dashboard</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Risk analytics</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          How the risk engine decided in the selected period. Use it to see whether the rules need
          tuning.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
          <fieldset className="inline-flex gap-1 rounded-full border bg-card p-1 shadow-xs">
            <legend className="sr-only">Time range</legend>
            {STATS_RANGES.map((option) => (
              <label
                key={option}
                className="inline-flex h-8 cursor-pointer items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground has-[:checked]:bg-brand has-[:checked]:text-brand-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40"
              >
                <input
                  type="radio"
                  name="range"
                  value={option}
                  checked={range === option}
                  onChange={() =>
                    setSearchParams(option === DEFAULT_RANGE ? {} : { range: option })
                  }
                  className="sr-only"
                />
                {rangeLabel[option]}
              </label>
            ))}
          </fieldset>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {period && (
              <>
                <time dateTime={period.from} title={`${formatDateTime(period.from, 'UTC')} UTC`}>
                  {formatDateTime(period.from)}
                </time>{' '}
                –{' '}
                <time dateTime={period.to} title={`${formatDateTime(period.to, 'UTC')} UTC`}>
                  {formatDateTime(period.to)}
                </time>
              </>
            )}
          </p>
        </div>

        {stats.isPending ? (
          <p role="status" className="mt-8 text-muted-foreground">
            Loading analytics…
          </p>
        ) : stats.isError ? (
          <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
            <p className="font-semibold">The analytics could not be loaded.</p>
            <p className="mt-1 text-sm text-muted-foreground">{stats.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void stats.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          // While another range loads, the previous figures stay in place, dimmed.
          <div className={cn('transition-opacity', stats.isPlaceholderData && 'opacity-60')}>
            <Kpis summary={stats.data} />
            {stats.data.totalAssessments === 0 ? (
              <p className="mt-6 rounded-2xl border p-10 text-center text-muted-foreground">
                No assessments in this period.
              </p>
            ) : (
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <Card title="Decisions">
                  <DecisionBars decisions={stats.data.decisions} />
                </Card>
                <Card title="Risk score distribution">
                  <ScoreHistogram buckets={stats.data.scoreHistogram} />
                </Card>
              </div>
            )}
            {period && <HighRiskCases period={period} />}
          </div>
        )}
      </section>
    </div>
  )
}

function Kpis({ summary }: { summary: StatsSummary }) {
  const total = summary.totalAssessments
  const share = (count: number) => (total === 0 ? '—' : formatPercent(count / total))
  const average = total === 0 ? null : summary.averageRiskScore

  return (
    <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <StatTile
        icon={Activity}
        label="Assessments"
        value={formatCount(total)}
        detail="Payments scored"
      />
      <StatTile
        icon={Ban}
        label="Decline rate"
        value={share(summary.decisions.DECLINE)}
        detail={`${formatCount(summary.decisions.DECLINE)} declined`}
      />
      <StatTile
        icon={Inbox}
        label="Pending review"
        value={formatCount(summary.pendingReview)}
        detail={
          <Link to="/product/review" className="text-brand underline-offset-4 hover:underline">
            Open the review queue
          </Link>
        }
      />
      <StatTile
        icon={Gauge}
        label="Average risk score"
        value={
          average === null
            ? '—'
            : new Intl.NumberFormat('en-IE', { maximumFractionDigits: 1 }).format(average)
        }
        visual={average === null ? undefined : <ScoreMeter score={average} />}
        detail={average === null ? undefined : `${scoreBandLabel[scoreBand(average)]} band`}
      />
      <StatTile
        icon={Unplug}
        label="Rules only"
        value={formatCount(summary.degradedCount)}
        detail={`${share(summary.degradedCount)} scored without ML`}
      />
    </dl>
  )
}

/** Where a score sits on 0–100: the band's colour on a lighter track of the same band. */
function ScoreMeter({ score }: { score: number }) {
  const tone = toneClass[scoreBand(score)]
  return (
    <div data-meter className={cn('h-1.5 overflow-hidden rounded-full', tone.track)}>
      <div className={cn('h-full rounded-full', tone.mark)} style={{ width: `${score}%` }} />
    </div>
  )
}

function Card({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <section
      aria-label={title}
      className={cn('rounded-2xl border bg-card p-6 shadow-xs', className)}
    >
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function HighRiskCases({ period }: { period: StatsWindow }) {
  const cases = useHighRiskCases(period)
  const items = cases.data?.content ?? []

  return (
    <Card title="Latest high-risk cases" className="mt-6">
      {cases.isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : cases.isError ? (
        <p className="text-sm text-muted-foreground">The high-risk cases could not be loaded.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No assessment scored {HIGH_RISK_SCORE} or more in this period.
        </p>
      ) : (
        <ul className="divide-y">
          {items.map((a) => (
            <li
              key={a.assessmentId}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm first:pt-0"
            >
              <Link
                to={`/product/assessments/${a.assessmentId}`}
                className="font-mono font-medium text-brand underline-offset-4 hover:underline"
              >
                {a.transactionId}
              </Link>
              <span className="tabular-nums">{formatMoney(a.amount, a.currency)}</span>
              <ScoreBadge score={a.riskScore} />
              <DecisionChip decision={a.decision} />
              <time
                dateTime={a.assessedAt}
                title={`${formatDateTime(a.assessedAt, 'UTC')} UTC`}
                className="text-muted-foreground sm:ml-auto"
              >
                {formatDateTime(a.assessedAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
      <Link
        to={`/product/assessments?minScore=${HIGH_RISK_SCORE}`}
        className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
      >
        All assessments scored {HIGH_RISK_SCORE} or more
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  )
}
