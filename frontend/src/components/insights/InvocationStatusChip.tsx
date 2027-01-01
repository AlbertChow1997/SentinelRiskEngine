import type { InvocationStatus } from '@/api/types'
import { Badge } from '@/components/ui/badge'
import { invocationStatusMeta } from './insightMeta'

/** An LLM call's outcome, as icon + text, never by colour alone. */
export function InvocationStatusChip({ status }: { status: InvocationStatus }) {
  const { label, icon: Icon, variant } = invocationStatusMeta[status]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
