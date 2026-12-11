import { ChartTooltip, type TooltipAlign } from '@/components/charts/ChartTooltip'
import { niceTicks } from '@/components/charts/niceTicks'
import { useRovingFocus } from '@/components/charts/useRovingFocus'
import { formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { bandIcon, toneClass } from './riskStyles'
import { scoreBand, scoreBandLabel, type ScoreBand } from './scoreBand'

export interface ScoreBucket {
  bucketStart: number
  count: number
}

// The backend bands (DESIGN.md §8.3). Each band is a group of columns with a wider gap
// between groups, and is named under the axis with its icon and range.
const BANDS: { band: ScoreBand; range: string }[] = [
  { band: 'low', range: '0–39' },
  { band: 'medium', range: '40–69' },
  { band: 'high', range: '70–100' },
]

function bucketRange(start: number): string {
  return `${start}–${start >= 90 ? 100 : start + 9}`
}

// The first and last columns keep their tooltip inside the plot.
function edgeAlign(index: number, count: number): TooltipAlign {
  if (index === 0) return 'start'
  if (index === count - 1) return 'end'
  return 'center'
}

interface ScoreHistogramProps {
  /** Ten buckets, 0–9 … 90–100, as `GET /stats/summary` returns them. */
  buckets: ScoreBucket[]
}

/** How the final risk scores are spread, one column per bucket of ten points. */
export function ScoreHistogram({ buckets }: ScoreHistogramProps) {
  const sorted = [...buckets].sort((a, b) => a.bucketStart - b.bucketStart)
  const ticks = niceTicks(Math.max(0, ...sorted.map((bucket) => bucket.count)))
  const top = ticks.at(-1) ?? 1
  const focusProps = useRovingFocus(sorted.length, 'horizontal')
  const groups = BANDS.map(({ band, range }) => ({
    band,
    range,
    buckets: sorted.filter((bucket) => scoreBand(bucket.bucketStart) === band),
  }))

  return (
    <figure data-chart aria-label="Assessments by risk score" className="grid gap-4">
      <div className="grid grid-cols-[2rem_1fr] gap-x-2">
        <div aria-hidden="true" className="relative h-40">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 text-xs text-muted-foreground tabular-nums"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {formatCount(tick)}
            </span>
          ))}
        </div>
        <div className="relative h-40">
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-border/60"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex gap-2">
            {groups.map((group) => (
              <div
                key={group.band}
                className="flex basis-0 gap-0.5"
                style={{ flexGrow: group.buckets.length }}
              >
                {group.buckets.map((bucket) => {
                  const index = sorted.indexOf(bucket)
                  const range = bucketRange(bucket.bucketStart)
                  const height = `${(bucket.count / top) * 100}%`
                  return (
                    <div
                      key={bucket.bucketStart}
                      className="group relative flex h-full flex-1 items-end justify-center"
                    >
                      <span
                        data-mark
                        role="img"
                        aria-label={`Score ${range}: ${formatCount(bucket.count)}`}
                        {...focusProps(index)}
                        style={{ height }}
                        className={cn(
                          'w-full max-w-6 rounded-t-[4px] outline-none hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/40',
                          toneClass[group.band].mark,
                        )}
                      />
                      <ChartTooltip
                        value={formatCount(bucket.count)}
                        label={`score ${range}`}
                        align={edgeAlign(index, sorted.length)}
                        style={{ bottom: height }}
                      />
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        <div />
        <div aria-hidden="true" className="flex gap-2 pt-1 text-xs text-muted-foreground">
          {groups.map((group) => (
            <div
              key={group.band}
              className="flex basis-0 gap-0.5"
              style={{ flexGrow: group.buckets.length }}
            >
              {group.buckets.map((bucket) => (
                <span key={bucket.bucketStart} className="flex-1 text-center tabular-nums">
                  {bucket.bucketStart}
                </span>
              ))}
            </div>
          ))}
        </div>

        <div />
        <ul className="flex gap-2 pt-2 text-xs">
          {groups.map(({ band, range, buckets: inBand }) => {
            const Icon = bandIcon[band]
            return (
              <li
                key={band}
                className="grid basis-0 justify-items-center border-t pt-1.5 text-center"
                style={{ flexGrow: inBand.length }}
              >
                <span className="flex items-center gap-1 font-medium">
                  <Icon aria-hidden="true" className={cn('size-3.5', toneClass[band].icon)} />
                  {scoreBandLabel[band]}
                </span>
                <span className="text-muted-foreground tabular-nums">{range}</span>
              </li>
            )
          })}
        </ul>
      </div>

      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
          Show as table
        </summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 font-medium">
                Risk score
              </th>
              <th scope="col" className="py-1 font-medium">
                Band
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Assessments
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {sorted.map((bucket) => (
              <tr key={bucket.bucketStart} className="border-t">
                <th scope="row" className="py-1 font-normal">
                  {bucketRange(bucket.bucketStart)}
                </th>
                <td className="py-1">{scoreBandLabel[scoreBand(bucket.bucketStart)]}</td>
                <td className="py-1 text-right">{formatCount(bucket.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
