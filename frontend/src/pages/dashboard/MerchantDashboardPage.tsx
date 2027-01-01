import { CircleCheck, Hourglass, Receipt, RotateCcw } from 'lucide-react'
import { useMerchantPayments } from '@/api/hooks/useMerchant'
import { StatTile } from '@/components/charts/StatTile'
import { declineReasonLabel } from '@/components/payments/paymentStatusMeta'
import { Button } from '@/components/ui/button'
import { formatCount, formatPercent } from '@/lib/format'
import { summarise } from '@/pages/product/home/merchantSummary'

/**
 * Merchant dashboard (RISK-126): approval rate, declines by reason, holds and refunds over the
 * merchant's latest payments. Volume in money follows a merchant stats endpoint, because the UI
 * does not add up amounts.
 */
export function MerchantDashboardPage() {
  const payments = useMerchantPayments(true)

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-brand">Merchant dashboard</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Your payments</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        How your latest payments went: approvals, declines and refunds.
      </p>

      {payments.isPending ? (
        <p role="status" className="mt-8 text-muted-foreground">
          Loading your payments…
        </p>
      ) : payments.isError ? (
        <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">Your payments could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{payments.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void payments.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <Summary payments={payments.data.content} />
      )}
    </section>
  )
}

function Summary({ payments }: { payments: Parameters<typeof summarise>[0] }) {
  const s = summarise(payments)
  if (s.total === 0) {
    return (
      <p className="mt-8 rounded-2xl border p-10 text-center text-muted-foreground">
        No payments yet.
      </p>
    )
  }
  const most = Math.max(1, ...s.declinesByReason.map((d) => d.count))
  return (
    <>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={Receipt}
          label="Payments"
          value={formatCount(s.total)}
          detail="Latest, up to 100"
        />
        <StatTile
          icon={CircleCheck}
          label="Approval rate"
          value={s.approvalRate === null ? '—' : formatPercent(s.approvalRate)}
          detail={`${formatCount(s.approved)} approved`}
        />
        <StatTile
          icon={Hourglass}
          label="Held for review"
          value={formatCount(s.held)}
          detail="Waiting for an analyst"
        />
        <StatTile
          icon={RotateCcw}
          label="Refunded"
          value={formatCount(s.refunded)}
          detail="Fully or partly"
        />
      </dl>

      <section
        aria-label="Declines by reason"
        className="mt-6 rounded-2xl border bg-card p-6 shadow-xs"
      >
        <h2 className="text-lg font-semibold">Declines by reason</h2>
        {s.declinesByReason.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No declines.</p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Reason
                </th>
                <th scope="col" className="py-2 text-right font-semibold">
                  Payments
                </th>
              </tr>
            </thead>
            <tbody>
              {s.declinesByReason.map((d) => (
                <tr key={d.reason} className="border-t">
                  <th scope="row" className="py-2 pr-4 font-normal">
                    {declineReasonLabel[d.reason] ?? d.reason}
                    <span
                      aria-hidden="true"
                      className="mt-1 block h-1.5 rounded-full bg-risk-high-surface"
                    >
                      <span
                        className="block h-full rounded-full bg-risk-high-mark"
                        style={{ width: `${(d.count / most) * 100}%` }}
                      />
                    </span>
                  </th>
                  <td className="py-2 text-right align-top tabular-nums">{formatCount(d.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
