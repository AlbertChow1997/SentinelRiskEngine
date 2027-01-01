import { Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useInsight, useInsightFeedback } from '@/api/hooks/useInsight'
import type { Insight } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { COMMENT_MAX_LENGTH, confidenceLabel, suggestionMeta } from './insightMeta'

interface InsightPanelProps {
  assessmentId: string
  /** A short version for the review dialog: summary and suggestion only, no feedback. */
  compact?: boolean
  className?: string
}

/**
 * The LLM's case summary for an analyst (RISK-128). Always labelled AI-generated and advisory:
 * it never approves or declines anything, and the page works the same when it is missing.
 */
export function InsightPanel({ assessmentId, compact = false, className }: InsightPanelProps) {
  const insight = useInsight(assessmentId)
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'rounded-2xl border border-brand/25 bg-gradient-to-br from-accent/60 to-background',
        compact ? 'p-4' : 'p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles aria-hidden="true" className="size-4 text-brand" />
        <h2 id={headingId} className={cn('font-semibold', compact ? 'text-sm' : 'text-lg')}>
          AI case summary
        </h2>
        <Badge variant="brand">AI-generated, advisory</Badge>
      </div>

      {insight.isPending ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Loading the AI summary…
        </p>
      ) : insight.isError ? (
        <div className="mt-3 text-sm">
          <p className="text-muted-foreground">
            The AI summary is unavailable right now. The assessment and the review work as normal.
          </p>
          {!compact && (
            <Button
              className="mt-3"
              size="sm"
              variant="outline"
              onClick={() => void insight.refetch()}
            >
              Try again
            </Button>
          )}
        </div>
      ) : insight.data === null ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No AI summary for this case. Summaries are written for held payments and a sample of the
          others; decisions never depend on them.
        </p>
      ) : (
        <InsightBody insight={insight.data} compact={compact} />
      )}
    </section>
  )
}

export function InsightBody({ insight, compact }: { insight: Insight; compact: boolean }) {
  const { label, icon: Icon, variant } = suggestionMeta[insight.suggestedAction]
  return (
    <div className={cn('grid text-sm', compact ? 'mt-2 gap-2' : 'mt-4 gap-4')}>
      <p className={compact ? '' : 'text-base leading-relaxed'}>{insight.summary}</p>

      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">Suggestion</dt>
          <dd>
            <Badge variant={variant}>
              <Icon aria-hidden="true" />
              {label}
            </Badge>
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">Model confidence</dt>
          <dd title="The model's own estimate, not a calibrated probability">
            {confidenceLabel[insight.confidence]}
          </dd>
        </div>
      </dl>

      {!compact && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="font-medium">Key signals</h3>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {insight.keySignals.map((signal) => (
                  <li key={signal}>{signal}</li>
                ))}
              </ul>
            </div>
            {insight.caveats.length > 0 && (
              <div>
                <h3 className="font-medium">Caveats</h3>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {insight.caveats.map((caveat) => (
                    <li key={caveat}>{caveat}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            {insight.model} · {insight.promptName} {insight.promptVersion} · generated{' '}
            <time
              dateTime={insight.generatedAt}
              title={`${formatDateTime(insight.generatedAt, 'UTC')} UTC`}
            >
              {formatDateTime(insight.generatedAt)}
            </time>
            . You make the decision; this summary can be wrong.
          </p>

          <InsightFeedback invocationId={insight.invocationId} />
        </>
      )}
    </div>
  )
}

type Rating = 'UP' | 'DOWN'

/**
 * Thumbs up or down, shown as chosen at once (optimistic) and rolled back if the save fails.
 * An optional comment is sent as a second record, as the contract allows.
 */
export function InsightFeedback({ invocationId }: { invocationId: string }) {
  const feedback = useInsightFeedback(invocationId)
  const [rating, setRating] = useState<Rating | null>(null)
  const [comment, setComment] = useState('')
  const [commentSent, setCommentSent] = useState(false)
  const commentId = useId()

  const rate = (next: Rating) => {
    if (rating === next || feedback.isPending) return
    const previous = rating
    setRating(next)
    setCommentSent(false)
    feedback.mutate({ rating: next }, { onError: () => setRating(previous) })
  }

  const sendComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = comment.trim()
    if (!rating || !trimmed) return
    feedback.mutate(
      { rating, comment: trimmed },
      {
        onSuccess: () => {
          setComment('')
          setCommentSent(true)
        },
      },
    )
  }

  return (
    <div className="grid gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <p id={`${commentId}-question`} className="mr-1 font-medium">
          Was this summary helpful?
        </p>
        <div role="group" aria-labelledby={`${commentId}-question`} className="flex gap-2">
          <Button
            size="sm"
            variant={rating === 'UP' ? 'brand' : 'outline'}
            aria-pressed={rating === 'UP'}
            onClick={() => rate('UP')}
          >
            <ThumbsUp aria-hidden="true" className="size-4" />
            Helpful
          </Button>
          <Button
            size="sm"
            variant={rating === 'DOWN' ? 'brand' : 'outline'}
            aria-pressed={rating === 'DOWN'}
            onClick={() => rate('DOWN')}
          >
            <ThumbsDown aria-hidden="true" className="size-4" />
            Not helpful
          </Button>
        </div>
      </div>

      <p aria-live="polite" className="text-xs text-muted-foreground">
        {feedback.isError
          ? `Your feedback was not saved: ${feedback.error.message}`
          : commentSent
            ? 'Thanks, your comment was recorded.'
            : rating
              ? 'Thanks, your rating was recorded. It does not change the decision.'
              : ''}
      </p>

      {rating && (
        <form onSubmit={sendComment} className="grid gap-2">
          <label htmlFor={commentId} className="text-sm font-medium">
            Tell us why <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={commentId}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={COMMENT_MAX_LENGTH}
            rows={2}
            aria-describedby={`${commentId}-hint`}
            className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          />
          <p id={`${commentId}-hint`} className="text-xs text-muted-foreground">
            No customer names, emails or card details. {comment.length} / {COMMENT_MAX_LENGTH}
          </p>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="w-fit"
            disabled={!comment.trim() || feedback.isPending}
          >
            Send comment
          </Button>
        </form>
      )}
    </div>
  )
}
