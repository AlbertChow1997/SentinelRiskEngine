import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { renderRoute } from '@/test/renderRoute'

describe('/about', () => {
  it('introduces the three team members with their GitHub profiles', () => {
    renderRoute('/about')

    for (const [name, handle] of [
      ['Jiawei Zhou', 'AlbertChow1997'],
      ['Jiajun Xiao', 'jiajunxiao-work'],
      ['Zheng Liu', 'zliu-59'],
    ] as const) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: new RegExp(`GitHub profile of ${name}`) }),
      ).toHaveAttribute('href', `https://github.com/${handle}`)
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
