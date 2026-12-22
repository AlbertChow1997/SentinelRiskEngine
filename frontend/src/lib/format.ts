// Display formatting only. Money is never calculated here: amounts come from the API as-is.
const LOCALE = 'en-IE'

/** Formats an amount in its own transaction currency, for example "€1,234.50". */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(amount)
}

/**
 * Formats an ISO timestamp in the viewer's time zone. Pass `timeZone` to pin it (tests, or a
 * UTC tooltip next to the local value).
 */
export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso))
}

/** A count, in full below 10,000 and compact above it: 1,284 · 12.9K. */
export function formatCount(value: number): string {
  return new Intl.NumberFormat(LOCALE, {
    notation: value >= 10_000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(value)
}

/** A share between 0 and 1 as a percentage with at most one decimal: 0.237 → "23.7%". */
export function formatPercent(share: number): string {
  return new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 }).format(share)
}
