import { describe, expect, it } from 'vitest'
import { initialPlayerState, playerReducer, type PlayerState } from './player'

const stageCount = 3
const at = (step: number, playing = false): PlayerState => ({ scenarioId: 'normal', step, playing })

describe('playerReducer', () => {
  it('starts idle at step 0', () => {
    expect(initialPlayerState('burst')).toEqual({ scenarioId: 'burst', step: 0, playing: false })
  })

  it('steps forward and stops at the last stage', () => {
    expect(playerReducer(at(0), { type: 'next', stageCount }).step).toBe(1)
    expect(playerReducer(at(3), { type: 'next', stageCount }).step).toBe(3)
  })

  it('advances on ticks only while playing and stops playing at the end', () => {
    expect(playerReducer(at(1), { type: 'tick', stageCount })).toEqual(at(1))
    expect(playerReducer(at(1, true), { type: 'tick', stageCount })).toEqual(at(2, true))
    expect(playerReducer(at(2, true), { type: 'tick', stageCount })).toEqual(at(3, false))
  })

  it('replays a finished scenario from the start', () => {
    expect(playerReducer(at(3), { type: 'play', stageCount })).toEqual(at(0, true))
    expect(playerReducer(at(1), { type: 'play', stageCount })).toEqual(at(1, true))
  })

  it('pauses, restarts and resets on a new scenario', () => {
    expect(playerReducer(at(2, true), { type: 'pause' })).toEqual(at(2))
    expect(playerReducer(at(2, true), { type: 'restart' })).toEqual(at(0))
    expect(playerReducer(at(2, true), { type: 'select', scenarioId: 'burst' })).toEqual({
      scenarioId: 'burst',
      step: 0,
      playing: false,
    })
  })
})
