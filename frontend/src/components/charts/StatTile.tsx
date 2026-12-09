import type { ReactNode } from 'react'

interface StatTileProps {
  label: string
  value: string
  detail?: ReactNode
}

/** One KPI: a label, its value and an optional line of context. Use inside a `<dl>`. */
export function StatTile({ label, value, detail }: StatTileProps) {
  return (
    <div className="rounded-2xl border p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-2 text-3xl font-semibold tracking-tight">{value}</dd>
      {detail && <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>}
    </div>
  )
}
