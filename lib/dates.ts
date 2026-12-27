/**
 * Calendar days in WIB, as "YYYY-MM-DD" strings, and the lending rules built on
 * them (context/PRD.md, section 5). Strings compare in date order, and never
 * shift with the server's time zone.
 */
export type Day = string

export interface OpeningDays {
  /** 0 is Sunday. */
  closedWeekdays: readonly number[]
  holidays: ReadonlySet<Day>
}

const wib = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" })

export function dayInWib(at: Date): Day {
  return wib.format(at)
}

export function addDays(day: Day, count: number): Day {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

/** The first instant of a WIB day, for comparing with timestamps. */
export function startOfDay(day: Day): Date {
  return new Date(`${day}T00:00:00+07:00`)
}

export function isOpen(day: Day, opening: OpeningDays): boolean {
  return !opening.closedWeekdays.includes(new Date(`${day}T00:00:00Z`).getUTCDay()) && !opening.holidays.has(day)
}

/** The day itself when open, else the next open day. */
export function nextOpenDay(day: Day, opening: OpeningDays): Day {
  // Settings allow at most six closed weekdays; a year of holidays in a row means broken data.
  for (let next = day, tries = 0; tries < 366; next = addDays(next, 1), tries++) {
    if (isOpen(next, opening)) {
      return next
    }
  }
  throw new Error(`No open day within a year of ${day}.`)
}

/** BR-5, and BR-8 when `from` is the previous due date. */
export function dueDay(from: Day, loanDays: number, opening: OpeningDays): Day {
  return nextOpenDay(addDays(from, loanDays), opening)
}

/** BR-10: the `count`-th open day after `from`. */
export function addOpenDays(from: Day, count: number, opening: OpeningDays): Day {
  let day = from
  for (let left = count; left > 0; left--) {
    day = nextOpenDay(addDays(day, 1), opening)
  }
  return day
}

/** BR-6: open days after the due day, up to and including the return day. */
export function lateDays(due: Day, returned: Day, opening: OpeningDays): number {
  let days = 0
  for (let day = addDays(due, 1); day <= returned; day = addDays(day, 1)) {
    if (isOpen(day, opening)) {
      days++
    }
  }
  return days
}

/** BR-7, in whole rupiah. */
export function lateFine(days: number, dailyFine: number, maxFine: number | null): number {
  const amount = days * dailyFine
  return maxFine === null ? amount : Math.min(amount, maxFine)
}
