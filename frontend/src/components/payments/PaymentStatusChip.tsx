import type { PaymentStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { paymentStatusMeta } from './paymentStatusMeta'

export function PaymentStatusChip({ status }: { status: PaymentStatus }) {
  const { label, icon: Icon, variant } = paymentStatusMeta[status]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
