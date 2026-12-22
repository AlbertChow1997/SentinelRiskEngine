import { describe, expect, it } from 'vitest'
import { niceTicks } from './niceTicks'

describe('niceTicks', () => {
  it('uses 1, 2 or 5 steps and ends at or above the maximum', () => {
    expect(niceTicks(12)).toEqual([0, 5, 10, 15])
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8])
    expect(niceTicks(40)).toEqual([0, 10, 20, 30, 40])
    expect(niceTicks(1_230)).toEqual([0, 500, 1_000, 1_500])
  })

  it('keeps whole-number steps for small counts and handles an empty axis', () => {
    expect(niceTicks(1)).toEqual([0, 1])
    expect(niceTicks(3)).toEqual([0, 1, 2, 3])
    expect(niceTicks(0)).toEqual([0, 1])
  })
})
