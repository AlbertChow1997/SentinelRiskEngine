import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderRoute } from '@/test/renderRoute'
import { expectNoAxeViolations } from '@/test/axe'
import { STAGE_INTERVAL_MS } from './SamplePage'

describe('/sample', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('offers the five scenarios with the first one selected', () => {
    renderRoute('/sample')

    const group = screen.getByRole('group', { name: 'Choose a scenario' })
    expect(within(group).getAllByRole('radio')).toHaveLength(5)
    expect(screen.getByRole('radio', { name: /Normal payment/ })).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent('Normal payment: ready. 5 steps.')
  })

  it('steps through a scenario to its decision', async () => {
    const user = userEvent.setup()
    renderRoute('/sample')

    const next = screen.getByRole('button', { name: 'Next step' })
    await user.click(next)
    expect(screen.getByRole('status')).toHaveTextContent('Step 1 of 5: Payment gateway.')
    expect(screen.getByText('tok_demo_visa')).toBeInTheDocument()

    for (let i = 0; i < 4; i += 1) await user.click(next)
    expect(screen.getByRole('status')).toHaveTextContent('Approved automatically.')
    expect(next).toBeDisabled()
    expect(screen.getByText(/Not generated/)).toBeInTheDocument()
  })

  it('shows the advisory label and the analyst step in the review scenario', async () => {
    const user = userEvent.setup()
    renderRoute('/sample')

    await user.click(screen.getByRole('radio', { name: /Review, then approve/ }))
    const next = screen.getByRole('button', { name: 'Next step' })
    for (let i = 0; i < 6; i += 1) await user.click(next)

    expect(screen.getByText('AI-generated, advisory')).toBeInTheDocument()
    expect(screen.getByText('round(0.5 × 20 + 0.5 × 66) = 43')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Approved after analyst review.')
  })

  it('plays automatically and can be paused', () => {
    vi.useFakeTimers()
    renderRoute('/sample')

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    act(() => vi.advanceTimersByTime(STAGE_INTERVAL_MS * 2))
    expect(screen.getByRole('status')).toHaveTextContent('Step 2 of 5')

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    act(() => vi.advanceTimersByTime(STAGE_INTERVAL_MS * 3))
    expect(screen.getByRole('status')).toHaveTextContent('Step 2 of 5')
  })

  it('makes no network requests', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const user = userEvent.setup()
    renderRoute('/sample')
    for (let i = 0; i < 5; i += 1)
      await user.click(screen.getByRole('button', { name: 'Next step' }))
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('has no axe violations when finished', async () => {
    const user = userEvent.setup()
    const { container } = renderRoute('/sample')
    await user.click(screen.getByRole('radio', { name: /Burst of payments/ }))
    for (let i = 0; i < 5; i += 1)
      await user.click(screen.getByRole('button', { name: 'Next step' }))
    await expectNoAxeViolations(container)
  })
})
