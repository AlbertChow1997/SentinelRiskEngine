import {
  ArrowRight,
  Ban,
  CreditCard,
  FlaskConical,
  Inbox,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Receipt,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { useCurrentMerchant, useMerchantPayments } from '@/api/hooks/useMerchant'
import { useAssessments } from '@/api/hooks/useAssessments'
import {
  ANALYST_ROLES,
  DEVELOPER_ROLES,
  hasAnyRole,
  MERCHANT_ROLES,
  roleLabel,
  primaryRole,
} from '@/auth/roles'
import { useSession } from '@/auth/session'
import { PaymentStatusChip } from '@/components/payments/PaymentStatusChip'
import { formatCount, formatDateTime, formatMoney } from '@/lib/format'
import { DEFAULT_SORT } from '@/pages/product/assessments/assessmentSearch'

/**
 * /product (RISK-125): the signed-in home. Merchants get their merchant record (provisioned on
 * first visit), the demo checkout and their latest payments; analysts get the review work;
 * developers get the LLM Console. Admins see every section.
 */
export function ProductPage() {
  const { session } = useSession()
  const roles = session.user?.roles ?? []
  const isMerchant = hasAnyRole(roles, MERCHANT_ROLES)
  const isAnalyst = hasAnyRole(roles, ANALYST_ROLES)
  const isDeveloper = hasAnyRole(roles, DEVELOPER_ROLES)

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-sm font-semibold text-brand">{roleLabel[primaryRole(roles)]}</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Welcome, {session.user?.username}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Everything you can do in Sentinel Pay with your role.
      </p>

      {isMerchant && <MerchantSection provision={roles.includes('merchant')} />}
      {isAnalyst && <AnalystSection />}
      {isDeveloper && (
        <Section title="Developers">
          <Tile
            to="/internal/llm"
            icon={Sparkles}
            title="LLM Console"
            text="Every model call behind the AI summaries: validation, latency, tokens and cost."
          />
        </Section>
      )}
    </section>
  )
}

function MerchantSection({ provision }: { provision: boolean }) {
  // Only a merchant-group token may provision (the contract refuses others).
  const merchant = useCurrentMerchant(provision)
  const payments = useMerchantPayments(true)
  const latest = payments.data?.content.slice(0, 5) ?? []

  return (
    <Section title="Your business">
      {provision && (
        <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3" aria-live="polite">
          {merchant.isPending
            ? 'Setting up your merchant account…'
            : merchant.isError
              ? `Your merchant account could not be set up: ${merchant.error.message}`
              : `Merchant account ${merchant.data.merchantId}, created ${formatDateTime(merchant.data.createdAt)}.`}
        </p>
      )}
      <Tile
        to="/product/checkout"
        icon={CreditCard}
        title="Demo checkout"
        text="Take a test payment, then capture, cancel or refund it."
      />
      <Tile
        to="/dashboard"
        icon={LayoutDashboard}
        title="Your dashboard"
        text="Approval rate, declines by reason and refunds."
      />
      <div className="rounded-2xl border border-dashed p-5">
        <KeyRound aria-hidden="true" className="size-5 text-muted-foreground" />
        <h3 className="mt-3 font-semibold">API keys</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Create and rotate keys for server-to-server calls. Coming with the gateway's key endpoints
          (RISK-112).
        </p>
      </div>

      <div className="rounded-2xl border p-5 sm:col-span-2 lg:col-span-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <Receipt aria-hidden="true" className="size-4 text-brand" />
          Latest payments
        </h3>
        {payments.isPending ? (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            Loading your payments…
          </p>
        ) : payments.isError ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Your payments could not be loaded: {payments.error.message}
          </p>
        ) : latest.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No payments yet. Try the demo checkout.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 text-sm">
            {latest.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 border-t pt-2">
                <span className="w-28 tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                <PaymentStatusChip status={p.status} />
                <span className="text-muted-foreground">
                  {p.merchantReference ?? p.id} · {formatDateTime(p.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  )
}

function AnalystSection() {
  const pending = useAssessments({ page: 0, sort: DEFAULT_SORT, status: 'PENDING_REVIEW' })
  const count = pending.data?.page.totalElements
  return (
    <Section title="Risk operations">
      <Tile
        to="/product/review"
        icon={Inbox}
        title="Review queue"
        text={
          count === undefined
            ? 'Held payments waiting for an analyst.'
            : `${formatCount(count)} held payment${count === 1 ? '' : 's'} waiting for an analyst.`
        }
      />
      <Tile
        to="/product/assessments"
        icon={ListChecks}
        title="Assessments"
        text="Every risk decision, with filters and the reasons behind it."
      />
      <Tile
        to="/product/payments"
        icon={Receipt}
        title="Payments"
        text="Payments across merchants: timeline, refunds and ledger."
      />
      <Tile
        to="/dashboard"
        icon={LayoutDashboard}
        title="Risk analytics"
        text="Decision mix and score distribution, to tune the rules."
      />
      <Tile
        to="/product/simulate"
        icon={FlaskConical}
        title="Transaction simulator"
        text="Send test transactions to the risk engine."
      />
      <Tile
        to="/product/blocklist"
        icon={Ban}
        title="Blocklist"
        text="Block a customer or merchant by pseudonymous ID."
      />
    </Section>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-10">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  )
}

function Tile({
  to,
  icon: Icon,
  title,
  text,
}: {
  to: string
  icon: LucideIcon
  title: string
  text: string
}) {
  return (
    <Link
      to={to}
      className="group rounded-2xl border bg-card p-5 shadow-xs transition-colors outline-none hover:border-brand/40 focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <span
        aria-hidden="true"
        className="grid size-9 place-items-center rounded-lg bg-accent text-brand"
      >
        <Icon className="size-4" />
      </span>
      <h3 className="mt-3 flex items-center gap-1 font-semibold">
        {title}
        <ArrowRight
          aria-hidden="true"
          className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </Link>
  )
}
