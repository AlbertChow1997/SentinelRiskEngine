import { Check, Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useReducer } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { initialPlayerState, playerReducer } from './player'
import { findScenario, scenarios, stagesFor, stageTitles } from './scenarios'
import { scoreAssessment } from './scoring'
import { outcomeText } from './outcome'
import { StageDetails } from './StageDetails'

/** Milliseconds between stages while playing. */
export const STAGE_INTERVAL_MS = 1600

// Interactive demo from DESIGN.md §8.8.2. Runs fully in the browser on bundled mock data.
export function SamplePage() {
  const [state, dispatch] = useReducer(playerReducer, 'normal', initialPlayerState)
  const reduceMotion = useReducedMotion()

  const scenario = findScenario(state.scenarioId)
  const stages = stagesFor(scenario)
  const stageCount = stages.length
  const result = scoreAssessment(scenario.ruleHits, scenario.ml.score)
  const finished = state.step >= stageCount

  useEffect(() => {
    if (!state.playing) return
    const timer = window.setInterval(
      () => dispatch({ type: 'tick', stageCount }),
      STAGE_INTERVAL_MS,
    )
    return () => window.clearInterval(timer)
  }, [state.playing, stageCount])

  const status =
    state.step === 0
      ? `${scenario.title}: ready. ${stageCount} steps.`
      : finished
        ? `${scenario.title}: ${outcomeText(scenario, result)}`
        : `Step ${state.step} of ${stageCount}: ${stageTitles[stages[state.step - 1] ?? 'gateway']}.`

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <header className="max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight">Watch a payment get decided</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Pick a scenario and play it step by step: the gateway accepts the payment, the risk rules
          and the ML model score it, an AI summary explains it, and the engine decides. Everything
          runs in your browser on mock data.
        </p>
      </header>

      <div className="mt-12 grid gap-8 lg:grid-cols-[18rem_1fr]">
        <fieldset>
          <legend className="mb-3 text-sm font-semibold">Choose a scenario</legend>
          <div className="space-y-2">
            {scenarios.map((s) => (
              <label
                key={s.id}
                className={cn(
                  'block cursor-pointer rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  s.id === scenario.id ? 'border-brand bg-accent' : 'hover:bg-muted',
                )}
              >
                <input
                  type="radio"
                  name="scenario"
                  value={s.id}
                  checked={s.id === scenario.id}
                  onChange={() => dispatch({ type: 'select', scenarioId: s.id })}
                  className="sr-only"
                />
                <span className="block font-medium">{s.title}</span>
                <span className="block text-sm text-muted-foreground">{s.blurb}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <section
          aria-labelledby="player-heading"
          className="rounded-xl border bg-card p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="player-heading" className="text-xl font-semibold">
              {scenario.title}
            </h2>
            <div className="flex flex-wrap gap-2">
              {state.playing ? (
                <Button onClick={() => dispatch({ type: 'pause' })}>
                  <Pause aria-hidden="true" />
                  Pause
                </Button>
              ) : (
                <Button onClick={() => dispatch({ type: 'play', stageCount })}>
                  <Play aria-hidden="true" />
                  {finished ? 'Play again' : 'Play'}
                </Button>
              )}
              <Button
                variant="outline"
                disabled={finished}
                onClick={() => dispatch({ type: 'next', stageCount })}
              >
                <StepForward aria-hidden="true" />
                Next step
              </Button>
              <Button
                variant="ghost"
                disabled={state.step === 0}
                onClick={() => dispatch({ type: 'restart' })}
              >
                <RotateCcw aria-hidden="true" />
                Restart
              </Button>
            </div>
          </div>

          <p role="status" className="mt-4 text-sm font-medium">
            {status}
          </p>

          <ol aria-label="Pipeline steps" className="mt-6 space-y-4">
            {stages.map((stage, index) => {
              const done = index < state.step
              const next = index === state.step && !finished
              return (
                <li key={stage} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                      done && 'border-transparent bg-primary text-primary-foreground',
                      next && 'border-brand text-brand',
                    )}
                  >
                    {done ? <Check className="size-4" /> : index + 1}
                  </span>
                  <div className="min-w-0 flex-1 pt-1">
                    <h3 className={cn('font-semibold', !done && 'text-muted-foreground')}>
                      {stageTitles[stage]}
                      {!done && <span className="sr-only"> (not reached yet)</span>}
                    </h3>
                    <AnimatePresence initial={false}>
                      {done && (
                        <motion.div
                          key={`${scenario.id}-${stage}`}
                          className="mt-2"
                          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, ease: 'easeOut' }}
                        >
                          <StageDetails stage={stage} scenario={scenario} result={result} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      </div>
    </div>
  )
}
