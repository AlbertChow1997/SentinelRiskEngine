import { lazy, Suspense } from 'react'

// Code-split: the simulator brings the form libraries (React Hook Form, Zod), which no other
// page needs yet, so they load only when it opens.
const SimulatorPage = lazy(async () => {
  const module = await import('./SimulatorPage')
  return { default: module.SimulatorPage }
})

export function LazySimulatorPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-6xl px-4 py-12 text-muted-foreground sm:px-6">
          Loading…
        </p>
      }
    >
      <SimulatorPage />
    </Suspense>
  )
}
