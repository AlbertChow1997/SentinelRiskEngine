// State machine for the /sample scenario player. `step` counts revealed stages: 0 means nothing
// has run yet and `stageCount` means the scenario has reached its outcome.

export interface PlayerState {
  scenarioId: string
  step: number
  playing: boolean
}

export type PlayerAction =
  | { type: 'select'; scenarioId: string }
  | { type: 'play'; stageCount: number }
  | { type: 'pause' }
  | { type: 'next'; stageCount: number }
  | { type: 'tick'; stageCount: number }
  | { type: 'restart' }

export function initialPlayerState(scenarioId: string): PlayerState {
  return { scenarioId, step: 0, playing: false }
}

function advance(state: PlayerState, stageCount: number): PlayerState {
  const step = Math.min(stageCount, state.step + 1)
  return { ...state, step, playing: state.playing && step < stageCount }
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'select':
      return initialPlayerState(action.scenarioId)
    case 'play':
      // Playing a finished scenario starts it again from the first stage.
      return { ...state, step: state.step >= action.stageCount ? 0 : state.step, playing: true }
    case 'pause':
      return { ...state, playing: false }
    case 'next':
      return advance(state, action.stageCount)
    case 'tick':
      return state.playing ? advance(state, action.stageCount) : state
    case 'restart':
      return { ...state, step: 0, playing: false }
  }
}
