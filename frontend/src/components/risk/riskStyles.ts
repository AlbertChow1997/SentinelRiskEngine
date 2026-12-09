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

// One place for how risk states look: the same icon and colour token everywhere, and always
// with a text label (DESIGN.md §8.3). Decisions reuse the band tones: approve = low, review =
// medium, decline = high.

export type RiskTone = ScoreBand

export const toneClass: Record<RiskTone, { mark: string; icon: string }> = {
  low: { mark: 'bg-risk-low', icon: 'text-risk-low' },
  medium: { mark: 'bg-risk-medium', icon: 'text-risk-medium' },
  high: { mark: 'bg-risk-high', icon: 'text-risk-high' },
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
