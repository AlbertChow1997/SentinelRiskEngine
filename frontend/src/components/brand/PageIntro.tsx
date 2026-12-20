import type { ReactNode } from 'react'
import { WaveBackdrop } from './WaveBackdrop'

interface PageIntroProps {
  eyebrow: string
  title: string
  children?: ReactNode
}

/** Dark page header with the brand wave, used at the top of the public content pages. */
export function PageIntro({ eyebrow, title, children }: PageIntroProps) {
  return (
    <section className="relative isolate overflow-hidden bg-hero text-hero-foreground">
      <WaveBackdrop />
      <div className="mx-auto max-w-6xl px-4 pt-20 pb-28 sm:px-6 sm:pt-24 sm:pb-36">
        <p className="text-xs font-semibold tracking-widest text-hero-muted uppercase">{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tighter text-balance sm:text-6xl">
          {title}
        </h1>
        {children && <div className="mt-6 max-w-2xl text-lg text-hero-muted">{children}</div>}
      </div>
    </section>
  )
}
