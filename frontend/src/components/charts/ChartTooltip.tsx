import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

export type TooltipAlign = 'start' | 'center' | 'end'

// Centred on its anchor by default. Marks at the chart's edges align the tooltip with their own
// start or end instead, so it never sticks out of the chart (or past a phone's screen).
const alignClass: Record<TooltipAlign, string> = {
  start: 'left-0',
  center: 'left-1/2 -translate-x-1/2',
  end: 'right-0',
}

interface ChartTooltipProps {
  value: string
  label: string
  align?: TooltipAlign
  /** Overrides the anchor, e.g. `left` at a bar's tip or `bottom` at a column's top. */
  style?: CSSProperties
}

/**
 * The hover and focus readout of one mark. It shows inside a `group` wrapper on hover or when
 * the mark has focus. Value first, label after. Hidden from assistive technology because the
 * mark's own accessible name says the same, and every value is also in the table view.
 */
export function ChartTooltip({ value, label, align = 'center', style }: ChartTooltipProps) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        'pointer-events-none absolute bottom-full z-10 mb-2 rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none',
        alignClass[align],
      )}
    >
      <strong className="font-semibold">{value}</strong>{' '}
      <span className="text-muted-foreground">{label}</span>
    </span>
  )
}
