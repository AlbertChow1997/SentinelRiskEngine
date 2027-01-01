import { zodResolver } from '@hookform/resolvers/zod'
import { Repeat } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { ApiError } from '@/api/errors'
import { newIdempotencyKey, useCreatePayment, usePaymentAction } from '@/api/hooks/useCheckout'
import type { CreatePaymentRequest, Payment } from '@/api/types'
import { PaymentStatusChip } from '@/components/payments/PaymentStatusChip'
import { declineReasonLabel } from '@/components/payments/paymentStatusMeta'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/format'
import {
  checkoutDefaults,
  checkoutSchema,
  isCheckoutField,
  TEST_TOKENS,
  toPaymentRequest,
  type CheckoutField,
} from './checkoutForm'

const inputClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive'

const labels: Record<CheckoutField, string> = {
  amount: 'Amount',
  currency: 'Currency',
  customerId: 'Customer ID',
  countryCode: 'Country',
  paymentMethodToken: 'Test card',
  captureMethod: 'Capture',
  merchantReference: 'Order reference',
}

interface LastRequest {
  body: CreatePaymentRequest
  idempotencyKey: string
}

/**
 * Demo checkout (RISK-93, DESIGN.md §8.7): a merchant simulator. Create a payment with a test
 * token, then capture, cancel or refund it. Every request has an Idempotency-Key, and "Send
 * again with the same key" shows the gateway replaying the original answer.
 */
