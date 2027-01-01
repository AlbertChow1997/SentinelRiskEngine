import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  FileWarning,
  type LucideIcon,
} from 'lucide-react'
import type { InsightConfidence, InvocationStatus, SuggestedAction } from '@/api/types'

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

export const invocationStatusMeta: Record<
  InvocationStatus,
  { label: string; icon: LucideIcon; variant: 'risk-low' | 'risk-medium' | 'risk-high' }
> = {
  SUCCESS: { label: 'Success', icon: CircleCheck, variant: 'risk-low' },
  INVALID_OUTPUT: { label: 'Invalid output', icon: FileWarning, variant: 'risk-medium' },
  ERROR: { label: 'Error', icon: CircleAlert, variant: 'risk-high' },
}
