import { Outlet, ScrollRestoration } from 'react-router'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { SleepingBanner } from './SleepingBanner'

export function SiteLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SleepingBanner />
      {/* The homepage header is positioned inside this box, so it starts below the banner. */}
      <div className="relative flex flex-1 flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-brand px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          <Outlet />
        </main>
        <SiteFooter />
        <ScrollRestoration />
      </div>
    </div>
  )
}
