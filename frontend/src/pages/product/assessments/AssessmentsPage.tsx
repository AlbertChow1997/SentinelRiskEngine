import { useTable, type SortingState } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { useMemo, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { useAssessments } from '@/api/hooks/useAssessments'
import type { RiskAssessment } from '@/api/types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { assessmentColumns, assessmentTableFeatures, statusLabel } from './assessmentColumns'
import {
  DECISIONS,
  DEFAULT_SORT,
  PAGE_SIZE,
  parseAssessmentSearch,
  SORT_FIELDS,
  STATUSES,
  toSearchParams,
  type AssessmentSearch,
  type SortField,
} from './assessmentSearch'

const sortLabel: Record<SortField, string> = {
  assessedAt: 'time assessed',
  riskScore: 'risk score',
  amount: 'amount',
}

const emptyRows: RiskAssessment[] = []
const fieldClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40'

/** Assessment list (RISK-33): server-side paging, filtering and sorting, all kept in the URL. */
export function AssessmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = useMemo(() => parseAssessmentSearch(searchParams), [searchParams])
  const query = useAssessments(search)

  const navigate = (next: AssessmentSearch) => setSearchParams(toSearchParams(next))

  const sorting: SortingState = [{ id: search.sort.field, desc: search.sort.descending }]
  const table = useTable({
    features: assessmentTableFeatures,
    columns: assessmentColumns,
    data: query.data?.content ?? emptyRows,
    getRowId: (row) => row.assessmentId,
    manualSorting: true,
    enableSortingRemoval: false,
    sortDescFirst: true,
    state: { sorting },
    onSortingChange: (updater) => {
      const [next] = typeof updater === 'function' ? updater(sorting) : updater
      const field = SORT_FIELDS.find((f) => f === next?.id)
      navigate({
        ...search,
        page: 0,
        sort: field && next ? { field, descending: next.desc } : DEFAULT_SORT,
      })
    },
  })

  const onFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const filters = new URLSearchParams()
    for (const key of ['decision', 'status', 'customerId', 'minScore']) {
      const value = form.get(key)
      if (typeof value === 'string' && value.trim() !== '') filters.set(key, value.trim())
    }
    navigate({ ...parseAssessmentSearch(filters), sort: search.sort, page: 0 })
  }

  const pageInfo = query.data?.page
  const totalPages = pageInfo?.totalPages ?? 0
  const rows = table.getRowModel().rows
  const firstRow = pageInfo ? pageInfo.number * PAGE_SIZE + 1 : 0

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Risk assessments</h1>
      <p className="mt-2 text-muted-foreground">
        Every payment the risk engine has scored. Filter, sort and open one to see why it was
        decided.
      </p>

      <form
        role="search"
        aria-label="Filter assessments"
        onSubmit={onFilter}
        // Remount when the URL changes (Back button, Clear) so the fields show the active filters.
        key={searchParams.toString()}
        className="mt-8 grid gap-4 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,1fr)_auto]"
      >
        <label className="grid gap-1 text-sm font-medium">
          Decision
          <select name="decision" defaultValue={search.decision ?? ''} className={fieldClass}>
            <option value="">Any decision</option>
            {DECISIONS.map((d) => (
              <option key={d} value={d}>
                {d.charAt(0) + d.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select name="status" defaultValue={search.status ?? ''} className={fieldClass}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Minimum risk score
          <input
            name="minScore"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            defaultValue={search.minScore ?? ''}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Customer ID
          <input
            name="customerId"
            type="text"
            autoComplete="off"
            spellCheck={false}
            defaultValue={search.customerId ?? ''}
            className={fieldClass}
          />
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit">Apply</Button>
          <Button type="button" variant="ghost" onClick={() => setSearchParams({})}>
            Clear
          </Button>
        </div>
      </form>

      <p aria-live="polite" className="mt-6 text-sm text-muted-foreground">
        {query.isPending
          ? 'Loading assessments…'
          : pageInfo && pageInfo.totalElements > 0
            ? `Showing ${firstRow}–${firstRow + rows.length - 1} of ${pageInfo.totalElements} assessments`
            : ''}
      </p>

      {query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The assessments could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-2 overflow-x-auto rounded-2xl border">
          <table
            className={cn('w-full text-left text-sm', query.isPlaceholderData && 'opacity-60')}
            aria-busy={query.isFetching}
          >
            <caption className="sr-only">
              Risk assessments, sorted by {sortLabel[search.sort.field]}{' '}
              {search.sort.descending ? 'descending' : 'ascending'}
            </caption>
            <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted()
                    const SortIcon =
                      sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className="px-4 py-3 font-semibold"
                        aria-sort={
                          sorted === 'asc'
                            ? 'ascending'
                            : sorted === 'desc'
                              ? 'descending'
                              : undefined
                        }
                      >
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 uppercase hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                          >
                            <table.FlexRender header={header} />
                            <SortIcon aria-hidden="true" className="size-3.5" />
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 align-middle">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
              {query.isSuccess && rows.length === 0 && (
                <tr>
                  <td colSpan={assessmentColumns.length} className="px-4 py-12 text-center">
                    <p className="font-semibold">No assessments match these filters.</p>
                    <p className="mt-1 text-muted-foreground">
                      Try removing a filter or lowering the minimum score.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
    </section>
  )
}
