import { CircleCheck, CircleHelp, CircleX, type LucideIcon } from 'lucide-react'
import type { InsightConfidence, SuggestedAction } from '@/api/types'

export const COMMENT_MAX_LENGTH = 1000 // contracts/openapi-llm-insights-v1.yaml FeedbackRequest

export const suggestionMeta: Record<
  SuggestedAction,
  { label: string; icon: LucideIcon; variant: 'risk-low' | 'risk-medium' | 'risk-high' }
> = {
  APPROVE: { label: 'Approve', icon: CircleCheck, variant: 'risk-low' },
  NEEDS_MORE_INFO: { label: 'Needs more information', icon: CircleHelp, variant: 'risk-medium' },
  DECLINE: { label: 'Decline', icon: CircleX, variant: 'risk-high' },
}

export const confidenceLabel: Record<InsightConfidence, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
}
