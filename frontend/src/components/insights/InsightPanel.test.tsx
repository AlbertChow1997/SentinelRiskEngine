import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/lib/queryClient'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { createInvocationFixtures } from '@/mocks/fixtures/invocations'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { InsightPanel } from './InsightPanel'

const server = startMockServer()

const invocations = createInvocationFixtures(createAssessmentFixtures())
const withInsight = invocations.find((x) => x.status === 'SUCCESS' && x.parsedOutput)
if (!withInsight?.parsedOutput) throw new Error('no SUCCESS fixture')
const output = withInsight.parsedOutput

function renderPanel(assessmentId: string, compact = false) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <InsightPanel assessmentId={assessmentId} compact={compact} />
    </QueryClientProvider>,
  )
}

describe('InsightPanel', () => {
  it('shows the summary, labelled AI-generated and advisory', async () => {
    const { container } = renderPanel(withInsight.assessmentId)

    expect(await screen.findByText(output.summary)).toBeInTheDocument()
    expect(screen.getByText('AI-generated, advisory')).toBeInTheDocument()
    expect(screen.getByText('Suggestion')).toBeInTheDocument()
    for (const signal of output.keySignals) expect(screen.getByText(signal)).toBeInTheDocument()
    await expectNoAxeViolations(container)
  })

  it('treats a missing insight as a normal state', async () => {
    const none = '99999999-9999-4999-8999-999999999999'
    renderPanel(none)
    expect(await screen.findByText(/No AI summary for this case/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says the page still works when the LLM service fails', async () => {
    server.use(http.get('*/api/v1/insights/:id', () => HttpResponse.json({}, { status: 503 })))
    renderPanel(withInsight.assessmentId)
    expect(
      await screen.findByText(/The AI summary is unavailable right now/, {}, { timeout: 3000 }),
    ).toBeInTheDocument()
  })

  it('leaves feedback out of the compact version', async () => {
    renderPanel(withInsight.assessmentId, true)
    expect(await screen.findByText(output.summary)).toBeInTheDocument()
    expect(screen.queryByText('Was this summary helpful?')).not.toBeInTheDocument()
  })

  it('shows a rating at once and records a comment', async () => {
    const user = userEvent.setup()
    renderPanel(withInsight.assessmentId)
    const helpful = await screen.findByRole('button', { name: 'Helpful' })

    await user.click(helpful)
    expect(helpful).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText(/your rating was recorded/)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Tell us why/), 'Matches the rule hits')
    await user.click(screen.getByRole('button', { name: 'Send comment' }))
    expect(await screen.findByText('Thanks, your comment was recorded.')).toBeInTheDocument()
  })

  it('rolls the rating back when it cannot be saved', async () => {
    server.use(
      http.post('*/api/v1/llm/invocations/:id/feedback', () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Error', status: 500, detail: 'Database unavailable' },
          { status: 500 },
        ),
      ),
    )
    const user = userEvent.setup()
    renderPanel(withInsight.assessmentId)
    const notHelpful = await screen.findByRole('button', { name: 'Not helpful' })

    await user.click(notHelpful)
    expect(await screen.findByText(/was not saved: Database unavailable/)).toBeInTheDocument()
    expect(notHelpful).toHaveAttribute('aria-pressed', 'false')
  })
})
