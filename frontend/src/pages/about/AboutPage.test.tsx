import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { renderRoute } from '@/test/renderRoute'

describe('/about', () => {
  it('introduces the three team members with their GitHub and LinkedIn profiles', () => {
    renderRoute('/about')

    for (const [name, handle, linkedin] of [
      ['Jiawei Zhou', 'AlbertChow1997', 'albertchowie'],
      ['Jiajun Xiao', 'jiajunxiao-work', 'jiajun-work'],
      ['Zheng Liu', 'zliu-59', 'laura-liu-8bb530364'],
    ] as const) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: new RegExp(`GitHub profile of ${name}`) }),
      ).toHaveAttribute('href', `https://github.com/${handle}`)
      expect(
        screen.getByRole('link', { name: new RegExp(`LinkedIn profile of ${name}`) }),
      ).toHaveAttribute('href', `https://www.linkedin.com/in/${linkedin}/`)
    }
  })

  it('tells the project story', () => {
    renderRoute('/about')
    expect(screen.getByRole('heading', { level: 2, name: 'The story' })).toBeInTheDocument()
  })

  it('has no axe violations', async () => {
    const { container } = renderRoute('/about')
    await expectNoAxeViolations(container)
  })
})
