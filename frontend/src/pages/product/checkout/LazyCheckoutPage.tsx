import { lazy, Suspense } from 'react'

// Code-split like the simulator: the form libraries load only when the checkout opens.
const CheckoutPage = lazy(async () => {
  const module = await import('./CheckoutPage')
  return { default: module.CheckoutPage }
})

export function LazyCheckoutPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-6xl px-4 py-12 text-muted-foreground sm:px-6">
          Loading…
        </p>
      }
    >
      <CheckoutPage />
    </Suspense>
  )
}
