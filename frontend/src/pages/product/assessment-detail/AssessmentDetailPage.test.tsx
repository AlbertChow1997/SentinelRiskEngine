import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { RiskAssessment } from '@/api/types'
import { DEMO_REVIEWER } from '@/auth/useReviewer'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()

const fixtures = createAssessmentFixtures()

function fixture(predicate: (a: RiskAssessment) => boolean): RiskAssessment {
  const found = fixtures.find(predicate)
  if (!found) throw new Error('no fixture matches')
  return found
}

async function open(a: RiskAssessment) {
  const view = renderRoute(`/product/assessments/${a.assessmentId}`)
  await screen.findByRole('heading', { level: 1, name: `Transaction ${a.transactionId}` })
  return view
}

describe('AssessmentDetailPage', () => {
  it('shows the transaction and the score breakdown', async () => {
    const a = fixture((x) => !x.degraded && x.mlScore != null)
    await open(a)

    const scores = screen.getByRole('region', { name: 'Score breakdown' })
    expect(within(scores).getByText(String(a.ruleScore))).toBeInTheDocument()
    expect(within(scores).getByText(String(a.mlScore))).toBeInTheDocument()
    expect(within(scores).getByText(`model ${a.modelVersion ?? ''}`)).toBeInTheDocument()
    expect(screen.queryByText('Degraded assessment.')).not.toBeInTheDocument()

    const transaction = screen.getByRole('region', { name: 'Transaction' })
    expect(within(transaction).getByText(a.customerId)).toBeInTheDocument()
  })

  it('lists every rule hit with its score impact', async () => {
    const a = fixture((x) => x.ruleHits.length > 0)
    await open(a)

    const rules = screen.getByRole('region', { name: 'Rule hits' })
    for (const hit of a.ruleHits) {
      const row = within(rules).getByText(hit.code).closest('tr')
      expect(row).toHaveTextContent(`+${hit.scoreImpact}`)
    }
  })

  it('explains a hard decline', async () => {
    await open(fixture((x) => x.ruleHits.some((hit) => hit.hardDecline)))

    expect(screen.getByText('Hard decline')).toBeInTheDocument()
    expect(screen.getByText(/declined whatever the score/)).toBeInTheDocument()
  })

  it('flags a degraded assessment and shows no ML factors', async () => {
    await open(fixture((x) => x.degraded))

    expect(screen.getByText('Degraded assessment.')).toBeInTheDocument()
    const scores = screen.getByRole('region', { name: 'Score breakdown' })
    expect(within(scores).getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByText('No ML factors: the ML scorer was unavailable.')).toBeInTheDocument()
  })

  it('shows ML factors with their direction in words', async () => {
    const a = fixture((x) => x.mlFactors.length > 0)
    await open(a)

    const factors = screen.getByRole('region', { name: 'ML factors' })
    expect(within(factors).getAllByRole('listitem')).toHaveLength(a.mlFactors.length)
    expect(within(factors).getAllByText(/Raises risk|Lowers risk/)).toHaveLength(a.mlFactors.length)
  })

  it('shows the analyst review and the audit trail', async () => {
    const a = fixture((x) => x.review != null)
    await open(a)

    const review = screen.getByRole('region', { name: 'Review' })
    expect(within(review).getByText(a.review?.reviewer ?? '')).toBeInTheDocument()

    const audit = screen.getByRole('region', { name: 'Audit trail' })
    expect(await within(audit).findByText('Reviewed')).toBeInTheDocument()
    expect(within(audit).getByText('Assessed')).toBeInTheDocument()
  })

  it('says a pending case is waiting for an analyst', async () => {
    await open(fixture((x) => x.status === 'PENDING_REVIEW'))

    expect(screen.getByText(/Waiting for an analyst/)).toBeInTheDocument()
  })

  it('shows not found for an unknown ID without retrying', async () => {
    renderRoute('/product/assessments/00000000-0000-4000-8000-000000000000')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Assessment not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All assessments' })).toHaveAttribute(
      'href',
      '/product/assessments',
    )
  })

  it('has no axe violations', async () => {
    const { container } = await open(fixture((x) => x.review != null && x.ruleHits.length > 0))
    await within(screen.getByRole('region', { name: 'Audit trail' })).findByText('Reviewed')
    await expectNoAxeViolations(container)
  })
})

describe('AssessmentDetailPage review actions', () => {
  it('reviews a pending case from the detail page', async () => {
    const user = userEvent.setup()
    await open(fixture((x) => x.status === 'PENDING_REVIEW'))

    const review = screen.getByRole('region', { name: 'Review' })
    await user.click(within(review).getByRole('button', { name: /^Decline / }))
    await user.click(screen.getByRole('button', { name: 'Decline payment' }))

    expect(await within(review).findByText(DEMO_REVIEWER)).toBeInTheDocument()
    expect(within(review).getByText('Decline')).toBeInTheDocument()
    const audit = screen.getByRole('region', { name: 'Audit trail' })
    expect(await within(audit).findByText('Reviewed')).toBeInTheDocument()
  })

  it("shows the AI case summary next to the engine's own evidence", async () => {
    await open(fixture((x) => x.decision === 'REVIEW'))
    expect(await screen.findByRole('region', { name: 'AI case summary' })).toHaveTextContent(
      'AI-generated, advisory',
    )
  })

  it('still shows the assessment when the LLM service is down', async () => {
    server.use(http.get('*/api/v1/insights/:id', () => HttpResponse.error()))
    const a = fixture((x) => x.ruleHits.length > 0)
    await open(a)
    expect(screen.getByRole('region', { name: 'Rule hits' })).toBeInTheDocument()
    expect(
      await screen.findByText(/The AI summary is unavailable/, {}, { timeout: 3000 }),
    ).toBeInTheDocument()
  })
})
