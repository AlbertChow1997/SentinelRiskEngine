import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { SessionProvider } from '@/auth/SessionProvider'
import { createQueryClient } from '@/lib/queryClient'
import { routes } from '@/router'
import '@/styles/index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found')
}

const router = createBrowserRouter(routes)
const queryClient = createQueryClient()

// Development only: answer /api from the MSW mocks (DESIGN.md §8.4). The dynamic import keeps
// the mocks and the worker out of production builds.
async function enableMocks(): Promise<void> {
  if (!import.meta.env.DEV || import.meta.env.VITE_USE_MOCKS !== 'true') return
  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledFrame: 'bypass' })
}

void enableMocks().then(() => {
  createRoot(rootElement).render(
    <StrictMode>
      <SessionProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </SessionProvider>
    </StrictMode>,
  )
})
