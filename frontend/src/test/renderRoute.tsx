import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { healthQueryKey } from '@/api/hooks/useBackendStatus'
import { createQueryClient } from '@/lib/queryClient'
import { routes } from '@/router'

interface RenderRouteOptions {
  /** What the health check found. It is seeded, so route tests never call /api/health. */
  backend?: 'up' | 'sleeping'
}

export function renderRoute(path: string, { backend = 'up' }: RenderRouteOptions = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const client = createQueryClient()
  client.setQueryData(healthQueryKey, backend === 'up')
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}
