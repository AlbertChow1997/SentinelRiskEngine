import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DemoSessionProvider } from '@/auth/DemoSessionProvider'
import type { Role } from '@/auth/roles'
import { createQueryClient } from '@/lib/queryClient'
import { routes } from '@/router'

interface RenderRouteOptions {
  /** Signed-in roles; `null` renders signed out. Defaults to an analyst who is also a developer. */
  roles?: Role[] | null
}

export function renderRoute(
  path: string,
  { roles = ['analyst', 'developer'] }: RenderRouteOptions = {},
) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const view = render(
    <DemoSessionProvider initialRoles={roles}>
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </DemoSessionProvider>,
  )
  return { ...view, router }
}
