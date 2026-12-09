import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { SleepingBanner } from '@/layout/SleepingBanner'
import { createQueryClient } from '@/lib/queryClient'
import { routes } from '@/router'
import '@/styles/index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found')
}

const router = createBrowserRouter(routes)
const queryClient = createQueryClient()

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Above the router: every page gets it, and page tests never probe /api/health. */}
      <SleepingBanner />
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
