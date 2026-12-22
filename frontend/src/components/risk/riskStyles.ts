import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Eye,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import type { RiskDecision } from '@/api/types'
import type { ScoreBand } from './scoreBand'

// One place for how risk states look: the same icon and colour tokens everywhere, and always
// with a text label (DESIGN.md §8.3). Decisions reuse the band tones: approve = low, review =
// medium, decline = high. Chart bars and meters use the lighter `mark` fills on a `track` of
// the band's surface; icons and text use the darker steps, which keep text contrast.

export type RiskTone = ScoreBand

export const toneClass: Record<RiskTone, { mark: string; track: string; icon: string }> = {
  low: { mark: 'bg-risk-low-mark', track: 'bg-risk-low-surface', icon: 'text-risk-low' },
  medium: {
    mark: 'bg-risk-medium-mark',
    track: 'bg-risk-medium-surface',
    icon: 'text-risk-medium',
  },
  high: { mark: 'bg-risk-high-mark', track: 'bg-risk-high-surface', icon: 'text-risk-high' },
}

export const bandIcon: Record<ScoreBand, LucideIcon> = {
  low: CircleCheck,
  medium: TriangleAlert,
  high: CircleAlert,
}

export const decisionMeta: Record<
  RiskDecision,
  { label: string; icon: LucideIcon; tone: RiskTone }
> = {
  APPROVE: { label: 'Approve', icon: CircleCheck, tone: 'low' },
  REVIEW: { label: 'Review', icon: Eye, tone: 'medium' },
  DECLINE: { label: 'Decline', icon: CircleX, tone: 'high' },
}

export const DECISION_ORDER: readonly RiskDecision[] = ['APPROVE', 'REVIEW', 'DECLINE']
