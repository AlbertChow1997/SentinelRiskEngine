import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DecisionBars } from './DecisionBars'

function mixParts(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelector('[data-mix]')?.children ?? []) as HTMLElement[]
}

describe('DecisionBars', () => {
  it('splits one thin bar by share, leaving out decisions with no assessments', () => {
    const { container } = render(<DecisionBars decisions={{ APPROVE: 3, REVIEW: 0, DECLINE: 1 }} />)

    expect(container.querySelector('[data-mix]')).toHaveAttribute('aria-hidden', 'true')
    expect(mixParts(container).map((part) => part.style.flexGrow)).toEqual(['3', '1'])
  })

  it('draws no mix bar when there are no assessments', () => {
    const { container } = render(<DecisionBars decisions={{ APPROVE: 0, REVIEW: 0, DECLINE: 0 }} />)

    expect(container.querySelector('[data-mix]')).toBeNull()
  })
})
