import { Moon } from 'lucide-react'
import { useMatch } from 'react-router'
import { useBackendStatus } from '@/api/hooks/useBackendStatus'
import { DEMO_HOURS } from '@/lib/demoSchedule'

interface SleepingNoticeProps {
  /** Local development: say how to start the backend instead of when the demo runs. */
  local: boolean
}

/** The notice itself, without the live region around it. */
export function SleepingNotice({ local }: SleepingNoticeProps) {
  return (
    <div className="border-b bg-muted px-4 py-2.5 text-sm sm:px-6">
      <p className="mx-auto flex max-w-6xl items-start gap-2">
        <Moon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        {local ? (
          <span>
            <strong className="font-semibold">The risk engine is not answering.</strong> Start the
            local stack with <code>make up</code>.
          </span>
        ) : (
          <span>
            <strong className="font-semibold">Demo environment is sleeping.</strong> To save cost it
            runs {DEMO_HOURS}. The interactive sample works at any time.
          </span>
        )}
      </p>
    </div>
  )
}

/**
 * Shown above the site while `/api/health` does not answer (DESIGN.md §8.8.3). Nothing shows
 * while the first check runs, so a working backend never flashes the notice.
 */
export function SleepingBanner({ local = import.meta.env.DEV }: Partial<SleepingNoticeProps>) {
  // /sample never calls the backend (frontend/CLAUDE.md) and works at any time, so it neither
  // probes nor shows the notice.
  const onSample = useMatch('/sample') !== null
  const status = useBackendStatus(!onSample)
  if (onSample) return null
  // The status region is always in the page and empty until needed: screen readers announce
  // text added to a live region that already exists, not one that appears with its text.
  return <div role="status">{status === 'sleeping' && <SleepingNotice local={local} />}</div>
}
