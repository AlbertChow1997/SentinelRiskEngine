import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Ban, CircleAlert, RefreshCw, Repeat } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { ApiError, isConflict } from '@/api/errors'
import { useCreateAssessment } from '@/api/hooks/useCreateAssessment'
import type { RiskAssessment } from '@/api/types'
import { DecisionChip } from '@/components/risk/DecisionChip'
import { decisionMeta } from '@/components/risk/riskStyles'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  BURST_SIZE,
  fieldLabel,
  isSimulatorField,
  newTransactionId,
  NORMAL_PRESET,
  PRESETS,
  presetValues,
  simulatorSchema,
  toRequests,
  type Preset,
  type SimulatorField,
} from './simulatorForm'

const fieldClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive'

const hints: Partial<Record<SimulatorField, string>> = {
  amount: 'In major units, like 49.99',
  currency: 'Three letters, like EUR',
  countryCode: 'Two letters, like IE',
  transactionTime: 'Your local time, not in the future',
}

interface Outcome {
  results: RiskAssessment[]
  /** The API returned an assessment this page had already shown: an idempotent replay. */
  replayed: boolean
  error?: string
}

/**
 * Transaction simulator (RISK-32): send a test transaction to the risk engine and see how it
 * decides. Presets cover the end-to-end scenarios; the form validates like the contract, and
 * the API's own validation errors appear next to the same fields.
 */
