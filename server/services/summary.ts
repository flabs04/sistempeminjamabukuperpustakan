import { and, asc, count, desc, eq, gte, lt, lte, or, sql } from "drizzle-orm"

import { currentTime } from "@/lib/clock"
import { addDays, dayInWib, lateDays, startOfDay, type Day } from "@/lib/dates"

import { db } from "../db"
import { book, bookCopy, fine, librarySettings, loan, member } from "../db/schema"
import { fineOutstanding, getOpeningDays } from "./library"

export async function getLibraryName(): Promise<string> {
  const [row] = await db().select({ name: librarySettings.name }).from(librarySettings)
  return row?.name ?? "Perpustakaan"
}

const isOverdue = (today: Day) => and(eq(loan.status, "active"), lt(loan.dueOn, today))

/** Counts for the sidebar. */
export async function getBadges(now = currentTime()): Promise<{ overdue: number }> {
  const [row] = await db().select({ overdue: count() }).from(loan).where(isOverdue(dayInWib(now)))
  return row
}

/** Loans made and returned during one WIB day. */
async function getActivity(today: Day) {
  const [from, to] = [startOfDay(today), startOfDay(addDays(today, 1))]
  const loaned = and(gte(loan.loanedAt, from), lt(loan.loanedAt, to))
  const returned = and(gte(loan.returnedAt, from), lt(loan.returnedAt, to))
  const [row] = await db()
    .select({ loanedToday: sql`count(*) filter (where ${loaned})`.mapWith(Number), returnedToday: sql`count(*) filter (where ${returned})`.mapWith(Number) })
    .from(loan)
    .where(or(loaned, returned))
  return row
}

/** Books still out whose due day is today or earlier. */
async function getDue(today: Day) {
  const late = lt(loan.dueOn, today)
  const [row] = await db()
    .select({
      dueToday: sql`count(*) filter (where ${eq(loan.dueOn, today)})`.mapWith(Number),
      overdue: sql`count(*) filter (where ${late})`.mapWith(Number),
      overdueMembers: sql`count(distinct ${loan.memberId}) filter (where ${late})`.mapWith(Number),
    })
    .from(loan)
    .where(and(eq(loan.status, "active"), lte(loan.dueOn, today)))
  return row
}

async function getUnpaid() {
  const [row] = await db()
    .select({ unpaidFines: sql`coalesce(sum(${fineOutstanding}), 0)`.mapWith(Number), unpaidFineCount: count() })
    .from(fine)
    .where(eq(fine.status, "unpaid"))
  return row
}

/** The twelve months up to and including this one, as "YYYY-MM". */
function lastMonths(today: Day): string[] {
  const [year, month] = today.split("-").map(Number)
  return Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(year, month - 12 + index, 1)).toISOString().slice(0, 7))
}

async function getTrend(months: string[]) {
  const month = sql<string>`to_char(${loan.loanedAt} at time zone 'Asia/Jakarta', 'YYYY-MM')`
  const rows = await db()
    .select({ month, loans: count() })
    .from(loan)
    .where(gte(loan.loanedAt, startOfDay(`${months[0]}-01`)))
    .groupBy(month)
  const loans = new Map(rows.map((row) => [row.month, row.loans]))
  return months.map((value) => ({ month: value, loans: loans.get(value) ?? 0 }))
}

/** The five most borrowed titles since the first of `months`. */
function getPopular(months: string[]) {
  return db()
    .select({ id: book.id, title: book.title, loans: count() })
    .from(loan)
    .innerJoin(bookCopy, eq(loan.copyId, bookCopy.id))
    .innerJoin(book, eq(bookCopy.bookId, book.id))
    .where(gte(loan.loanedAt, startOfDay(`${months[0]}-01`)))
    .groupBy(book.id)
    .orderBy(desc(count()), asc(book.title))
    .limit(5)
}

/** Which first steps are done. */
async function getProgress() {
  const [{ books, members, loans }] = await db().execute<{ books: boolean; members: boolean; loans: boolean }>(
    sql`select exists(select 1 from ${book}) as books, exists(select 1 from ${member}) as members, exists(select 1 from ${loan}) as loans`
  )
  return { books, members, loans }
}

/** The longest overdue loans, with the names of the borrowers. */
async function getFollowUps(today: Day) {
  const [rows, opening] = await Promise.all([
    db()
      .select({ id: loan.id, memberName: member.name, bookTitle: book.title, barcode: bookCopy.barcode, dueOn: loan.dueOn })
      .from(loan)
      .innerJoin(member, eq(loan.memberId, member.id))
      .innerJoin(bookCopy, eq(loan.copyId, bookCopy.id))
      .innerJoin(book, eq(bookCopy.bookId, book.id))
      .where(isOverdue(today))
      .orderBy(asc(loan.dueOn), asc(loan.loanedAt), asc(loan.id))
      .limit(5),
    getOpeningDays(),
  ])
  return rows.map((row) => ({ ...row, lateDays: lateDays(row.dueOn, today, opening) }))
}

/** LAP-1 and LAP-2. Member names are read only when asked for: the viewer role may not see them. */
export async function getOverview({ withMembers, now = currentTime() }: { withMembers: boolean; now?: Date }) {
  const today = dayInWib(now)
  const months = lastMonths(today)
  const [activity, due, unpaid, trend, popular, progress, followUps] = await Promise.all([
    getActivity(today),
    getDue(today),
    getUnpaid(),
    getTrend(months),
    getPopular(months),
    getProgress(),
    withMembers ? getFollowUps(today) : null,
  ])
  return { ...activity, ...due, ...unpaid, trend, popular, progress, followUps }
}
