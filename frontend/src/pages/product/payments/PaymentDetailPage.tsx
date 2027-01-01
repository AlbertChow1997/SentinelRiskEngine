import { ArrowLeft, ArrowRight, CircleCheck, CircleX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { isNotFound } from '@/api/errors'
import { usePaymentDetail } from '@/api/hooks/usePayments'
import type { PaymentDetail } from '@/api/types'
import { PaymentStatusChip } from '@/components/payments/PaymentStatusChip'
import { declineReasonLabel, paymentStatusMeta } from '@/components/payments/paymentStatusMeta'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { groupJournals } from './ledger'

const accountLabel: Record<string, string> = {
  ACQUIRER_RECEIVABLE: 'Acquirer receivable',
  MERCHANT_PAYABLE: 'Merchant payable',
  FEE_REVENUE: 'Fee revenue',
}

/** One payment for ops (RISK-92): status timeline, refunds, ledger and the risk assessment. */
export function PaymentDetailPage() {
  const { paymentId = '' } = useParams()
  const payment = usePaymentDetail(paymentId)

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <Link
        to="/product/payments"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All payments
      </Link>
      {payment.isPending ? (
        <p role="status" className="mt-8 text-muted-foreground">
          Loading payment…
        </p>
      ) : payment.isError ? (
        isNotFound(payment.error) ? (
          <h1 className="mt-8 text-3xl font-bold tracking-tight">Payment not found</h1>
        ) : (
          <div role="alert" className="mt-8 rounded-2xl border border-destructive/40 p-6">
            <h1 className="font-semibold">The payment could not be loaded.</h1>
            <p className="mt-1 text-sm text-muted-foreground">{payment.error.message}</p>
            <Button className="mt-4" variant="outline" onClick={() => void payment.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : (
        <Detail payment={payment.data} />
      )}
    </section>
  )
}

function Detail({ payment: p }: { payment: PaymentDetail }) {
  return (
    <>
      <header className="mt-6 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{formatMoney(p.amount, p.currency)}</h1>
        <PaymentStatusChip status={p.status} />
        <span className="font-mono text-sm text-muted-foreground">{p.id}</span>
      </header>
      {p.declineReason && (
        <p className="mt-2 text-sm text-muted-foreground">
          {declineReasonLabel[p.declineReason] ?? p.declineReason}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel title="Summary">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <Field label="Merchant">
              {p.merchantId}
              {p.merchantReference && (
                <span className="text-muted-foreground"> · {p.merchantReference}</span>
              )}
            </Field>
            <Field label="Customer">{p.customerId}</Field>
            <Field label="Country">{p.countryCode}</Field>
            <Field label="Card brand">{p.paymentMethodBrand ?? '—'}</Field>
            <Field label="Capture">
              {p.captureMethod === 'AUTOMATIC' ? 'Automatic' : 'Manual'}
            </Field>
            <Field label="Captured">
              <span className="tabular-nums">{formatMoney(p.amountCaptured, p.currency)}</span>
            </Field>
            <Field label="Refunded">
              <span className="tabular-nums">{formatMoney(p.amountRefunded, p.currency)}</span>
            </Field>
            <Field label="Authorisation">
              <span className="font-mono text-xs">{p.authorizationCode ?? '—'}</span>
            </Field>
          </dl>
        </Panel>

        <Panel title="Risk">
          {p.risk?.assessmentId ? (
            <div className="grid gap-4 text-sm">
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2">
                <Field label="Decision">{p.risk.decision ?? '—'}</Field>
                <Field label="Score">
                  {p.risk.riskScore != null ? <ScoreBadge score={p.risk.riskScore} /> : '—'}
                </Field>
              </dl>
              {p.risk.fallbackApplied && (
                <p>The risk engine was unreachable; the fallback policy decided.</p>
              )}
              <Link
                to={`/product/assessments/${p.risk.assessmentId}`}
                className="inline-flex items-center gap-1 font-medium text-brand underline-offset-4 hover:underline"
              >
                View risk assessment
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No risk assessment recorded.</p>
          )}
        </Panel>
      </div>

      <Panel title="Status timeline" className="mt-6">
        <ol className="grid gap-4 border-l pl-4 text-sm">
          {p.statusHistory.map((change) => {
            const { icon: Icon, label } = paymentStatusMeta[change.status]
            return (
              <li key={`${change.status}-${change.occurredAt}`}>
                <p className="flex items-center gap-2 font-medium">
                  <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                  {label}
                  {change.reason && (
                    <span className="font-normal text-muted-foreground">
                      · {declineReasonLabel[change.reason] ?? change.reason}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground">
                  <time
                    dateTime={change.occurredAt}
                    title={`${formatDateTime(change.occurredAt, 'UTC')} UTC`}
                  >
                    {formatDateTime(change.occurredAt)}
                  </time>
                  {change.actor && <> · by {change.actor}</>}
                </p>
              </li>
            )
          })}
        </ol>
      </Panel>

      <Panel title="Refunds" className="mt-6">
        {p.refunds.length === 0 ? (
          <p className="text-sm text-muted-foreground">No refunds.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {p.refunds.map((refund) => (
              <li key={refund.id} className="flex flex-wrap items-baseline gap-3">
                <span className="tabular-nums">{formatMoney(refund.amount, refund.currency)}</span>
                <Badge variant={refund.status === 'SUCCEEDED' ? 'risk-low' : 'risk-high'}>
                  {refund.status === 'SUCCEEDED' ? 'Succeeded' : 'Failed'}
                </Badge>
                <span className="text-muted-foreground">
                  {refund.reason.replaceAll('_', ' ').toLowerCase()} ·{' '}
                  {formatDateTime(refund.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Ledger" className="mt-6">
        <Ledger payment={p} />
      </Panel>
    </>
  )
}

function Ledger({ payment: p }: { payment: PaymentDetail }) {
  const journals = groupJournals(p.ledgerEntries)
  if (journals.length === 0) {
    return <p className="text-sm text-muted-foreground">No ledger entries: nothing was captured.</p>
  }
  return (
    <div className="grid gap-6">
      {journals.map((journal) => (
        <div key={journal.journalId} className="overflow-x-auto">
          <p className="mb-2 flex items-center gap-2 text-sm">
            <span className="font-medium">{journal.entries[0]?.entryType ?? 'Journal'}</span>
            {journal.balanced ? (
              <Badge variant="risk-low">
                <CircleCheck aria-hidden="true" />
                Balanced
              </Badge>
            ) : (
              <Badge variant="risk-high">
                <CircleX aria-hidden="true" />
                Not balanced
              </Badge>
            )}
          </p>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Ledger journal {journal.journalId}, {journal.balanced ? 'balanced' : 'not balanced'}
            </caption>
            <thead className="text-xs text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Account
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Type
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">
                  Debit
                </th>
                <th scope="col" className="py-2 text-right font-semibold">
                  Credit
                </th>
              </tr>
            </thead>
            <tbody>
              {journal.entries.map((entry) => (
                <tr key={entry.entryId} className="border-t">
                  <td className="py-2 pr-4">{accountLabel[entry.account] ?? entry.account}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{entry.entryType}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">
                    {entry.direction === 'DEBIT' ? formatMoney(entry.amount, entry.currency) : ''}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {entry.direction === 'CREDIT' ? formatMoney(entry.amount, entry.currency) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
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
