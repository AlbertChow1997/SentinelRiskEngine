import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createAssessmentFixtures } from '@/mocks/fixtures/assessments'
import { createPaymentFixtures } from '@/mocks/fixtures/payments'
import { MOCK_MERCHANT } from '@/mocks/gatewayHandlers'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()
const assessments = createAssessmentFixtures()
const ownPayments = createPaymentFixtures(assessments).filter((p) => p.merchantId === MOCK_MERCHANT)

describe('ProductPage', () => {
  it('provisions a merchant on first visit and lists their latest payments', async () => {
    const provisioned: string[] = []
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname === '/api/v1/merchants/me') provisioned.push(request.method)
    })
    const { container } = renderRoute('/product', { roles: ['merchant'] })

    expect(
      await screen.findByText(new RegExp(`Merchant account ${MOCK_MERCHANT}`)),
    ).toBeInTheDocument()
    expect(provisioned).toEqual(['POST'])
    const business = screen.getByRole('region', { name: 'Your business' })
    expect(within(business).getByRole('link', { name: /Demo checkout/ })).toHaveAttribute(
      'href',
      '/product/checkout',
    )
    expect(
      await within(business).findByText(ownPayments[0]?.merchantReference ?? '', { exact: false }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Risk operations' })).not.toBeInTheDocument()
    await expectNoAxeViolations(container)
    server.events.removeAllListeners()
  })

  it('shows analysts the review work with the queue size', async () => {
    renderRoute('/product', { roles: ['analyst'] })
    const pending = assessments.filter((a) => a.status === 'PENDING_REVIEW').length
    expect(
      await screen.findByText(`${pending} held payments waiting for an analyst.`),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your business' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Developers' })).not.toBeInTheDocument()
  })

  it('gives admins every section', async () => {
    renderRoute('/product', { roles: ['admin'] })
    await screen.findByRole('heading', { name: 'Welcome, demo-admin' })
    for (const name of ['Your business', 'Risk operations', 'Developers']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
  })
})

describe('role-based dashboard', () => {
  it('shows merchants their own payments', async () => {
    renderRoute('/dashboard', { roles: ['merchant'] })
    expect(await screen.findByRole('heading', { name: 'Your payments' })).toBeInTheDocument()
    expect(await screen.findByText('Approval rate')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Declines by reason' })).toBeInTheDocument()
  })

  it('shows analysts the risk analytics', async () => {
    renderRoute('/dashboard', { roles: ['analyst'] })
    expect(await screen.findByRole('heading', { name: 'Risk analytics' })).toBeInTheDocument()
  })

  it('points developer-only accounts to the LLM Console', async () => {
    renderRoute('/dashboard', { roles: ['developer'] })
    expect(await screen.findByRole('link', { name: 'LLM Console' })).toHaveAttribute(
      'href',
      '/internal/llm',
    )
  })
})
