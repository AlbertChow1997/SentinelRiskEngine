import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Ban, Trash2 } from 'lucide-react'
import {
  useAddBlocklistEntry,
  useBlocklist,
  useRemoveBlocklistEntry,
} from '@/api/hooks/useBlocklist'
import { ApiError } from '@/api/errors'
import type { BlocklistEntry, BlocklistType } from '@/api/types'
import { useReviewer } from '@/auth/useReviewer'
import { Button } from '@/components/ui/button'
import { formatCount, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  BLOCKLIST_TYPES,
  blocklistTypeLabel,
  blocklistValueError,
  parseBlocklistType,
} from './blocklistForm'

const fieldClass =
  'h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive'
const REASON_MAX_LENGTH = 255

/**
 * Blocklist (RISK-38, Should-have): analysts block a customer or merchant by pseudonymous ID.
 * The risk engine declines the next payment from a blocked ID with a hard-stop rule.
 */
export function BlocklistPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const type = parseBlocklistType(searchParams.get('type'))
  const query = useBlocklist(type)
  const remove = useRemoveBlocklistEntry()
  const [announcement, setAnnouncement] = useState('')

  const onRemove = (entry: BlocklistEntry) => {
    setAnnouncement(`Removed ${entry.value} from the blocklist.`)
    remove.mutate(entry, {
      onError: () => setAnnouncement(`${entry.value} could not be removed. It is still blocked.`),
    })
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Blocklist</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Payments from a blocked customer or to a blocked merchant are declined by a hard-stop rule,
        whatever the score. Use pseudonymous IDs only. Changes apply to the next payment assessed.
      </p>

      <AddEntryForm
        defaultType={type ?? 'CUSTOMER'}
        onAdded={(entry) =>
          setAnnouncement(`Blocked ${blocklistTypeLabel[entry.type].toLowerCase()} ${entry.value}.`)
        }
      />

      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <h2 id="entries-heading" className="text-xl font-semibold">
          Blocked IDs
        </h2>
        <nav aria-label="Filter by type" className="flex gap-1 rounded-full border p-1">
          {[undefined, ...BLOCKLIST_TYPES].map((option) => {
            const active = option === type
            return (
              <Link
                key={option ?? 'all'}
                to={option ? `?type=${option}` : '?'}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-full px-3 py-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                  active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                )}
                onClick={(event) => {
                  event.preventDefault()
                  setSearchParams(option ? { type: option } : {})
                }}
              >
                {option ? `${blocklistTypeLabel[option]}s` : 'All'}
              </Link>
            )
          })}
        </nav>
      </div>

      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm font-medium">
        {announcement}
      </p>

      {query.isPending ? (
        <p role="status" className="mt-4 text-muted-foreground">
          Loading the blocklist…
        </p>
      ) : query.isError ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 p-6">
          <p className="font-semibold">The blocklist could not be loaded.</p>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button className="mt-4" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.data.length === 0 ? (
        <p className="mt-4 rounded-2xl border p-10 text-center text-muted-foreground">
          Nothing is blocked{type ? ` for ${blocklistTypeLabel[type].toLowerCase()}s` : ''}.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {formatCount(query.data.length)} blocked ID{query.data.length === 1 ? '' : 's'}
          </p>
          <div className="mt-2 overflow-x-auto rounded-2xl border" aria-busy={query.isFetching}>
            <table aria-labelledby="entries-heading" className="w-full text-left text-sm">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Reason
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Added
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {query.data.map((entry) => (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <Ban aria-hidden className="size-4 text-destructive" />
                        {blocklistTypeLabel[entry.type]}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{entry.value}</td>
                    <td className="px-4 py-3 text-muted-foreground">{entry.reason ?? '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDateTime(entry.createdAt)}
                      {entry.createdBy && (
                        <span className="block text-xs">by {entry.createdBy}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${entry.value} from the blocklist`}
                        onClick={() => onRemove(entry)}
                      >
                        <Trash2 aria-hidden />
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function AddEntryForm({
  defaultType,
  onAdded,
}: {
  defaultType: BlocklistType
  onAdded: (entry: BlocklistEntry) => void
}) {
  const add = useAddBlocklistEntry()
  const reviewer = useReviewer()
  const [valueError, setValueError] = useState<string | null>(null)
  const serverError =
    add.error instanceof ApiError
      ? add.error.status === 409
        ? add.error.message
        : (add.error.fieldErrors.value ?? add.error.message)
      : null

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const value = String(data.get('value') ?? '')
    const error = blocklistValueError(value)
    setValueError(error)
    if (error) {
      form.querySelector<HTMLInputElement>('input[name=value]')?.focus()
      return
    }
    const reason = String(data.get('reason') ?? '').trim()
    add.mutate(
      {
        type: parseBlocklistType(String(data.get('type'))) ?? 'CUSTOMER',
        value: value.trim(),
        ...(reason ? { reason } : {}),
        createdBy: reviewer,
      },
      {
        onSuccess: (entry) => {
          form.reset()
          onAdded(entry)
        },
      },
    )
  }

  const message = valueError ?? serverError
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="add-heading"
      className="mt-8 rounded-2xl border p-4 sm:p-6"
    >
      <h2 id="add-heading" className="text-lg font-semibold">
        Block an ID
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-[10rem_1fr_1.5fr_auto] sm:items-start">
        <label className="grid gap-1 text-sm font-medium">
          Type
          <select key={defaultType} name="type" defaultValue={defaultType} className={fieldClass}>
            {BLOCKLIST_TYPES.map((option) => (
              <option key={option} value={option}>
                {blocklistTypeLabel[option]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          ID
          <input
            name="value"
            placeholder="cust-123"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? 'value-error' : undefined}
            className={cn(fieldClass, 'font-mono')}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Reason (optional)
          <input name="reason" maxLength={REASON_MAX_LENGTH} className={fieldClass} />
        </label>
        <Button type="submit" className="sm:mt-6" disabled={add.isPending}>
          {add.isPending ? 'Blocking…' : 'Block'}
        </Button>
      </div>
      {message && (
        <p id="value-error" role="alert" className="mt-2 text-sm text-destructive">
          {message}
        </p>
      )}
    </form>
  )
}
