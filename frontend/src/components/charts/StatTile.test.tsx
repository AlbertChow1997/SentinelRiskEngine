import { render, screen } from '@testing-library/react'
import { Activity } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { StatTile } from './StatTile'

describe('StatTile', () => {
  it('reads as label, value and detail, with the icon and the visual hidden', async () => {
    const { container } = render(
      <dl>
        <StatTile
          icon={Activity}
          label="Assessments"
          value="39"
          detail="Payments scored"
          visual={<div data-testid="visual" />}
        />
      </dl>,
    )

    expect(screen.getByRole('term')).toHaveTextContent(/^Assessments$/)
    expect(screen.getByRole('term').querySelector('svg')?.closest('[aria-hidden]')).not.toBeNull()
    expect(screen.getByTestId('visual').closest('dd')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getAllByRole('definition').map((d) => d.textContent)).toEqual([
      '39',
      'Payments scored',
    ])
    await expectNoAxeViolations(container)
  })
})
