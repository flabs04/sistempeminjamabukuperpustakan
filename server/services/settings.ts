import { count, desc, eq } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { day } from "@/lib/schemas/common"
import type { Holiday, LibrarySettings } from "@/lib/schemas/members"

import type { ListInput } from "../api"
import { db } from "../db"
import { holiday, librarySettings } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"
import { getSettings } from "./library"

/** Fields of `patch` that differ from `before`, as `{ from, to }` for the audit log. */
export function changedFields<T extends object>(before: T, patch: Partial<T>): Record<string, unknown> {
  return Object.fromEntries(
    (Object.keys(patch) as (keyof T & string)[])
      // Compared as JSON so that equal arrays count as unchanged.
      .filter((key) => patch[key] !== undefined && JSON.stringify(patch[key]) !== JSON.stringify(before[key]))
      .map((key) => [key, { from: before[key], to: patch[key] }])
  )
}

/** The WhatsApp columns of the same row are left out. */
export async function getLibrarySettings(): Promise<LibrarySettings> {
  const { name, address, phone, closedWeekdays, maxUnpaidFine, holdDays } = await getSettings()
  return { name, address, phone, closedWeekdays, maxUnpaidFine, holdDays }
}

export async function updateLibrarySettings(patch: Partial<LibrarySettings>, actorId: string): Promise<LibrarySettings> {
  await db().transaction(async (tx) => {
    const [before] = await tx.select().from(librarySettings).for("update")
    const changes = changedFields<LibrarySettings>(before, patch)
    if (Object.keys(changes).length === 0) {
      return
    }
    await tx.update(librarySettings).set(patch)
    await audit(tx, { userId: actorId, action: "settings.update", entity: "library_settings", entityId: "1", data: changes })
  })
  return getLibrarySettings()
}

/** Latest date first, so the coming holidays are on page one. */
export async function listHolidays(input: ListInput<never, never>): Promise<ListResult<Holiday>> {
  const [{ total }] = await db().select({ total: count() }).from(holiday)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const rows = await db()
    .select({ id: holiday.date, date: holiday.date, name: holiday.name })
    .from(holiday)
    .orderBy(desc(holiday.date))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows, total, page, pageSize: input.pageSize, pageCount }
}

export async function createHoliday(input: { date: string; name: string }, actorId: string): Promise<Holiday> {
  try {
    await db().transaction(async (tx) => {
      await tx.insert(holiday).values(input)
      await audit(tx, { userId: actorId, action: "holiday.create", entity: "holiday", entityId: input.date, data: { name: input.name } })
    })
  } catch (error) {
    if (uniqueViolation(error) !== null) {
      throw new AppError(409, "HOLIDAY_EXISTS", "Tanggal ini sudah tercatat sebagai hari libur.", { date: "Tanggal ini sudah tercatat." })
    }
    throw error
  }
  return { id: input.date, ...input }
}

export async function deleteHoliday(date: string, actorId: string): Promise<void> {
  if (!day.safeParse(date).success) {
    throw notFound("Hari libur")
  }
  await db().transaction(async (tx) => {
    const [removed] = await tx.delete(holiday).where(eq(holiday.date, date)).returning()
    if (!removed) {
      throw notFound("Hari libur")
    }
    await audit(tx, { userId: actorId, action: "holiday.delete", entity: "holiday", entityId: date, data: { name: removed.name } })
  })
}
