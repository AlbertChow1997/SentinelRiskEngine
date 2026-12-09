import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DecisionChip } from './DecisionChip'

describe('DecisionChip', () => {
  it.each([
    ['APPROVE', 'Approve'],
    ['REVIEW', 'Review'],
    ['DECLINE', 'Decline'],
  ] as const)('labels %s with text, not colour alone', (decision, label) => {
    render(<DecisionChip decision={decision} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})