export function SimulatorPage() {
  const formId = useId()
  const [initialValues] = useState(() => presetValues(NORMAL_PRESET))
  const [preset, setPreset] = useState<Preset>(NORMAL_PRESET)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [sent, setSent] = useState(0)
  // Every assessment ID this page has shown, to recognise an idempotent replay.
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())
  const createAssessment = useCreateAssessment()

  const form = useForm({
    resolver: zodResolver(simulatorSchema),
    defaultValues: initialValues,
    mode: 'onTouched',
  })
  const {
    register,
    formState: { errors, isSubmitting },
  } = form
  const burst = useWatch({ control: form.control, name: 'burst' })

  function applyPreset(next: Preset) {
    form.reset(presetValues(next))
    setPreset(next)
  }

  /** Puts the API's validation errors on their fields; returns a message for anything else. */
  function showRequestError(error: unknown): string | undefined {
    if (error instanceof ApiError && error.status === 400) {
      let shown = false
      for (const [field, message] of Object.entries(error.fieldErrors)) {
        if (!isSimulatorField(field)) continue
        form.setError(
          field,
          { type: 'server', message: `${fieldLabel[field]} ${message}.` },
          { shouldFocus: !shown },
        )
        shown = true
      }
      if (shown) return undefined
    }
    if (isConflict(error)) {
      form.setError(
        'transactionId',
        {
          type: 'server',
          message:
            'This transaction ID was already used with different details. Generate a new ID.',
        },
        { shouldFocus: true },
      )
      return undefined
    }
    return error instanceof Error ? error.message : 'The request failed.'
  }

  const submit = form.handleSubmit(async (values) => {
    const results: RiskAssessment[] = []
    for (const [index, request] of toRequests(values).entries()) {
      setSent(index + 1)
      try {
        results.push(await createAssessment.mutateAsync(request))
      } catch (error) {
        setOutcome({ results, replayed: false, error: showRequestError(error) })
        return
      }
    }
    const [only] = results
    const replayed = !values.burst && only !== undefined && seen.has(only.assessmentId)
    setSeen(new Set([...seen, ...results.map((result) => result.assessmentId)]))
    setOutcome({ results, replayed })
  })

  // The props of the wrapper around one input: label, hint and error.
  const field = (name: SimulatorField, className?: string) => ({
    id: `${formId}-${name}`,
    label: fieldLabel[name],
    hint: hints[name],
    error: errors[name]?.message,
    className,
  })

  // The input's own wiring: hint first, then the error, so the reason for a refusal comes last.
  function describe(name: SimulatorField) {
    const id = `${formId}-${name}`
    const error = errors[name]?.message
    return {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby':
        [hints[name] && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') ||
        undefined,
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Transaction simulator</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Send a test transaction to the risk engine and see how it decides. Test data only: IDs are
        pseudonymous and there is no card number.
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border p-6">
          <h2 className="text-lg font-semibold">Transaction</h2>
          <div role="group" aria-label="Presets" className="mt-4 flex flex-wrap gap-2">
            {PRESETS.map((option) => (
              <Button
                key={option.id}
                type="button"
                size="sm"
                variant={option.id === preset.id ? 'default' : 'outline'}
                onClick={() => applyPreset(option)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          <p aria-live="polite" className="mt-2 text-sm text-muted-foreground">
            {preset.label}: {preset.description}
          </p>

          <form
            noValidate
            onSubmit={(event) => {
              if (isSubmitting) event.preventDefault()
              else void submit(event)
            }}
            className="mt-6 grid gap-4 sm:grid-cols-6"
          >
            <Field {...field('transactionId', 'sm:col-span-6')}>
              <div className="flex gap-2">
                <input
                  {...register('transactionId')}
                  {...describe('transactionId')}
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(fieldClass, 'font-mono')}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10"
                  onClick={() =>
                    form.setValue('transactionId', newTransactionId(), { shouldValidate: true })
                  }
                >
                  <RefreshCw aria-hidden="true" />
                  New ID
                </Button>
              </div>
            </Field>
            <Field {...field('customerId', 'sm:col-span-3')}>
              <input
                {...register('customerId')}
                {...describe('customerId')}
                autoComplete="off"
                spellCheck={false}
                className={fieldClass}
              />
            </Field>
            <Field {...field('merchantId', 'sm:col-span-3')}>
              <input
                {...register('merchantId')}
                {...describe('merchantId')}
                autoComplete="off"
                spellCheck={false}
                className={fieldClass}
              />
            </Field>
            <Field {...field('amount', 'sm:col-span-2')}>
              <input
                {...register('amount')}
                {...describe('amount')}
                inputMode="decimal"
                autoComplete="off"
                className={cn(fieldClass, 'tabular-nums')}
              />
            </Field>
            <Field {...field('currency', 'sm:col-span-2')}>
              <input
                {...register('currency')}
                {...describe('currency')}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={cn(fieldClass, 'uppercase')}
              />
            </Field>
            <Field {...field('countryCode', 'sm:col-span-2')}>
              <input
                {...register('countryCode')}
                {...describe('countryCode')}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={cn(fieldClass, 'uppercase')}
              />
            </Field>
            <Field {...field('transactionTime', 'sm:col-span-6')}>
              <input
                {...register('transactionTime')}
                {...describe('transactionTime')}
                type="datetime-local"
                step={1}
                className={cn(fieldClass, 'tabular-nums sm:max-w-80')}
              />
            </Field>
            <label className="flex items-start gap-2 text-sm sm:col-span-6">
              <input type="checkbox" {...register('burst')} className="mt-0.5 size-4" />
              <span>
                Send as a burst: {BURST_SIZE} payments from this customer, one minute apart, ending
                at the transaction time.
              </span>
            </label>
            <div className="sm:col-span-6">
              <Button type="submit" aria-disabled={isSubmitting || undefined}>
                {isSubmitting
                  ? burst
                    ? `Sending ${String(sent)} of ${String(BURST_SIZE)}…`
                    : 'Assessing…'
                  : burst
                    ? `Send ${String(BURST_SIZE)} payments`
                    : 'Assess transaction'}
              </Button>
            </div>
          </form>
        </div>

        <Result outcome={outcome} />
      </div>
    </section>
  )
}

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('grid min-w-0 content-start gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function announce(outcome: Outcome): string {
  const last = outcome.results.at(-1)
  if (!last) return ''
  const verdict = `${decisionMeta[last.decision].label}, risk score ${String(last.riskScore)}`
  return outcome.results.length > 1
    ? `${String(outcome.results.length)} payments assessed. The last one: ${verdict}.`
    : `Transaction ${last.transactionId}: ${verdict}.`
}

function Result({ outcome }: { outcome: Outcome | null }) {
  const last = outcome?.results.at(-1)
  return (
    <section aria-label="Result" className="rounded-2xl border p-6">
      <h2 className="text-lg font-semibold">Result</h2>
      <p role="status" className="sr-only">
        {outcome ? announce(outcome) : ''}
      </p>
      {!outcome && (
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a preset or fill in the form, then send it. The risk engine&apos;s assessment appears
          here.
        </p>
      )}
      {outcome?.error && (
        <div role="alert" className="mt-4 rounded-xl border border-destructive/40 p-4 text-sm">
          <p className="font-semibold">The transaction could not be assessed.</p>
          <p className="mt-1 text-muted-foreground">{outcome.error}</p>
        </div>
      )}
      {outcome && outcome.results.length > 1 && <BurstResults results={outcome.results} />}
      {outcome && last && (
        <AssessmentResult
          assessment={last}
          replayed={outcome.replayed}
          heading={outcome.results.length > 1 ? 'Last payment' : undefined}
        />
      )}
    </section>
  )
}

function BurstResults({ results }: { results: RiskAssessment[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="mb-2 text-left text-sm font-semibold">
          Burst: {results.length} payments, in the order sent
        </caption>
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-1 pr-3 font-medium">
              Transaction
            </th>
            <th scope="col" className="py-1 pr-3 font-medium">
              Decision
            </th>
            <th scope="col" className="py-1 pr-3 font-medium">
              Risk score
            </th>
            <th scope="col" className="py-1 font-medium">
              Rules
            </th>
          </tr>
        </thead>
        <tbody>
          {results.map((a) => (
            <tr key={a.assessmentId} className="border-t">
              <th scope="row" className="py-2 pr-3 font-mono text-xs font-normal">
                <Link to={`/product/assessments/${a.assessmentId}`} className="hover:underline">
                  {a.transactionId}
                </Link>
              </th>
              <td className="py-2 pr-3">
                <DecisionChip decision={a.decision} />
              </td>
              <td className="py-2 pr-3">
                <ScoreBadge score={a.riskScore} />
              </td>
              <td className="py-2 font-mono text-xs">
                {a.ruleHits.map((hit) => hit.code).join(', ') || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AssessmentResult({
  assessment: a,
  replayed,
  heading,
}: {
  assessment: RiskAssessment
  replayed: boolean
  heading?: string
}) {
  const hardDecline = a.ruleHits.some((hit) => hit.hardDecline)
  return (
    <div className="mt-6 grid gap-4">
      {heading && <h3 className="text-sm font-semibold">{heading}</h3>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm">{a.transactionId}</span>
        <DecisionChip decision={a.decision} />
        <ScoreBadge score={a.riskScore} />
      </div>

      {replayed && (
        <p className="flex gap-2 text-sm">
          <Repeat aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          Same transaction ID and details as before, so the risk engine returned the original
          assessment (idempotent replay).
        </p>
      )}
      {a.degraded && (
        <p className="flex gap-2 text-sm">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-risk-medium" />
          Degraded: the ML scorer was unavailable, so the rules decided alone.
        </p>
      )}
      {a.status === 'PENDING_REVIEW' && (
        <p className="text-sm">
          Held for an analyst.{' '}
          <Link to="/product/review" className="text-brand underline-offset-4 hover:underline">
            Open the review queue
          </Link>
        </p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Amount</dt>
        <dd className="tabular-nums">{formatMoney(a.amount, a.currency)}</dd>
        <dt className="text-muted-foreground">Rule score</dt>
        <dd className="tabular-nums">{a.ruleScore}</dd>
        <dt className="text-muted-foreground">ML score</dt>
        <dd className="tabular-nums">{a.mlScore ?? 'Unavailable'}</dd>
      </dl>

      <div>
        <h3 className="text-sm font-semibold">Rules that fired</h3>
        {a.ruleHits.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">No rules fired.</p>
        ) : (
          <ul className="mt-2 grid gap-2 text-sm">
            {a.ruleHits.map((hit) => (
              <li key={hit.code} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-mono text-xs">{hit.code}</span>
                {hit.hardDecline && <Badge variant="risk-high">Hard decline</Badge>}
                <span className="text-muted-foreground">{hit.description}</span>
                <span className="ml-auto tabular-nums">+{hit.scoreImpact}</span>
              </li>
            ))}
          </ul>
        )}
        {hardDecline && (
          <p className="mt-3 flex gap-2 text-sm">
            <Ban aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-risk-high" />A
            hard-decline rule fired, so the payment is declined whatever the score.
          </p>
        )}
      </div>

      <Link
        to={`/product/assessments/${a.assessmentId}`}
        className="inline-flex w-fit items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
      >
        Open the full assessment
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}
