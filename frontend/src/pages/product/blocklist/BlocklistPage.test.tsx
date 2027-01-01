import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()

const table = () => screen.findByRole('table', { name: 'Blocked IDs' })

describe('BlocklistPage', () => {
  it('lists blocked IDs and filters by type in the URL', async () => {
    const user = userEvent.setup()
    const { container, router } = renderRoute('/product/blocklist')
    expect(within(await table()).getByText('cust-blocked-001')).toBeInTheDocument()
    expect(screen.getByText('3 blocked IDs')).toBeInTheDocument()
    await expectNoAxeViolations(container)

    await user.click(screen.getByRole('link', { name: 'Merchants' }))
    await waitFor(() => expect(router.state.location.search).toBe('?type=MERCHANT'))
    await waitFor(() =>
      expect(within(screen.getByRole('table')).queryByText('cust-blocked-001')).toBeNull(),
    )
    expect(within(screen.getByRole('table')).getByText('merch-blocked-001')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Merchants' })).toHaveAttribute('aria-current', 'page')
  })

  it('blocks a new ID, recording the signed-in analyst', async () => {
    const user = userEvent.setup()
    renderRoute('/product/blocklist', { roles: ['analyst'] })
    await table()
    await user.type(screen.getByLabelText('ID'), 'cust-777')
    await user.type(screen.getByLabelText('Reason (optional)'), 'Chargeback ring')
    await user.click(screen.getByRole('button', { name: 'Block' }))

    expect(await screen.findByText('Blocked customer cust-777.')).toBeInTheDocument()
    const row = within(await table())
      .getByText('cust-777')
      .closest('tr')
    if (!row) throw new Error('row missing')
    expect(within(row).getByText('Chargeback ring')).toBeInTheDocument()
    expect(within(row).getByText('by demo-analyst')).toBeInTheDocument()
    expect(screen.getByLabelText('ID')).toHaveValue('')
  })

  it('refuses personal data and shows the 409 for a duplicate', async () => {
    const user = userEvent.setup()
    renderRoute('/product/blocklist')
    await table()
    await user.type(screen.getByLabelText('ID'), 'jane@example.com')
    await user.click(screen.getByRole('button', { name: 'Block' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/not a name or email/)
    expect(screen.getByLabelText('ID')).toHaveAttribute('aria-invalid', 'true')

    await user.clear(screen.getByLabelText('ID'))
    await user.type(screen.getByLabelText('ID'), 'cust-blocked-001')
    await user.click(screen.getByRole('button', { name: 'Block' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'cust-blocked-001 is already on the blocklist.',
    )
  })

  it('removes an entry at once and restores it when the call fails', async () => {
    const user = userEvent.setup()
    renderRoute('/product/blocklist')
    await table()
    await user.click(
      screen.getByRole('button', { name: 'Remove cust-blocked-002 from the blocklist' }),
    )
    expect(screen.queryByText('cust-blocked-002')).not.toBeInTheDocument()
    expect(screen.getByText('Removed cust-blocked-002 from the blocklist.')).toBeInTheDocument()

    server.use(
      http.delete('*/api/v1/blocklist/:entryId', () =>
        HttpResponse.json({ title: 'Server error', status: 500 }, { status: 500 }),
      ),
    )
    await user.click(
      screen.getByRole('button', { name: 'Remove cust-blocked-001 from the blocklist' }),
    )
    expect(
      await screen.findByText('cust-blocked-001 could not be removed. It is still blocked.'),
    ).toBeInTheDocument()
    expect(await screen.findByText('cust-blocked-001')).toBeInTheDocument()
  })

  it('is for analysts only', async () => {
    renderRoute('/product/blocklist', { roles: ['merchant'] })
    expect(
      await screen.findByRole('heading', { name: "You don't have access to this page" }),
    ).toBeInTheDocument()
  })
})
