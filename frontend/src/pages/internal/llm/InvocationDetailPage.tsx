import { ArrowLeft, ThumbsDown, ThumbsUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { isNotFound } from '@/api/errors'
import { useInvocation } from '@/api/hooks/useLlmConsole'
import type { InvocationDetail } from '@/api/types'
import { InvocationStatusChip } from '@/components/insights/InvocationStatusChip'
import { confidenceLabel, suggestionMeta } from '@/components/insights/insightMeta'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatDuration, formatUsd } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * One LLM call (RISK-129): the rendered prompt next to the raw response, the parsed output or
 * the validation errors, the assessment it was about, and what analysts said about it.
 */
export function InvocationDetailPage() {
  const { invocationId = '' } = useParams()
  const invocation = useInvocation(invocationId)

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link
        to="/internal/llm"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        LLM Console
      </Link>

      {invocation.isPending ? (
        <p role="status" className="mt-8 text-muted-foreground">
          Loading invocation…
        </p>
      ) : invocation.isError ? (
        isNotFound(invocation.error) ? (
          <h1 className="mt-8 text-3xl font-bold tracking-tight">Invocation not found</h1>
        ) : (
          <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
            <h1 className="font-semibold">The invocation could not be loaded.</h1>
            <p className="mt-1 text-sm text-muted-foreground">{invocation.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void invocation.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : (
        <Detail invocation={invocation.data} />
      )}
    </section>
  )
}

function Detail({ invocation: inv }: { invocation: InvocationDetail }) {
  return (
    <>
      <header className="mt-6 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">
          {inv.promptName} {inv.promptVersion}
        </h1>
        <InvocationStatusChip status={inv.status} />
      </header>

      <dl className="mt-6 grid gap-x-8 gap-y-3 rounded-2xl border p-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Meta label="Time">
          <time dateTime={inv.createdAt} title={`${formatDateTime(inv.createdAt, 'UTC')} UTC`}>
            {formatDateTime(inv.createdAt)}
          </time>
        </Meta>
        <Meta label="Model">
          <span className="font-mono text-xs">{inv.model}</span>
        </Meta>
        <Meta label="Latency">{inv.latencyMs === null ? '—' : formatDuration(inv.latencyMs)}</Meta>
        <Meta label="Tokens in / out">
          <span className="tabular-nums">
            {inv.inputTokens ?? '—'} / {inv.outputTokens ?? '—'}
          </span>
        </Meta>
        <Meta label="Estimated cost">
          {inv.estCostUsd === null ? 'Unknown' : formatUsd(inv.estCostUsd)}
        </Meta>
        <Meta label="Assessment">
          <Link
            to={`/product/assessments/${inv.assessmentId}`}
            className="font-mono text-xs break-all text-brand underline-offset-4 hover:underline"
          >
            {inv.assessmentId}
          </Link>
        </Meta>
        <Meta label="Invocation ID">
          <span className="font-mono text-xs break-all">{inv.invocationId}</span>
        </Meta>
      </dl>

      {inv.errorMessage && (
        <div
          role="note"
          className="mt-6 rounded-2xl border border-risk-high/40 bg-risk-high-surface p-4 text-sm"
        >
          <p className="font-semibold text-risk-high">Provider error</p>
          <p className="mt-1">{inv.errorMessage}</p>
          <p className="mt-1 text-muted-foreground">
            No insight was published; the assessment and its review were not affected.
          </p>
        </div>
      )}

      {inv.validationErrors.length > 0 && (
        <Panel title="Validation errors" className="mt-6 border-risk-medium/40">
          <p className="mb-2 text-sm text-muted-foreground">
            The response did not match the InsightOutput schema, so it was stored as invalid and
            never shown to analysts.
          </p>
          <ul className="grid gap-1 font-mono text-xs">
            {inv.validationErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Rendered prompt">
          <Code text={inv.renderedPrompt} empty="The prompt was not stored." />
        </Panel>
        <Panel title="Raw response">
          <Code text={inv.rawResponse} empty="No response: the provider call failed." />
        </Panel>
      </div>

      <Panel title="Parsed output" className="mt-6">
        {inv.parsedOutput ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Summary</dt>
            <dd>{inv.parsedOutput.summary}</dd>
            <dt className="text-muted-foreground">Suggestion</dt>
            <dd>{suggestionMeta[inv.parsedOutput.suggestedAction].label} (advisory)</dd>
            <dt className="text-muted-foreground">Confidence</dt>
            <dd>{confidenceLabel[inv.parsedOutput.confidence]}</dd>
            <dt className="text-muted-foreground">Key signals</dt>
            <dd>{inv.parsedOutput.keySignals.join(' · ')}</dd>
            <dt className="text-muted-foreground">Caveats</dt>
            <dd>{inv.parsedOutput.caveats.join(' · ') || '—'}</dd>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            No parsed output: only successful calls have one.
          </p>
        )}
      </Panel>

      <Panel title="Analyst feedback" className="mt-6">
        {inv.feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No feedback yet.</p>
        ) : (
          <ul className="grid gap-3 text-sm">
            {inv.feedback.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline gap-2">
                <Badge variant={item.rating === 'UP' ? 'risk-low' : 'risk-high'}>
                  {item.rating === 'UP' ? (
                    <ThumbsUp aria-hidden="true" />
                  ) : (
                    <ThumbsDown aria-hidden="true" />
                  )}
                  {item.rating === 'UP' ? 'Helpful' : 'Not helpful'}
                </Badge>
                <span>
                  {item.comment ?? <span className="text-muted-foreground">No comment</span>}
                </span>
                <span className="text-xs text-muted-foreground">
                  {item.userId} ·{' '}
                  <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  )
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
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
    <section aria-label={title} className={cn('min-w-0 rounded-2xl border p-6', className)}>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Code({ text, empty }: { text: string | null; empty: string }) {
  if (text === null) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    // Focusable, so keyboard users can scroll a long prompt sideways.
    <pre
      tabIndex={0}
      className="max-h-96 overflow-auto rounded-xl bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      {text}
    </pre>
  )
}