export function CheckoutPage() {
  const formId = useId()
  const create = useCreatePayment()
  const action = usePaymentAction()
  const [payment, setPayment] = useState<Payment | null>(null)
  const [replayed, setReplayed] = useState(false)
  const [last, setLast] = useState<LastRequest | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)

  const form = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: checkoutDefaults,
    mode: 'onTouched',
  })
  const {
    register,
    formState: { errors },
  } = form

  const send = async (request: LastRequest) => {
    setRequestError(null)
    action.reset()
    try {
      const result = await create.mutateAsync(request)
      setLast(request)
      setPayment(result.payment)
      setReplayed(result.replayed)
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        let first = true
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          if (!isCheckoutField(field)) continue
          form.setError(
            field,
            { type: 'server', message: `${labels[field]} ${message}.` },
            { shouldFocus: first },
          )
          first = false
        }
        if (!first) return
      }
      setRequestError(
        error instanceof ApiError && error.code === 'IDEMPOTENCY_KEY_REUSED'
          ? 'This Idempotency-Key was already used with different details, so the gateway refused it (409).'
          : error instanceof Error
            ? error.message
            : 'The payment could not be created.',
      )
    }
  }

  const submit = form.handleSubmit((values) =>
    send({ body: toPaymentRequest(values), idempotencyKey: newIdempotencyKey() }),
  )

  const describe = (name: CheckoutField) => {
    const id = `${formId}-${name}`
    const error = errors[name]?.message
    return {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${id}-error` : undefined,
    }
  }

  const field = (name: CheckoutField, control: ReactNode) => (
    <div className="grid gap-1">
      <label htmlFor={`${formId}-${name}`} className="text-sm font-medium">
        {labels[name]}
      </label>
      {control}
      {errors[name]?.message && (
        <p id={`${formId}-${name}-error`} className="text-sm text-destructive">
          {errors[name]?.message}
        </p>
      )}
    </div>
  )

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Demo checkout</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Take a test payment as the demo merchant, then capture, cancel or refund it. Test cards
        only: there is never a card number.
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <form
          noValidate
          onSubmit={(event) => void submit(event)}
          className="grid gap-4 rounded-2xl border p-6"
        >
          <h2 className="text-lg font-semibold">Payment</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {field(
              'amount',
              <input
                inputMode="decimal"
                {...register('amount')}
                {...describe('amount')}
                className={inputClass}
              />,
            )}
            {field(
              'currency',
              <input {...register('currency')} {...describe('currency')} className={inputClass} />,
            )}
            {field(
              'customerId',
              <input
                {...register('customerId')}
                {...describe('customerId')}
                className={inputClass}
              />,
            )}
            {field(
              'countryCode',
              <input
                {...register('countryCode')}
                {...describe('countryCode')}
                className={inputClass}
              />,
            )}
          </div>
          {field(
            'paymentMethodToken',
            <select
              {...register('paymentMethodToken')}
              {...describe('paymentMethodToken')}
              className={inputClass}
            >
              {TEST_TOKENS.map((t) => (
                <option key={t.token} value={t.token}>
                  {t.label} ({t.token})
                </option>
              ))}
            </select>,
          )}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Capture</legend>
            {(['AUTOMATIC', 'MANUAL'] as const).map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  value={option}
                  {...register('captureMethod')}
                  className="size-4 accent-current"
                />
                {option === 'AUTOMATIC' ? 'Capture at once' : 'Authorise only; capture later'}
              </label>
            ))}
          </fieldset>
          {field(
            'merchantReference',
            <input
              {...register('merchantReference')}
              {...describe('merchantReference')}
              placeholder="order-1001"
              className={inputClass}
            />,
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Sending…' : 'Pay'}
            </Button>
            {last && (
              <Button
                type="button"
                variant="outline"
                disabled={create.isPending}
                onClick={() => void send(last)}
              >
                <Repeat aria-hidden="true" className="size-4" />
                Send again with the same key
              </Button>
            )}
          </div>
          {requestError && (
            <p role="alert" className="text-sm text-destructive">
              {requestError}
            </p>
          )}
        </form>

        <Result
          payment={payment}
          replayed={replayed}
          idempotencyKey={last?.idempotencyKey}
          busy={action.isPending}
          error={action.error?.message}
          onAction={(next) =>
            action.mutate(next, {
              onSuccess: (updated) => {
                setPayment(updated)
                setReplayed(false)
              },
            })
          }
        />
      </div>
    </section>
  )
}

type ActionRequest = Parameters<ReturnType<typeof usePaymentAction>['mutate']>[0]

function Result({
  payment: p,
  replayed,
  idempotencyKey,
  busy,
  error,
  onAction,
}: {
  payment: Payment | null
  replayed: boolean
  idempotencyKey?: string
  busy: boolean
  error?: string
  onAction: (action: ActionRequest) => void
}) {
  return (
    <section aria-label="Result" aria-live="polite" className="rounded-2xl border p-6">
      <h2 className="text-lg font-semibold">Result</h2>
      {!p ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Send a payment to see what the gateway does.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {formatMoney(p.amount, p.currency)}
            </span>
            <PaymentStatusChip status={p.status} />
            {replayed && (
              <Badge variant="brand">
                <Repeat aria-hidden="true" />
                Replayed: same answer, no new payment
              </Badge>
            )}
          </div>
          {p.declineReason && <p>{declineReasonLabel[p.declineReason] ?? p.declineReason}</p>}
          {p.status === 'PENDING_RISK_REVIEW' && (
            <p>
              The risk engine held this payment for an analyst. It is not authorised until an
              analyst approves it.
            </p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="font-mono text-xs break-all">{p.id}</dd>
            <dt className="text-muted-foreground">Captured</dt>
            <dd className="tabular-nums">{formatMoney(p.amountCaptured, p.currency)}</dd>
            <dt className="text-muted-foreground">Refunded</dt>
            <dd className="tabular-nums">{formatMoney(p.amountRefunded, p.currency)}</dd>
            {idempotencyKey && (
              <>
                <dt className="text-muted-foreground">Idempotency-Key</dt>
                <dd className="font-mono text-xs break-all">{idempotencyKey}</dd>
              </>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || p.status !== 'AUTHORIZED'}
              onClick={() => onAction({ kind: 'capture', paymentId: p.id })}
            >
              Capture
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || (p.status !== 'AUTHORIZED' && p.status !== 'PENDING_RISK_REVIEW')}
              onClick={() => onAction({ kind: 'cancel', paymentId: p.id })}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || p.status !== 'CAPTURED'}
              // A full refund of the captured amount, exactly as the API reported it.
              onClick={() =>
                onAction({
                  kind: 'refund',
                  paymentId: p.id,
                  refund: { amount: p.amountCaptured, reason: 'REQUESTED_BY_CUSTOMER' },
                })
              }
            >
              Refund
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <p className="text-muted-foreground">
            Analysts see this payment in{' '}
            <Link
              to={`/product/payments/${p.id}`}
              className="text-brand underline-offset-4 hover:underline"
            >
              Payments
            </Link>
            .
          </p>
        </div>
      )}
    </section>
  )
}
