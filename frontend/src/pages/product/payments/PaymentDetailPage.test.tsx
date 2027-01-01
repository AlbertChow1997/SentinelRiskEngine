import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { createPaymentFixtures } from '@/mocks/fixtures/payments'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

startMockServer()
const payments = createPaymentFixtures(createAssessmentFixtures())

async function open(paymentId: string) {
  const view = renderRoute(`/product/payments/${paymentId}`)
  await screen.findByRole('heading', { level: 1 })
  return view
}

describe('PaymentDetailPage', () => {
  it('shows the timeline, a balanced ledger and the assessment link', async () => {
    const p = payments.find((x) => x.refunds.length > 0)
    if (!p) throw new Error('no refunded payment')
    const { container } = await open(p.id)

    const timeline = screen.getByRole('region', { name: 'Status timeline' })
    expect(within(timeline).getAllByRole('listitem')).toHaveLength(p.statusHistory.length)
    const ledger = screen.getByRole('region', { name: 'Ledger' })
    expect(within(ledger).getAllByText('Balanced')).toHaveLength(2)
    expect(screen.getByRole('region', { name: 'Refunds' })).toHaveTextContent('Succeeded')
    expect(screen.getByRole('link', { name: /View risk assessment/ })).toHaveAttribute(
      'href',
      `/product/assessments/${p.risk?.assessmentId ?? ''}`,
    )
    await expectNoAxeViolations(container)
  })

  it('explains why a payment was declined', async () => {
    const p = payments.find((x) => x.declineReason === 'RISK_DECLINED')
    if (!p) throw new Error('no declined payment')
    await open(p.id)
    expect(screen.getAllByText('Declined by the risk engine').length).toBeGreaterThan(0)
    expect(screen.getByText(/No ledger entries/)).toBeInTheDocument()
  })

  it('says when a payment does not exist', async () => {
    await open('pay_doesnotexistxxxxxxxxx')
    expect(screen.getByRole('heading', { name: 'Payment not found' })).toBeInTheDocument()
  })
})
