import { Badge } from '@/components/ui/badge'
import { bandIcon } from './riskStyles'
import { scoreBand, scoreBandLabel } from './scoreBand'

interface ScoreBadgeProps {
  score: number
  className?: string
}

/** Risk score with its band. The band is shown as icon + text, never by colour alone. */
export function ScoreBadge({ score, className }: ScoreBadgeProps) {
  const band = scoreBand(score)
  const Icon = bandIcon[band]
  const label = scoreBandLabel[band]

  return (
    <Badge variant={`risk-${band}`} className={className}>
      <Icon aria-hidden="true" />
      <span className="sr-only">Risk score</span>
      <span className="tabular-nums">{score}</span>
      <span>· {label}</span>
    </Badge>
  )
}
