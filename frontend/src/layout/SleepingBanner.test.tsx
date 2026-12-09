import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { DEMO_HOURS } from '@/lib/demoSchedule'
import { expectNoAxeViolations } from '@/test/axe'
import { SleepingBanner } from './SleepingBanner'

let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, 'fetch')
})
afterEach(() => fetchSpy.mockRestore())

const up = () => new Response(JSON.stringify({ status: 'UP' }), { status: 200 })

function renderBanner(local = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <SleepingBanner local={local} />
    </QueryClientProvider>,
  )
  return { ...view, client }
}

describe('SleepingBanner', () => {
  it('tells visitors when the demo runs while the backend does not answer', async () => {
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'))
    const { container } = renderBanner()

    // The live region is there from the start, so the text arrives as an announcement.
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    await waitFor(() => expect(region).toHaveTextContent('Demo environment is sleeping.'))
    expect(region).toHaveTextContent(`To save cost it runs ${DEMO_HOURS}.`)
    expect(region).toHaveTextContent('The interactive sample works at any time.')
    await expectNoAxeViolations(container)
  })

  it('shows nothing while the backend is up', async () => {
    fetchSpy.mockResolvedValue(up())
    const { client } = renderBanner()

    await waitFor(() => expect(client.getQueryState(['health'])?.status).toBe('success'))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('goes away once the backend wakes up', async () => {
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'))
    const { client } = renderBanner()
    await screen.findByText('Demo environment is sleeping.')

    fetchSpy.mockResolvedValue(up())
    await client.refetchQueries({ queryKey: ['health'] })

    await waitFor(() => expect(screen.getByRole('status')).toBeEmptyDOMElement())
  })

  it('explains how to start the backend in local development', async () => {
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'))
    renderBanner(true)

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'The risk engine is not answering. Start the local stack with make up.',
      ),
    )
  })
})
