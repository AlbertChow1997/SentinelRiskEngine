import type { RiskDecision } from '@/api/types'
import { ChartTooltip } from '@/components/charts/ChartTooltip'
import { useRovingFocus } from '@/components/charts/useRovingFocus'
import { formatCount, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DECISION_ORDER, decisionMeta, toneClass } from './riskStyles'

// Space kept at the end of each track for the value printed at the bar's tip.
const LABEL_SPACE = '3.5rem'

interface DecisionBarsProps {
  decisions: Record<RiskDecision, number>
}

/**
 * How many assessments ended in each decision: one horizontal bar per decision, the count at
 * the tip, the share in the tooltip and the table. Decisions are named in text with an icon,
 * so colour is never the only cue.
 */
export function DecisionBars({ decisions }: DecisionBarsProps) {
  const total = DECISION_ORDER.reduce((sum, decision) => sum + decisions[decision], 0)
  const max = Math.max(1, ...DECISION_ORDER.map((decision) => decisions[decision]))
  const focusProps = useRovingFocus(DECISION_ORDER.length, 'vertical')

  return (
    <figure data-chart aria-label="Assessments by decision" className="grid gap-4">
      {total > 0 && (
        // The whole at a glance: one thin bar split by decision, a surface gap between the
        // parts. Decorative: the rows and the table give every value.
        <div aria-hidden="true" data-mix className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {DECISION_ORDER.filter((decision) => decisions[decision] > 0).map((decision) => (
            <span
              key={decision}
              className={cn('h-full basis-0', toneClass[decisionMeta[decision].tone].mark)}
              style={{ flexGrow: decisions[decision] }}
            />
          ))}
        </div>
      )}
      <ul className="grid gap-3 text-sm">
        {DECISION_ORDER.map((decision, index) => {
          const { label, icon: Icon, tone } = decisionMeta[decision]
          const count = decisions[decision]
          const share = total === 0 ? 0 : count / total
          const length = `calc((100% - ${LABEL_SPACE}) * ${count / max})`
          return (
            <li key={decision} className="grid grid-cols-[6rem_1fr] items-center gap-3">
              <span className="flex items-center gap-1.5">
                <Icon aria-hidden="true" className={cn('size-4', toneClass[tone].icon)} />
                {label}
              </span>
              <span className="group relative flex h-5 items-center gap-2">
                <span
                  data-mark
                  role="img"
                  aria-label={`${label}: ${formatCount(count)} (${formatPercent(share)})`}
                  {...focusProps(index)}
                  style={{ width: length }}
                  className={cn(
                    'h-3 shrink-0 rounded-r-[4px] outline-none hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/40',
                    toneClass[tone].mark,
                  )}
                />
                <span aria-hidden="true" className="tabular-nums">
                  {formatCount(count)}
                </span>
                <ChartTooltip value={formatPercent(share)} label={label} style={{ left: length }} />
              </span>
            </li>
          )
        })}
      </ul>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
          Show as table
        </summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 font-medium">
                Decision
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Assessments
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Share
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {DECISION_ORDER.map((decision) => (
              <tr key={decision} className="border-t">
                <th scope="row" className="py-1 font-normal">
                  {decisionMeta[decision].label}
                </th>
                <td className="py-1 text-right">{formatCount(decisions[decision])}</td>
                <td className="py-1 text-right">
                  {formatPercent(total === 0 ? 0 : decisions[decision] / total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
