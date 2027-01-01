import { useMemo, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { usePayments } from '@/api/hooks/usePayments'
import type { Payment } from '@/api/types'
import { PaymentStatusChip } from '@/components/payments/PaymentStatusChip'
import { PAYMENT_STATUSES, paymentStatusMeta } from '@/components/payments/paymentStatusMeta'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Button } from '@/components/ui/button'
import { formatCount, formatDateTime, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { parsePaymentSearch, toPaymentParams, type PaymentSearch } from './paymentSearch'

const fieldClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40'

/** Payments across merchants for analysts and ops (RISK-91), filtered on the server. */
export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = useMemo(() => parsePaymentSearch(searchParams), [searchParams])
  const query = usePayments(search)
  const navigate = (next: PaymentSearch) => setSearchParams(toPaymentParams(next))
  const rows = query.data?.content ?? []
  const totalPages = query.data?.page.totalPages ?? 0

  const onFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    navigate(
      parsePaymentSearch(
        new URLSearchParams({
          status: String(data.get('status') ?? ''),
          merchantId: String(data.get('merchantId') ?? ''),
          customerId: String(data.get('customerId') ?? ''),
        }),
      ),
    )
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Payments</h1>
      <p className="mt-2 text-muted-foreground">
        Every payment through the gateway, newest first, with the risk engine's score.
      </p>

      <form
        key={toPaymentParams(search).toString()}
        onSubmit={onFilter}
        className="mt-8 grid gap-3 rounded-2xl border p-4 sm:grid-cols-3 lg:grid-cols-[repeat(3,1fr)_auto] lg:items-end"
      >
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select name="status" defaultValue={search.status ?? ''} className={fieldClass}>
            <option value="">Any</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {paymentStatusMeta[status].label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Merchant
          <input
            name="merchantId"
            defaultValue={search.merchantId ?? ''}
            placeholder="merch-001"
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Customer
          <input
            name="customerId"
            defaultValue={search.customerId ?? ''}
            placeholder="cust-001"
            className={fieldClass}
          />
        </label>
        <div className="flex gap-2">
          <Button type="submit">Filter</Button>
          <Button type="button" variant="ghost" onClick={() => navigate({ page: 0 })}>
            Clear
          </Button>
        </div>
      </form>

      <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">
        {query.data &&
          `${formatCount(query.data.page.totalElements)} payment${query.data.page.totalElements === 1 ? '' : 's'}`}
      </p>

      {query.isPending ? (
        <p role="status" className="mt-4 text-muted-foreground">
          Loading payments…
        </p>
      ) : query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The payments could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-2xl border p-10 text-center text-muted-foreground">
          No payments match these filters.
        </p>
      ) : (
        <div
          className={cn(
            'mt-2 overflow-x-auto rounded-2xl border',
            query.isPlaceholderData && 'opacity-60',
          )}
          aria-busy={query.isFetching}
        >
          <PaymentTable rows={rows} />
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

function PaymentTable({ rows }: { rows: Payment[] }) {
  return (
    <table aria-label="Payments" className="w-full text-left text-sm">
      <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
        <tr>
          {['Payment', 'Created', 'Merchant', 'Customer', 'Amount', 'Status', 'Risk'].map((h) => (
            <th
              key={h}
              scope="col"
              className={cn(
                'px-4 py-3 font-semibold whitespace-nowrap',
                h === 'Amount' && 'text-right',
              )}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className="border-t">
            <td className="px-4 py-3">
              <Link
                to={`/product/payments/${p.id}`}
                className="font-mono text-xs font-medium text-brand underline-offset-4 hover:underline"
              >
                {p.id}
              </Link>
            </td>
            <td className="px-4 py-3 whitespace-nowrap">
              <time dateTime={p.createdAt} title={`${formatDateTime(p.createdAt, 'UTC')} UTC`}>
                {formatDateTime(p.createdAt)}
              </time>
            </td>
            <td className="px-4 py-3">{p.merchantId}</td>
            <td className="px-4 py-3">{p.customerId}</td>
            <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
              {formatMoney(p.amount, p.currency)}
            </td>
            <td className="px-4 py-3">
              <PaymentStatusChip status={p.status} />
            </td>
            <td className="px-4 py-3">
              {p.risk?.riskScore != null ? (
                <ScoreBadge score={p.risk.riskScore} />
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
