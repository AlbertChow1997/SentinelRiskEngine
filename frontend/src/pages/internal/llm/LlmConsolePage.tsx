import {
  Activity,
  CircleDollarSign,
  FileWarning,
  Gauge,
  ThumbsUp,
  TriangleAlert,
} from 'lucide-react'
import { useMemo, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useInvocations, useLlmStats } from '@/api/hooks/useLlmConsole'
import type { InvocationStats, InvocationSummary } from '@/api/types'
import { StatTile } from '@/components/charts/StatTile'
import { InvocationStatusChip } from '@/components/insights/InvocationStatusChip'
import { invocationStatusMeta } from '@/components/insights/insightMeta'
import { Button } from '@/components/ui/button'
import { formatCount, formatDateTime, formatDuration, formatPercent, formatUsd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { rangeLabel, STATS_RANGES } from '@/pages/dashboard/statsRange'
import {
  INVOCATION_PAGE_SIZE,
  INVOCATION_STATUSES,
  parseInvocationSearch,
  toInvocationParams,
  type InvocationSearch,
} from './invocationSearch'

const fieldClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40'

const ratio = (value: number | null) => (value === null ? '—' : formatPercent(value))
const duration = (value: number | null) => (value === null ? '—' : formatDuration(value))

/**
 * LLM Console (RISK-129, root CLAUDE.md §4.2): how the insight step behaves (volume, failures,
 * latency, tokens, cost, analyst feedback) and every call behind it. Developer and admin only;
 * the route guard follows with login (RISK-124) and the API enforces the role.
 */
export function LlmConsolePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = useMemo(() => parseInvocationSearch(searchParams), [searchParams])
  const stats = useLlmStats(search.range)
  const navigate = (next: InvocationSearch) => setSearchParams(toInvocationParams(next))

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-brand">Internal · developers</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">LLM Console</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Every call the insight step made to the language model: whether the output passed
        validation, how long it took and what it cost. The model is advisory only; nothing here
        changes a payment or a risk decision.
      </p>

      <fieldset className="mt-8 inline-flex gap-1 rounded-full border bg-card p-1 shadow-xs">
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
              checked={search.range === option}
              onChange={() => navigate({ ...search, range: option, page: 0 })}
              className="sr-only"
            />
            {rangeLabel[option]}
          </label>
        ))}
      </fieldset>

      {stats.isPending ? (
        <p role="status" className="mt-8 text-muted-foreground">
          Loading LLM metrics…
        </p>
      ) : stats.isError ? (
        <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The LLM metrics could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{stats.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void stats.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className={cn('transition-opacity', stats.isPlaceholderData && 'opacity-60')}>
          <Overview stats={stats.data} />
          {stats.data.totalCalls > 0 && <Breakdowns stats={stats.data} />}
        </div>
      )}

      <Invocations search={search} navigate={navigate} />
    </section>
  )
}

function Overview({ stats }: { stats: InvocationStats }) {
  const { SUCCESS, INVALID_OUTPUT, ERROR } = stats.statusCounts
  const ratings = stats.feedback.up + stats.feedback.down
  return (
    <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatTile
        icon={Activity}
        label="Calls"
        value={formatCount(stats.totalCalls)}
        detail={`${formatCount(SUCCESS)} succeeded`}
      />
      <StatTile
        icon={FileWarning}
        label="Invalid output rate"
        value={ratio(stats.invalidOutputRate)}
        detail={`${formatCount(INVALID_OUTPUT)} failed schema validation`}
      />
      <StatTile
        icon={TriangleAlert}
        label="Error rate"
        value={ratio(stats.errorRate)}
        detail={`${formatCount(ERROR)} timed out or failed`}
      />
      <StatTile
        icon={Gauge}
        label="Latency p50 / p95"
        value={`${duration(stats.latencyMs.p50)} / ${duration(stats.latencyMs.p95)}`}
        detail="Including retries"
      />
      <StatTile
        icon={CircleDollarSign}
        label="Estimated cost"
        value={formatUsd(stats.estCostUsd)}
        detail={`${formatCount(stats.inputTokens)} in · ${formatCount(stats.outputTokens)} out tokens`}
      />
      <StatTile
        icon={ThumbsUp}
        label="Analyst feedback"
        value={ratio(stats.feedback.positiveRatio)}
        detail={
          ratings === 0
            ? 'No ratings yet'
            : `${formatCount(stats.feedback.up)} helpful · ${formatCount(stats.feedback.down)} not helpful`
        }
      />
    </dl>
  )
}

const dimensionTitle = {
  DAY: 'Calls per day (UTC)',
  MODEL: 'By model',
  PROMPT: 'By prompt version',
}

