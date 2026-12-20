import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { PageIntro } from '@/components/brand/PageIntro'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { cheapestPlan, formatCents, formatRate, monthlyCostCents, plans } from './pricing'

const faqs = [
  {
    q: 'Is this real pricing?',
    a: 'No. Sentinel Pay is a portfolio project and does not process real payments. The tiers show how a payment product might price risk screening.',
  },
  {
    q: 'What does the fee include?',
    a: 'Every payment is screened by the rules and the machine-learning model before it moves. Growth adds the analyst review queue and advisory AI summaries.',
  },
  {
    q: 'Does the AI summary ever change a decision?',
    a: 'Never. The summary is advisory: it explains a case to an analyst, and payments behave the same when the AI step is unavailable.',
  },
  {
    q: 'Do you store card numbers?',
    a: 'No. The demo only accepts test card tokens, and IDs are pseudonymous.',
  },
]

/** Reads a non-negative number from an input, treating anything else as zero. */
function toAmount(value: string): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function FeeCalculator() {
  const id = useId()
  const [volume, setVolume] = useState('10000')
  const [payments, setPayments] = useState('200')
  const volumeCents = Math.round(toAmount(volume) * 100)
  const paymentCount = Math.floor(toAmount(payments))
  const best = cheapestPlan(volumeCents, paymentCount)

  return (
    <section aria-labelledby={`${id}-heading`} className="border-y bg-muted">
      <div className="mx-auto grid max-w-6xl gap-10 border-x px-4 py-20 sm:px-8 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <h2 id={`${id}-heading`} className="text-3xl font-bold tracking-tighter sm:text-4xl">
            Fee calculator
          </h2>
          <p className="mt-3 text-muted-foreground">
            Estimate a month on each plan. Demo prices in euro, excluding VAT.
          </p>
          <div className="mt-8 grid gap-5">
            <label className="grid gap-2 text-sm font-medium">
              Monthly volume (EUR)
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="100"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                className="h-11 rounded-md border bg-card px-3 text-base tabular-nums"
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Payments per month
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step="10"
                value={payments}
                onChange={(e) => setPayments(e.target.value)}
                className="h-11 rounded-md border bg-card px-3 text-base tabular-nums"
              />
            </label>
          </div>
        </div>

        <div aria-live="polite" className="grid content-start gap-3">
          {plans.map((plan) => {
            const cost = monthlyCostCents(plan, volumeCents, paymentCount)
            const isBest = plan.id === best
            return (
              <div
                key={plan.id}
                className={cn(
                  'flex items-center justify-between gap-4 rounded-xl border bg-card p-5',
                  isBest && 'border-brand shadow-md',
                )}
              >
                <div>
                  <p className="font-semibold">
                    {plan.name}
                    {isBest && (
                      <Badge variant="brand" className="ml-2 align-middle">
                        Lowest estimate
                      </Badge>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{formatRate(plan)}</p>
                </div>
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                  {cost === null ? 'On request' : formatCents(cost)}
                  {cost !== null && (
                    <span className="text-sm font-normal text-muted-foreground"> / month</span>
                  )}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function PricingPage() {
  return (
    <>
      <PageIntro eyebrow="Demo pricing" title="Simple pricing, every payment screened">
        <p>
          Sentinel Pay is a portfolio project, so these are demo prices and nothing is charged. They
          show how a payment product could price built-in risk screening.
        </p>
      </PageIntro>

      <section aria-labelledby="plans-heading" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 id="plans-heading" className="sr-only">
          Plans
        </h2>
        <ul className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => {
            const featured = plan.id === 'growth'
            return (
              <li
                key={plan.id}
                className={cn(
                  'flex flex-col rounded-2xl border bg-card p-8',
                  featured && 'border-brand shadow-lg ring-1 ring-brand',
                )}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-semibold">{plan.name}</h3>
                  {featured && <Badge variant="brand">Most popular</Badge>}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{plan.summary}</p>
                <p className="mt-6 text-3xl font-semibold tracking-tight">{formatRate(plan)}</p>
                <p className="text-sm text-muted-foreground">
                  {plan.rateBps === null
                    ? 'Volume pricing'
                    : plan.monthlyCents === 0
                      ? 'per payment, no monthly fee'
                      : `per payment, plus ${formatCents(plan.monthlyCents)} a month`}
                </p>
                <ul className="mt-6 flex-1 space-y-2 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button asChild className="mt-8" variant={featured ? 'default' : 'outline'}>
                  {plan.id === 'enterprise' ? (
                    <Link to="/about">Talk to the team</Link>
                  ) : (
                    <Link to="/signup">Start with {plan.name}</Link>
                  )}
                </Button>
              </li>
            )
          })}
        </ul>
      </section>

      <FeeCalculator />

      <section aria-labelledby="faq-heading" className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <h2 id="faq-heading" className="text-3xl font-bold tracking-tighter sm:text-4xl">
          Questions
        </h2>
        <div className="mt-8 divide-y border-y">
          {faqs.map((faq) => (
            <details key={faq.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {faq.q}
                <span aria-hidden="true" className="text-muted-foreground group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-muted-foreground">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
