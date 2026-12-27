import { and, asc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"
import type { z } from "zod"

import type { ListResult } from "@/kit/data/list"
import { COPY_STATUSES, type Copy, type CopyStatus, type createCopiesSchema, type updateCopySchema } from "@/lib/schemas/catalog"

import type { ListInput } from "../api"
import { db } from "../db"
import { book, bookCopy, shelf } from "../db/schema"
import { AppError, notFound } from "../errors"
import { audit } from "./audit"
import { lockBook } from "./books"
import { assertId, changedFields, containing, isId, pageOf, referenceViolation, sorted } from "./catalog-lists"

export const COPY_SORTS = ["barcode", "status"] as const
/** `id` picks an exact set, for the label sheet. */
export const COPY_FILTERS = ["id", "book", "shelf", "status"] as const

const columns = {
  id: bookCopy.id,
  bookId: bookCopy.bookId,
  bookTitle: book.title,
  callNumber: book.callNumber,
  barcode: bookCopy.barcode,
  shelfId: bookCopy.shelfId,
  shelfCode: shelf.code,
  status: bookCopy.status,
  condition: bookCopy.condition,
  price: bookCopy.price,
  acquiredOn: bookCopy.acquiredOn,
  notes: bookCopy.notes,
  createdAt: bookCopy.createdAt,
}

const selectCopies = () => db().select(columns).from(bookCopy).innerJoin(book, eq(book.id, bookCopy.bookId)).leftJoin(shelf, eq(shelf.id, bookCopy.shelfId))
type Row = Awaited<ReturnType<typeof selectCopies>>[number]
const toCopy = (row: Row): Copy => ({ ...row, createdAt: row.createdAt.toISOString() })

export async function listCopies(input: ListInput<(typeof COPY_SORTS)[number], (typeof COPY_FILTERS)[number]>): Promise<ListResult<Copy>> {
  const { filters } = input
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    const pattern = containing(input.search)
    conditions.push(or(ilike(bookCopy.barcode, pattern), inArray(bookCopy.bookId, db().select({ id: book.id }).from(book).where(ilike(book.title, pattern)))))
  }
  if (filters.id.length) conditions.push(inArray(bookCopy.id, filters.id.filter(isId)))
  if (filters.book.length) conditions.push(inArray(bookCopy.bookId, filters.book.filter(isId)))
  if (filters.shelf.length) conditions.push(inArray(bookCopy.shelfId, filters.shelf.filter(isId)))
  if (filters.status.length) {
    conditions.push(inArray(bookCopy.status, filters.status.filter((status): status is CopyStatus => (COPY_STATUSES as readonly string[]).includes(status))))
  }
  const where = and(...conditions)
  const { offset, ...page } = pageOf(await db().$count(bookCopy, where), input)
  const rows = await selectCopies()
    .where(where)
    .orderBy(...input.sort.map((rule) => sorted(sql`${bookCopy[rule.id]}`, rule.desc)), asc(bookCopy.barcode))
    .limit(input.pageSize)
    .offset(offset)
  return { rows: rows.map(toCopy), ...page }
}

function rethrowMissingShelf(error: unknown): never {
  if (referenceViolation(error) === "book_copy_shelf_id_fkey") {
    throw new AppError(409, "SHELF_GONE", "Rak yang dipilih sudah dihapus.", { shelfId: "Rak ini sudah dihapus. Pilih yang lain." })
  }
  throw error
}

/** Adds `count` equal copies; the database numbers their barcodes. */
export async function createCopies(bookId: string, { count, ...fields }: z.infer<typeof createCopiesSchema>, actorId: string): Promise<Copy[]> {
  assertId(bookId, "Buku")
  const ids = await db()
    .transaction(async (tx) => {
      const { archivedAt } = await lockBook(tx, bookId)
      if (archivedAt) {
        throw new AppError(409, "BOOK_ARCHIVED", "Buku ini diarsipkan. Pulihkan dulu sebelum menambah eksemplar.")
      }
      const rows = await tx
        .insert(bookCopy)
        .values(Array.from({ length: count }, () => ({ ...fields, bookId })))
        .returning({ id: bookCopy.id, barcode: bookCopy.barcode })
      await audit(tx, { userId: actorId, action: "copy.create", entity: "book", entityId: bookId, data: { ...fields, barcodes: rows.map((row) => row.barcode) } })
      return rows.map((row) => row.id)
    })
    .catch(rethrowMissingShelf)
  const rows = await selectCopies().where(inArray(bookCopy.id, ids)).orderBy(asc(bookCopy.barcode))
  return rows.map(toCopy)
}

const IN_USE: Partial<Record<CopyStatus, string>> = {
  on_loan: "sedang dipinjam. Proses pengembaliannya, atau tandai hilang dari peminjamannya",
  on_hold: "sedang ditahan untuk pemesan. Selesaikan reservasinya dulu",
}

export async function updateCopy(id: string, patch: z.infer<typeof updateCopySchema>, actorId: string): Promise<Copy> {
  assertId(id, "Eksemplar")
  await db()
    .transaction(async (tx) => {
      const [before] = await tx.select().from(bookCopy).where(eq(bookCopy.id, id)).for("update")
      if (!before) throw notFound("Eksemplar")
      const inUse = IN_USE[before.status]
      if (patch.status !== undefined && inUse) {
        throw new AppError(409, "COPY_IN_USE", `Status ${before.barcode} tidak dapat diubah karena ${inUse}.`)
      }
      const changes = changedFields(before, patch)
      if (Object.keys(changes).length === 0) return
      await tx.update(bookCopy).set(patch).where(eq(bookCopy.id, id))
      await audit(tx, { userId: actorId, action: "copy.update", entity: "book_copy", entityId: id, data: changes })
    })
    .catch(rethrowMissingShelf)
  const [row] = await selectCopies().where(eq(bookCopy.id, id))
  if (!row) throw notFound("Eksemplar")
  return toCopy(row)
}

export async function deleteCopy(id: string, actorId: string): Promise<void> {
  assertId(id, "Eksemplar")
  await db()
    .transaction(async (tx) => {
      const [row] = await tx.delete(bookCopy).where(eq(bookCopy.id, id)).returning()
      if (!row) throw notFound("Eksemplar")
      await audit(tx, { userId: actorId, action: "copy.delete", entity: "book_copy", entityId: id, data: { barcode: row.barcode, bookId: row.bookId } })
    })
    .catch((error) => {
      if (referenceViolation(error) === null) throw error
      throw new AppError(409, "COPY_HAS_HISTORY", "Eksemplar ini punya riwayat peminjaman, reservasi, atau stock opname, jadi tidak dapat dihapus. Ubah statusnya menjadi Ditarik.")
    })
}
