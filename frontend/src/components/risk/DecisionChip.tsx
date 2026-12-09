import type { RiskDecision } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { decisionMeta } from './riskStyles'

interface DecisionChipProps {
  decision: RiskDecision
  className?: string
}

/** The engine's decision. Shown as icon + text, never by colour alone. */
export function DecisionChip({ decision, className }: DecisionChipProps) {
  const { label, icon: Icon, tone } = decisionMeta[decision]
  return (
    <Badge variant={`risk-${tone}`} className={className}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
