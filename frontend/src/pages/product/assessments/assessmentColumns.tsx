import { createColumnHelper, rowSortingFeature, tableFeatures } from '@tanstack/react-table'
import { Link } from 'react-router'
import type { AssessmentStatus, RiskAssessment } from '@/api/types'
import { DecisionChip } from '@/components/risk/DecisionChip'
import { ScoreBadge } from '@/components/risk/ScoreBadge'
import { Badge } from '@/components/ui/badge'
import { formatDateTime, formatMoney } from '@/lib/format'

// Sorting is registered for its state and header APIs only; the server sorts (manualSorting).
export const assessmentTableFeatures = tableFeatures({ rowSortingFeature })

export const statusLabel: Record<AssessmentStatus, string> = {
  AUTO_DECIDED: 'Auto-decided',
  PENDING_REVIEW: 'Pending review',
  REVIEWED: 'Reviewed',
}

const column = createColumnHelper<typeof assessmentTableFeatures, RiskAssessment>()

// Column ids for sortable columns match the API's sort fields (assessmentSearch.SORT_FIELDS).
export const assessmentColumns = column.columns([
  column.accessor('assessedAt', {
    header: 'Assessed',
    cell: (info) => (
      <time
        dateTime={info.getValue()}
        title={`${formatDateTime(info.getValue(), 'UTC')} UTC`}
        className="whitespace-nowrap"
      >
        {formatDateTime(info.getValue())}
      </time>
    ),
  }),
  column.accessor('transactionId', {
    header: 'Transaction',
    enableSorting: false,
    cell: (info) => (
      <Link
        to={`/product/assessments/${info.row.original.assessmentId}`}
        className="font-medium text-brand underline-offset-4 hover:underline"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  column.accessor('customerId', { header: 'Customer', enableSorting: false }),
  column.accessor('amount', {
    header: 'Amount',
    cell: (info) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatMoney(info.getValue(), info.row.original.currency)}
      </span>
    ),
  }),
  column.accessor('riskScore', {
    header: 'Risk score',
    cell: (info) => (
      <span className="flex flex-wrap items-center gap-1">
        <ScoreBadge score={info.getValue()} />
        {info.row.original.degraded && (
          <Badge variant="outline" title="The ML scorer was unavailable; rules only.">
            Rules only
          </Badge>
        )}
      </span>
    ),
  }),
  column.accessor('decision', {
    header: 'Decision',
    enableSorting: false,
    cell: (info) => <DecisionChip decision={info.getValue()} />,
  }),
  column.accessor('status', {
    header: 'Status',
    enableSorting: false,
    cell: (info) => statusLabel[info.getValue()],
  }),
])
