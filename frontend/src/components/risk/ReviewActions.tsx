import { useRef, useState } from 'react'
import type { RiskAssessment } from '@/api/types'
import { Button } from '@/components/ui/button'
import { ReviewDialog, type ReviewDecision } from './ReviewDialog'

interface ReviewActionsProps {
  assessment: RiskAssessment
  onReviewed?: (reviewed: RiskAssessment) => void
}

/** Approve / Decline buttons for one pending case; each opens the confirmation dialog. */
export function ReviewActions({ assessment, onReviewed }: ReviewActionsProps) {
  const [decision, setDecision] = useState<ReviewDecision | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const openWith = (choice: ReviewDecision, button: HTMLButtonElement) => {
    opener.current = button
    setDecision(choice)
  }

  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => openWith('APPROVE', event.currentTarget)}
        aria-label={`Approve ${assessment.transactionId}`}
      >
        Approve
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => openWith('DECLINE', event.currentTarget)}
        aria-label={`Decline ${assessment.transactionId}`}
      >
        Decline
      </Button>
      <ReviewDialog
        assessment={assessment}
        decision={decision ?? 'APPROVE'}
        open={decision !== null}
        returnFocusRef={opener}
        onOpenChange={(open) => {
          if (!open) setDecision(null)
        }}
        onReviewed={(reviewed) => {
          setDecision(null)
          onReviewed?.(reviewed)
        }}
      />
    </div>
  )
}
