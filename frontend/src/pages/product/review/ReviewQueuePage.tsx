import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAssessments } from '@/api/hooks/useAssessments'
import type { RiskAssessment } from '@/api/types'
import { ReviewActions } from '@/components/risk/ReviewActions'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { AssessmentSearch } from '../assessments/assessmentSearch'

function queueSearch(params: URLSearchParams): AssessmentSearch {
  const page = Number(params.get('page'))
  return {
    page: Number.isInteger(page) && page > 0 ? page - 1 : 0,
    // Oldest first: the case that has waited longest is decided first (DESIGN.md §8.2).
    sort: { field: 'assessedAt', descending: false },
    status: 'PENDING_REVIEW',
  }
}

/** Review queue (RISK-35): every REVIEW case waiting for an analyst, oldest first. */
export function ReviewQueuePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = queueSearch(searchParams)
  const query = useAssessments(search)
  const [announcement, setAnnouncement] = useState('')

  const goTo = (page: number) => setSearchParams(page > 0 ? { page: String(page + 1) } : {})
  const pageInfo = query.data?.page
  const cases = query.data?.content ?? []
  const totalPages = pageInfo?.totalPages ?? 0

  const onReviewed = (reviewed: RiskAssessment) => {
    const verb = reviewed.review?.decision === 'DECLINE' ? 'declined' : 'approved'
    setAnnouncement(`Transaction ${reviewed.transactionId} ${verb}.`)
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Review queue</h1>
      <p className="mt-2 text-muted-foreground">
        Payments the engine held for a human decision, oldest first.
      </p>

      <p className="mt-6 text-sm text-muted-foreground">
        {query.isPending
          ? 'Loading the queue…'
          : pageInfo
            ? `${pageInfo.totalElements} ${pageInfo.totalElements === 1 ? 'case' : 'cases'} waiting`
            : ''}
      </p>
      <p role="status" aria-live="polite" className="mt-1 text-sm font-medium">
        {announcement}
      </p>

      {query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The review queue could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.isSuccess && cases.length === 0 ? (
        <div className="mt-4 rounded-2xl border p-10 text-center">
          <p className="font-semibold">
            {search.page > 0 ? 'No cases on this page.' : 'The queue is empty.'}
          </p>
          {search.page > 0 ? (
            <Button className="mt-4" variant="outline" onClick={() => goTo(0)}>
              Back to the first page
            </Button>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Every held payment is decided.</p>
          )}
        </div>
      ) : (
        <ol
          className={cn('mt-4 grid gap-4', query.isPlaceholderData && 'opacity-60')}
          aria-busy={query.isFetching}
          aria-label="Cases waiting for review"
        >
          {cases.map((a) => (
            <li key={a.assessmentId}>
              <article
                aria-labelledby={`case-${a.assessmentId}`}
                className="grid gap-4 rounded-2xl border p-5 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="grid gap-2">
                  <h2 id={`case-${a.assessmentId}`} className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/product/assessments/${a.assessmentId}`}
                      className="font-semibold text-brand underline-offset-4 hover:underline"
                    >
                      {a.transactionId}
                    </Link>
                    <span className="tabular-nums">{formatMoney(a.amount, a.currency)}</span>
                    <ScoreBadge score={a.riskScore} />
                    {a.degraded && <Badge variant="outline">Rules only</Badge>}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Customer {a.customerId} · {a.countryCode} · held since{' '}
                    <time
                      dateTime={a.assessedAt}
                      title={`${formatDateTime(a.assessedAt, 'UTC')} UTC`}
                    >
                      {formatDateTime(a.assessedAt)}
                    </time>
                  </p>
                  {a.ruleHits.length > 0 && (
                    <ul aria-label="Rules that fired" className="flex flex-wrap gap-1">
                      {a.ruleHits.map((hit) => (
                        <li key={hit.code}>
                          <Badge variant="secondary" title={hit.description}>
                            {hit.code}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <ReviewActions assessment={a} onReviewed={onReviewed} />
              </article>
            </li>
          ))}
        </ol>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-4">
          <Button
            variant="outline"
            size="sm"
            disabled={search.page === 0}
            onClick={() => goTo(search.page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {search.page + 1} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={search.page + 1 >= totalPages}
            onClick={() => goTo(search.page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </section>
  )
}
