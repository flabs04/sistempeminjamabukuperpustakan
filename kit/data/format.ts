import { currentTime } from "@/lib/clock"

/**
 * Formatting for every number and date on screen. Money is stored as whole
 * rupiah, never multiplied by 100. Dates always render in library time (WIB),
 * whatever the time zone of the server or the browser.
 */

export interface FormatOptions {
  locale?: string
  currency?: string
}

const DEFAULT_LOCALE = "id-ID"
const DEFAULT_CURRENCY = "IDR"
const TIME_ZONE = "Asia/Jakarta"
/** WIB is UTC+7 all year: Indonesia has no daylight saving time. */
const WIB_OFFSET_MS = 7 * 3600 * 1000
const DAY_MS = 24 * 3600 * 1000

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>()

function numberFormat(key: string, create: () => Intl.NumberFormat): Intl.NumberFormat {
  if (!cache.has(key)) {
    cache.set(key, create())
  }
  return cache.get(key) as Intl.NumberFormat
}

/** `1500000` → "Rp 1.500.000", or "Rp 1,5 jt" when compact. `amount` is whole rupiah. */
export function formatMoney(amount: number, options: FormatOptions & { compact?: boolean } = {}): string {
  const locale = options.locale ?? DEFAULT_LOCALE
  const currency = options.currency ?? DEFAULT_CURRENCY
  // Compact amounts under 1,000 show whole units ("Rp 620", not "Rp 620,2").
  const whole = !options.compact || Math.abs(amount) < 1000
  const key = `money|${locale}|${currency}|${options.compact ? "c" : "f"}|${whole ? "w" : ""}`
  const format = numberFormat(key, () =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      notation: options.compact ? "compact" : "standard",
      minimumFractionDigits: 0,
      maximumFractionDigits: whole ? 0 : 1,
    })
  )
  // Intl puts a no-break space after "Rp"; the app writes an ordinary one everywhere.
  return format.format(amount).replace(/\u00a0/g, " ")
}

export function formatNumber(value: number, options: FormatOptions & { compact?: boolean; decimals?: number } = {}): string {
  const locale = options.locale ?? DEFAULT_LOCALE
  const key = `number|${locale}|${options.compact ? "c" : "f"}|${options.decimals ?? "auto"}`
  const format = numberFormat(key, () =>
    new Intl.NumberFormat(locale, {
      notation: options.compact ? "compact" : "standard",
      maximumFractionDigits: options.decimals ?? (options.compact ? 1 : 0),
      minimumFractionDigits: options.decimals ?? 0,
    })
  )
  return format.format(value)
}

/** `0.1234` → `12,3%`. */
export function formatPercent(ratio: number, options: FormatOptions & { decimals?: number; signed?: boolean } = {}): string {
  const locale = options.locale ?? DEFAULT_LOCALE
  const decimals = options.decimals ?? 1
  const key = `percent|${locale}|${decimals}|${options.signed ? "s" : "u"}`
  const format = numberFormat(key, () =>
    new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: decimals,
      minimumFractionDigits: 0,
      signDisplay: options.signed ? "exceptZero" : "auto",
    })
  )
  return format.format(ratio)
}

type DateStyle = "date" | "datetime" | "time" | "month" | "day"

const DATE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  date: { year: "numeric", month: "short", day: "numeric" },
  datetime: { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" },
  time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  month: { month: "short", year: "numeric" },
  day: { month: "short", day: "numeric" },
}

/** "28 Des 2026", or with `datetime` "28 Des 2026, 14.30 WIB". */
export function formatDate(value: string | Date, style: DateStyle = "date", options: FormatOptions = {}): string {
  const locale = options.locale ?? DEFAULT_LOCALE
  const key = `date|${locale}|${style}`
  if (!cache.has(key)) {
    cache.set(key, new Intl.DateTimeFormat(locale, { ...DATE_OPTIONS[style], timeZone: TIME_ZONE }))
  }
  return (cache.get(key) as Intl.DateTimeFormat).format(typeof value === "string" ? new Date(value) : value)
}

/** Days since the epoch, counted in WIB. */
function dayNumber(value: string | Date): number {
  return Math.floor((new Date(value).getTime() + WIB_OFFSET_MS) / DAY_MS)
}

/** The WIB calendar day of a moment as "2026-12-28", for grouping and comparing days. */
export function dayKey(value: string | Date): string {
  return new Date(dayNumber(value) * DAY_MS).toISOString().slice(0, 10)
}

/** The moment a WIB calendar day starts. `monthIndex` and `day` may overflow, as with `Date.UTC`. */
export function startOfDay(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day) - WIB_OFFSET_MS)
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
]

/** "3 jam yang lalu", "kemarin", "lusa". Days are WIB calendar days, not blocks of 24 hours. */
export function formatRelative(value: string | Date, now: Date = currentTime()): string {
  const key = "relative"
  if (!cache.has(key)) {
    cache.set(key, new Intl.RelativeTimeFormat(DEFAULT_LOCALE, { numeric: "auto" }))
  }
  const format = cache.get(key) as Intl.RelativeTimeFormat
  const seconds = ((typeof value === "string" ? new Date(value) : value).getTime() - now.getTime()) / 1000
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(seconds) >= size) {
      return format.format(unit === "day" ? dayNumber(value) - dayNumber(now) : Math.round(seconds / size), unit)
    }
  }
  return "baru saja"
}

/** Change between two values as a ratio, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null
  }
  return (current - previous) / Math.abs(previous)
}
