import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  Hourglass,
  RotateCcw,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import type { PaymentStatus } from '@/api/types'

type Variant = 'risk-low' | 'risk-medium' | 'risk-high' | 'outline'

// Payment states from the gateway contract, as icon + text (never colour alone).
export const paymentStatusMeta: Record<
  PaymentStatus,
  { label: string; icon: LucideIcon; variant: Variant }
> = {
  RISK_CHECKING: { label: 'Risk check', icon: CircleDashed, variant: 'outline' },
  PENDING_RISK_REVIEW: { label: 'Held for review', icon: Hourglass, variant: 'risk-medium' },
  AUTHORIZING: { label: 'Authorising', icon: Clock, variant: 'outline' },
  AUTHORIZED: { label: 'Authorised', icon: CircleCheck, variant: 'risk-low' },
  CAPTURED: { label: 'Captured', icon: CircleCheck, variant: 'risk-low' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', icon: Undo2, variant: 'outline' },
  REFUNDED: { label: 'Refunded', icon: RotateCcw, variant: 'outline' },
  CANCELED: { label: 'Canceled', icon: Ban, variant: 'outline' },
  DECLINED: { label: 'Declined', icon: CircleX, variant: 'risk-high' },
  FAILED: { label: 'Failed', icon: TriangleAlert, variant: 'risk-high' },
}

export const PAYMENT_STATUSES = Object.keys(paymentStatusMeta) as PaymentStatus[]

/** Reasons on payments and status changes: declines, failures and refund reasons. */
export const declineReasonLabel: Record<string, string> = {
  RISK_DECLINED: 'Declined by the risk engine',
  RISK_REVIEW_REJECTED: 'Declined by an analyst',
  RISK_REVIEW_TIMEOUT: 'Review timed out',
  RISK_UNAVAILABLE: 'Risk engine unavailable',
  INSUFFICIENT_FUNDS: 'Insufficient funds',
  CARD_DECLINED: 'Card declined',
  EXPIRED_CARD: 'Expired card',
  ACQUIRER_TIMEOUT: 'The acquirer timed out',
  REQUESTED_BY_CUSTOMER: 'Requested by the customer',
  DUPLICATE: 'Duplicate payment',
  FRAUDULENT: 'Fraudulent',
}
