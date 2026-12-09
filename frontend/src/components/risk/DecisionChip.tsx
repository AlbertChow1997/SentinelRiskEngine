import { CircleCheck, CircleX, Eye, type LucideIcon } from 'lucide-react'
import type { RiskDecision } from '@/api/types'
import { Badge } from '@/components/ui/badge'

const decisionStyle: Record<
  RiskDecision,
  { label: string; icon: LucideIcon; variant: 'risk-low' | 'risk-medium' | 'risk-high' }
> = {
  APPROVE: { label: 'Approve', icon: CircleCheck, variant: 'risk-low' },
  REVIEW: { label: 'Review', icon: Eye, variant: 'risk-medium' },
  DECLINE: { label: 'Decline', icon: CircleX, variant: 'risk-high' },
}

interface DecisionChipProps {
  decision: RiskDecision
  className?: string
}

/** The engine's decision. Shown as icon + text, never by colour alone. */
export function DecisionChip({ decision, className }: DecisionChipProps) {
  const { label, icon: Icon, variant } = decisionStyle[decision]
  return (
    <Badge variant={variant} className={className}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
