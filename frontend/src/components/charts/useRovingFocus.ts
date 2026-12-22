import { useState, type KeyboardEvent } from 'react'

/**
 * Roving tabindex for the marks of one chart: the chart is a single Tab stop, and the arrow
 * keys (plus Home and End) move between its marks. Each focused mark shows its tooltip.
 */
export function useRovingFocus(count: number, orientation: 'horizontal' | 'vertical') {
  const [active, setActive] = useState(0)
  const [prev, next] =
    orientation === 'horizontal' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']

  return (index: number) => ({
    tabIndex: index === Math.min(active, count - 1) ? 0 : -1,
    onFocus: () => setActive(index),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const target =
        event.key === next
          ? Math.min(index + 1, count - 1)
          : event.key === prev
            ? Math.max(index - 1, 0)
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? count - 1
                : null
      if (target === null) return
      event.preventDefault()
      const marks = event.currentTarget.parentElement
        ?.closest('[data-chart]')
        ?.querySelectorAll<HTMLElement>('[data-mark]')
      marks?.[target]?.focus()
    },
  })
}