function Breakdowns({ stats }: { stats: InvocationStats }) {
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      {(['DAY', 'MODEL', 'PROMPT'] as const).map((dimension) => {
        const rows = stats.breakdowns.filter((b) => b.dimension === dimension)
        const most = Math.max(1, ...rows.map((b) => b.calls))
        return (
          <Card key={dimension} title={dimensionTitle[dimension]}>
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground uppercase">
                <tr>
                  <th scope="col" className="py-1 pr-2 font-semibold">
                    {dimension === 'DAY' ? 'Day' : dimension === 'MODEL' ? 'Model' : 'Prompt'}
                  </th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">
                    Calls
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className="border-t">
                    <th scope="row" className="py-2 pr-2 align-top font-normal">
                      <span className="font-mono text-xs break-all">{row.key}</span>
                      {/* A meter for scanning; the number beside it carries the value. */}
                      <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-accent">
                        <span
                          className="block h-full rounded-full bg-brand/70"
                          style={{ width: `${(row.calls / most) * 100}%` }}
                        />
                      </span>
                    </th>
                    <td className="py-2 pr-2 text-right align-top tabular-nums">
                      {formatCount(row.calls)}
                    </td>
                    <td className="py-2 text-right align-top tabular-nums">
                      {formatUsd(row.estCostUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      })}
    </div>
  )
}

function Invocations({
  search,
  navigate,
}: {
  search: InvocationSearch
  navigate: (next: InvocationSearch) => void
}) {
  const query = useInvocations(search)
  const rows = query.data?.content ?? []
  const totalPages = query.data?.totalPages ?? 0

  const onFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '').trim() || undefined
    const next = parseInvocationSearch(
      toInvocationParams({
        range: search.range,
        page: 0,
        status: INVOCATION_STATUSES.find((s) => s === data.get('status')),
        model: text('model'),
        promptVersion: text('promptVersion'),
        assessmentId: text('assessmentId'),
      }),
    )
    navigate(next)
  }

  return (
    <section aria-labelledby="invocations-heading" className="mt-10">
      <h2 id="invocations-heading" className="text-xl font-semibold">
        Invocations
      </h2>

      {/* key: the form resets to the URL's values when they change (Back button, links). */}
      <form
        key={toInvocationParams(search).toString()}
        onSubmit={onFilter}
        className="mt-4 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,1fr)_auto] lg:items-end"
      >
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select name="status" defaultValue={search.status ?? ''} className={fieldClass}>
            <option value="">Any</option>
            {INVOCATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {invocationStatusMeta[status].label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Model
          <input name="model" defaultValue={search.model ?? ''} className={fieldClass} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Prompt version
          <input
            name="promptVersion"
            defaultValue={search.promptVersion ?? ''}
            placeholder="v2"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Assessment ID
          <input
            name="assessmentId"
            defaultValue={search.assessmentId ?? ''}
            className={fieldClass}
          />
        </label>
        <div className="flex gap-2">
          <Button type="submit">Filter</Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate({ range: search.range, page: 0 })}
          >
            Clear
          </Button>
        </div>
      </form>

      <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">
        {query.data &&
          `${formatCount(query.data.totalElements)} invocation${query.data.totalElements === 1 ? '' : 's'} · ${rangeLabel[search.range].toLowerCase()}`}
      </p>

      {query.isPending ? (
        <p role="status" className="mt-4 text-muted-foreground">
          Loading invocations…
        </p>
      ) : query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The invocations could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-2xl border p-10 text-center text-muted-foreground">
          No invocations match these filters.
        </p>
      ) : (
        <div
          className={cn(
            'mt-2 overflow-x-auto rounded-2xl border',
            query.isPlaceholderData && 'opacity-60',
          )}
          aria-busy={query.isFetching}
        >
          <InvocationTable rows={rows} />
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-4">
          <Button
            variant="outline"
            size="sm"
            disabled={search.page === 0}
            onClick={() => navigate({ ...search, page: search.page - 1 })}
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
            onClick={() => navigate({ ...search, page: search.page + 1 })}
          >
            Next
          </Button>
        </nav>
      )}
      <p className="sr-only">{INVOCATION_PAGE_SIZE} invocations per page.</p>
    </section>
  )
}

const headers = ['Time', 'Status', 'Model', 'Prompt', 'Latency', 'Tokens in / out', 'Cost']

function InvocationTable({ rows }: { rows: InvocationSummary[] }) {
  return (
    <table aria-labelledby="invocations-heading" className="w-full text-left text-sm">
      <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
        <tr>
          {headers.map((header) => (
            <th
              key={header}
              scope="col"
              className={cn(
                'px-4 py-3 font-semibold whitespace-nowrap',
                ['Latency', 'Tokens in / out', 'Cost'].includes(header) && 'text-right',
              )}
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.invocationId} className="border-t">
            <td className="px-4 py-3 whitespace-nowrap">
              <Link
                to={`/internal/llm/invocations/${row.invocationId}`}
                className="font-medium text-brand underline-offset-4 hover:underline"
              >
                <time
                  dateTime={row.createdAt}
                  title={`${formatDateTime(row.createdAt, 'UTC')} UTC`}
                >
                  {formatDateTime(row.createdAt)}
                </time>
                <span className="sr-only"> · open invocation</span>
              </Link>
            </td>
            <td className="px-4 py-3">
              <InvocationStatusChip status={row.status} />
            </td>
            <td className="px-4 py-3 font-mono text-xs">{row.model}</td>
            <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
              {row.promptName} {row.promptVersion}
            </td>
            <td className="px-4 py-3 text-right tabular-nums">{duration(row.latencyMs)}</td>
            <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
              {row.inputTokens ?? '—'} / {row.outputTokens ?? '—'}
            </td>
            <td className="px-4 py-3 text-right tabular-nums">
              {row.estCostUsd === null ? '—' : formatUsd(row.estCostUsd)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border bg-card p-5 shadow-xs">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  )
}
