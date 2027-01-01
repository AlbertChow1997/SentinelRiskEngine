import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { InvocationStatus } from '@/api/types'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { createInvocationFixtures } from '@/mocks/fixtures/invocations'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

startMockServer()

const invocations = createInvocationFixtures(createAssessmentFixtures())

function withStatus(status: InvocationStatus) {
  const found = invocations.find((x) => x.status === status)
  if (!found) throw new Error(`no ${status} fixture`)
  return found
}

async function open(id: string) {
  const view = renderRoute(`/internal/llm/invocations/${id}`)
  await screen.findByRole('heading', { level: 1 })
  return view
}

describe('InvocationDetailPage', () => {
  it('puts the prompt next to the raw response and shows the parsed output', async () => {
    const inv = withStatus('SUCCESS')
    const { container } = await open(inv.invocationId)

    expect(screen.getByRole('region', { name: 'Rendered prompt' })).toHaveTextContent(`riskScore:`)
    expect(screen.getByRole('region', { name: 'Raw response' })).toHaveTextContent('"summary"')
    const parsed = screen.getByRole('region', { name: 'Parsed output' })
    expect(within(parsed).getByText(inv.parsedOutput?.summary ?? '')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: inv.assessmentId })).toHaveAttribute(
      'href',
      `/product/assessments/${inv.assessmentId}`,
    )
    await expectNoAxeViolations(container)
  })

  it('lists the validation errors of an invalid output', async () => {
    const inv = withStatus('INVALID_OUTPUT')
    await open(inv.invocationId)

    const errors = screen.getByRole('region', { name: 'Validation errors' })
    for (const error of inv.validationErrors) {
      expect(within(errors).getByText(error)).toBeInTheDocument()
    }
    expect(screen.getByText(/No parsed output/)).toBeInTheDocument()
  })

  it('explains a provider error without a response', async () => {
    const inv = withStatus('ERROR')
    await open(inv.invocationId)

    expect(screen.getByText(inv.errorMessage ?? '')).toBeInTheDocument()
    expect(screen.getByText(/No response: the provider call failed/)).toBeInTheDocument()
  })

  it('shows the analyst feedback', async () => {
    const inv = invocations.find((x) => x.feedback.length > 0)
    if (!inv) throw new Error('no fixture with feedback')
    await open(inv.invocationId)
    const feedback = screen.getByRole('region', { name: 'Analyst feedback' })
    expect(within(feedback).getByText(inv.feedback[0]?.comment ?? '')).toBeInTheDocument()
  })

  it('says when an invocation does not exist', async () => {
    await open('99999999-9999-4999-8999-999999999999')
    expect(screen.getByRole('heading', { name: 'Invocation not found' })).toBeInTheDocument()
  })
})
