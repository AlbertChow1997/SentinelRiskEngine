import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { createPaymentFixtures } from '@/mocks/fixtures/payments'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

startMockServer()
const payments = createPaymentFixtures(createAssessmentFixtures())

describe('PaymentsPage', () => {
  it('lists payments with status and risk, linking to the detail', async () => {
    const { container } = renderRoute('/product/payments')
    const table = await screen.findByRole('table', { name: 'Payments' })
    const first = payments[0]
    if (!first) throw new Error('no payments')
    expect(within(table).getByRole('link', { name: first.id })).toHaveAttribute(
      'href',
      `/product/payments/${first.id}`,
    )
    expect(screen.getByText(`${payments.length} payments`)).toBeInTheDocument()
    await expectNoAxeViolations(container)
  })

  it('filters by status and merchant, keeping the filters in the URL', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/product/payments')
    await screen.findByRole('table', { name: 'Payments' })

    await user.selectOptions(screen.getByLabelText('Status'), 'DECLINED')
    await user.type(screen.getByLabelText('Merchant'), 'merch-002')
    await user.click(screen.getByRole('button', { name: 'Filter' }))

    await waitFor(() =>
      expect(router.state.location.search).toBe('?status=DECLINED&merchantId=merch-002'),
    )
    const expected = payments.filter((p) => p.status === 'DECLINED' && p.merchantId === 'merch-002')
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(
        expected.length + 1,
      ),
    )
  })

  it('is for analysts and admins only', async () => {
    renderRoute('/product/payments', { roles: ['merchant'] })
    expect(await screen.findByText(/You don't have access/)).toBeInTheDocument()
  })
})
