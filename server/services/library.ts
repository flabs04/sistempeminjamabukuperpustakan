import { eq, sql } from "drizzle-orm"

import type { OpeningDays } from "@/lib/dates"

import { db, type Database, type Transaction } from "../db"
import { fine, finePayment, holiday, librarySettings } from "../db/schema"

/** Shared reads used by several services. */
type Reader = Database | Transaction

export async function getSettings(tx: Reader = db()) {
  const [row] = await tx.select().from(librarySettings)
  if (!row) {
    throw new Error("library_settings is empty. Run `pnpm db:seed`.")
  }
  return row
}

export async function getOpeningDays(tx: Reader = db()): Promise<OpeningDays> {
  const [settings, holidays] = [await getSettings(tx), await tx.select({ date: holiday.date }).from(holiday)]
  return { closedWeekdays: settings.closedWeekdays, holidays: new Set(holidays.map((row) => row.date)) }
}

/** What one fine still owes, as SQL over the `fine` table; 0 once paid or waived. */
export const fineOutstanding = sql<number>`case when ${fine.status} = 'unpaid' then ${fine.amount} - coalesce((select sum(${finePayment.amount}) from ${finePayment} where ${finePayment.fineId} = "fine"."id"), 0)::int else 0 end`

/** Whole rupiah a member still owes. */
export async function unpaidFines(tx: Reader, memberId: string): Promise<number> {
  const [row] = await tx.select({ total: sql<number>`coalesce(sum(${fineOutstanding}), 0)::int` }).from(fine).where(eq(fine.memberId, memberId))
  return row.total
}
