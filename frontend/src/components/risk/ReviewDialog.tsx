import { useId, useState, type FormEvent, type RefObject } from 'react'
import { ApiError, isConflict } from '@/api/errors'
import { useReviewAssessment } from '@/api/hooks/useReviewAssessment'
import type { ReviewRequest, RiskAssessment } from '@/api/types'
import { useReviewer } from '@/auth/useReviewer'
import { InsightPanel } from '@/components/insights/InsightPanel'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatMoney } from '@/lib/format'

export type ReviewDecision = ReviewRequest['decision']
export const NOTE_MAX_LENGTH = 500 // contracts/openapi-risk-engine-v1.yaml ReviewRequest.note

interface ReviewDialogProps {
  assessment: RiskAssessment
  /** The decision the analyst clicked; it can still be changed in the dialog. */
  decision: ReviewDecision
  open: boolean
  onOpenChange: (open: boolean) => void
  onReviewed: (reviewed: RiskAssessment) => void
  /** Where focus goes when the dialog closes: the button that opened it, if still on screen. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

/**
 * Confirms an analyst's decision on a REVIEW case. The dialog is mounted fresh each time it
 * opens, so a previous note or error never carries over to the next case.
 */
export function ReviewDialog(props: ReviewDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <ReviewForm {...props} />}
    </Dialog>
  )
}

function ReviewForm({
  assessment,
  decision: initial,
  onOpenChange,
  onReviewed,
  returnFocusRef,
}: ReviewDialogProps) {
  const reviewer = useReviewer()
  const review = useReviewAssessment()
  const [decision, setDecision] = useState<ReviewDecision>(initial)
  const [note, setNote] = useState('')
  const noteId = useId()
  const errorId = useId()

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = note.trim()
    review.mutate(
      {
        assessmentId: assessment.assessmentId,
        body: { decision, reviewer, ...(trimmed ? { note: trimmed } : {}) },
      },
      { onSuccess: onReviewed },
    )
  }

  const error = review.error
  const conflict = isConflict(error)
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  const verb = decision === 'APPROVE' ? 'Approve' : 'Decline'

  return (
    <DialogContent
      onCloseAutoFocus={(event) => {
        const target = returnFocusRef?.current
        if (target?.isConnected) {
          event.preventDefault()
          target.focus()
        }
      }}
    >
      <DialogTitle>Review transaction {assessment.transactionId}</DialogTitle>
      <DialogDescription>
        {formatMoney(assessment.amount, assessment.currency)} · customer {assessment.customerId} ·
        risk score {assessment.riskScore}. Your decision is final and is recorded in the audit
        trail.
      </DialogDescription>

      {!conflict && <InsightPanel assessmentId={assessment.assessmentId} compact />}

      {conflict ? (
        <>
          <div role="alert" className="rounded-xl border border-risk-medium/40 p-4 text-sm">
            <p className="font-semibold">This case was already reviewed.</p>
            <p className="mt-1 text-muted-foreground">
              Someone else decided it first. The list has been refreshed.
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => onOpenChange(false)}>Close</Button>
          </DialogFooter>
        </>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Decision</legend>
            {(['APPROVE', 'DECLINE'] as const).map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="decision"
                  value={option}
                  checked={decision === option}
                  onChange={() => setDecision(option)}
                  className="size-4 accent-current"
                />
                {option === 'APPROVE' ? 'Approve the payment' : 'Decline the payment'}
              </label>
            ))}
            {fieldErrors.decision && (
              <p className="text-sm text-destructive">Decision {fieldErrors.decision}.</p>
            )}
          </fieldset>

          <div className="grid gap-1">
            <label htmlFor={noteId} className="text-sm font-medium">
              Note <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={noteId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX_LENGTH}
              rows={3}
              aria-describedby={`${noteId}-count`}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            />
            <p id={`${noteId}-count`} className="text-right text-xs text-muted-foreground">
              {note.length} / {NOTE_MAX_LENGTH}
            </p>
            {fieldErrors.note && (
              <p className="text-sm text-destructive">Note {fieldErrors.note}.</p>
            )}
          </div>

          <p className="text-xs text-muted-foreground">Recorded as {reviewer}.</p>

          {error && !conflict && (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              The review was not saved: {error.message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={decision === 'DECLINE' ? 'destructive' : 'default'}
              disabled={review.isPending}
              aria-describedby={error ? errorId : undefined}
            >
              {review.isPending ? 'Saving…' : `${verb} payment`}
            </Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  )
}
