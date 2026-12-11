import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface StatTileProps {
  label: string
  value: string
  detail?: ReactNode
  /** A small brand-tinted icon beside the label. Decorative. */
  icon?: LucideIcon
  /** A figure under the value, such as a meter. Decorative: the value and detail say the same. */
  visual?: ReactNode
}

/** One KPI: a label, its value and an optional line of context. Use inside a `<dl>`. */
export function StatTile({ label, value, detail, icon: Icon, visual }: StatTileProps) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-xs">
      <dt className="text-sm text-muted-foreground">
        {/* Above the label, not beside it, so the label keeps the tile's full width. */}
        {Icon && (
          <span
            aria-hidden="true"
            className="mb-3 grid size-8 place-items-center rounded-lg bg-accent text-brand"
          >
            <Icon className="size-4" />
          </span>
        )}
        {label}
      </dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight">{value}</dd>
      {visual && (
        <dd aria-hidden="true" className="mt-3">
          {visual}
        </dd>
      )}
      {detail && <dd className="mt-1.5 text-sm text-muted-foreground">{detail}</dd>}
    </div>
  )
}
