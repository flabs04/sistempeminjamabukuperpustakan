import { and, asc, eq, exists, ilike, inArray, isNotNull, isNull, like, not, or, sql, type SQL } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { normalizeIsbn } from "@/lib/barcode"
import type { Book, BookInput, UpdateBookInput } from "@/lib/schemas/catalog"

import type { ListInput } from "../api"
import { db, type Transaction } from "../db"
import { author, book, bookAuthor, bookCopy, category, publisher } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"
import { assertId, changedFields, containing, isId, pageOf, referenceViolation, sorted } from "./catalog-lists"
import { removeCoverFile, saveCoverFile } from "./cover-files"

export const BOOK_SORTS = ["title", "publishYear", "createdAt", "availableCount"] as const
export const BOOK_FILTERS = ["category", "availability", "status"] as const

const availableCount = sql<number>`(select count(*)::int from book_copy c where c.book_id = "book"."id" and c.status = 'available')`

const columns = {
  id: book.id,
  isbn13: book.isbn13,
  title: book.title,
  subtitle: book.subtitle,
  authors: sql<string[]>`array(select a.name from book_author ba join author a on a.id = ba.author_id where ba.book_id = "book"."id" order by ba.position, a.name)`,
  publisher: publisher.name,
  categoryId: book.categoryId,
  categoryName: category.name,
  publishYear: book.publishYear,
  edition: book.edition,
  language: book.language,
  pageCount: book.pageCount,
  callNumber: book.callNumber,
  synopsis: book.synopsis,
  coverPath: book.coverPath,
  archivedAt: book.archivedAt,
  createdAt: book.createdAt,
  copyCount: sql<number>`(select count(*)::int from book_copy c where c.book_id = "book"."id" and c.status not in ('lost', 'withdrawn'))`,
  availableCount,
}

const selectBooks = () => db().select(columns).from(book).leftJoin(publisher, eq(publisher.id, book.publisherId)).leftJoin(category, eq(category.id, book.categoryId))

type Row = Awaited<ReturnType<typeof selectBooks>>[number]
const toBook = ({ coverPath, ...row }: Row): Book => ({
  ...row,
  coverUrl: coverPath && `/api/covers/${coverPath}`,
  archivedAt: row.archivedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
})

/** Every word must appear in the title, an author, the publisher or the ISBN. */
function searchCondition(search: string): SQL | undefined {
  const isbn = normalizeIsbn(search)
  if (isbn) {
    return eq(book.isbn13, isbn)
  }
  const words = search.split(/\s+/).slice(0, 8)
  return and(
    ...words.map((word) => {
      const pattern = containing(word)
      const digits = word.replace(/-/g, "")
      return or(
        ilike(book.title, pattern),
        inArray(book.publisherId, db().select({ id: publisher.id }).from(publisher).where(ilike(publisher.name, pattern))),
        inArray(book.id, db().select({ id: bookAuthor.bookId }).from(bookAuthor).innerJoin(author, eq(author.id, bookAuthor.authorId)).where(ilike(author.name, pattern))),
        /^\d+$/.test(digits) ? like(book.isbn13, `%${digits}%`) : undefined
      )
    })
  )
}

export async function listBooks(input: ListInput<(typeof BOOK_SORTS)[number], (typeof BOOK_FILTERS)[number]>): Promise<ListResult<Book>> {
  const { filters } = input
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    conditions.push(searchCondition(input.search))
  }
  if (filters.category.length) {
    conditions.push(inArray(book.categoryId, filters.category.filter(isId)))
  }
  const available = filters.availability.includes("available")
  if (available !== filters.availability.includes("unavailable")) {
    const copy = exists(
      db()
        .select({ one: sql`1` })
        .from(bookCopy)
        .where(and(eq(bookCopy.bookId, book.id), eq(bookCopy.status, "available")))
    )
    conditions.push(available ? copy : not(copy))
  }
  const archived = filters.status.includes("archived")
  if (!(archived && filters.status.includes("active"))) {
    conditions.push(archived ? isNotNull(book.archivedAt) : isNull(book.archivedAt))
  }
  const where = and(...conditions)
  const { offset, ...page } = pageOf(await db().$count(book, where), input)
  const sorts = { title: sql`lower(${book.title})`, publishYear: sql`${book.publishYear}`, createdAt: sql`${book.createdAt}`, availableCount }
  const rows = await selectBooks()
    .where(where)
    .orderBy(...input.sort.map((rule) => sorted(sorts[rule.id], rule.desc)), sorts.title, asc(book.id))
    .limit(input.pageSize)
    .offset(offset)
  return { rows: rows.map(toBook), ...page }
}

export async function getBook(id: string): Promise<Book> {
  assertId(id, "Buku")
  const [row] = await selectBooks().where(eq(book.id, id))
  if (!row) throw notFound("Buku")
  return toBook(row)
}

/** The database only stops exact duplicates of a name, so names are added by one transaction at a time. */
const lockNames = (tx: Transaction) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('catalog-names'))`)

/** Ids in the given order, ignoring case and repeated names. Call it after `lockNames`. */
async function findOrCreate(tx: Transaction, kind: "author" | "publisher", names: string[]): Promise<string[]> {
  // Both tables are just an id and a name.
  const table = kind === "author" ? author : (publisher as unknown as typeof author)
  const wanted = new Map<string, string>()
  for (const name of names.map((text) => text.replace(/\s+/g, " "))) {
    if (!wanted.has(name.toLowerCase())) wanted.set(name.toLowerCase(), name)
  }
  const keys = [...wanted.keys()]
  if (keys.length === 0) {
    return []
  }
  const rows = await tx
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(inArray(sql`lower(${table.name})`, keys))
  const known = new Set(rows.map((row) => row.name.toLowerCase()))
  const missing = keys.filter((key) => !known.has(key)).map((key) => ({ name: wanted.get(key)! }))
  if (missing.length > 0) {
    rows.push(...(await tx.insert(table).values(missing).returning({ id: table.id, name: table.name })))
  }
  const ids = new Map(rows.map((row) => [row.name.toLowerCase(), row.id]))
  return keys.map((key) => ids.get(key)!)
}

async function setAuthors(tx: Transaction, bookId: string, ids: string[]) {
  if (ids.length > 0) {
    await tx.insert(bookAuthor).values(ids.map((authorId, index) => ({ bookId, authorId, position: index + 1 })))
  }
}

function rethrowBookError(error: unknown): never {
  if (uniqueViolation(error) === "book_isbn13_key") {
    throw new AppError(409, "ISBN_TAKEN", "Buku dengan ISBN ini sudah ada di katalog. Tambahkan eksemplar ke buku itu.", { isbn13: "ISBN ini sudah ada di katalog." })
  }
  if (referenceViolation(error) === "book_category_id_fkey") {
    throw new AppError(409, "CATEGORY_GONE", "Kategori yang dipilih sudah dihapus.", { categoryId: "Kategori ini sudah dihapus. Pilih yang lain." })
  }
  throw error
}

export async function createBook({ authors, publisher: publisherName, ...fields }: BookInput, actorId: string): Promise<Book> {
  const id = await db()
    .transaction(async (tx) => {
      await lockNames(tx)
      const authorIds = await findOrCreate(tx, "author", authors)
      const [publisherId = null] = await findOrCreate(tx, "publisher", publisherName ? [publisherName] : [])
      const [row] = await tx
        .insert(book)
        .values({ ...fields, publisherId })
        .returning({ id: book.id })
      await setAuthors(tx, row.id, authorIds)
      await audit(tx, { userId: actorId, action: "book.create", entity: "book", entityId: row.id, data: { title: fields.title, isbn13: fields.isbn13 } })
      return row.id
    })
    .catch(rethrowBookError)
  return getBook(id)
}

/** NO KEY UPDATE, so a reservation that only refers to this book does not wait for the edit. */
export async function lockBook(tx: Transaction, id: string) {
  const [row] = await tx.select().from(book).where(eq(book.id, id)).for("no key update")
  if (!row) throw notFound("Buku")
  return row
}

/** Locks the copies first: a checkout in progress either finishes and is seen, or waits. */
async function assertNoCopyInUse(tx: Transaction, bookId: string) {
  const copies = await tx.select({ status: bookCopy.status }).from(bookCopy).where(eq(bookCopy.bookId, bookId)).orderBy(asc(bookCopy.id)).for("update")
  const inUse = copies.filter((copy) => copy.status === "on_loan" || copy.status === "on_hold").length
  if (inUse > 0) {
    throw new AppError(409, "BOOK_IN_USE", `${inUse} eksemplar buku ini sedang dipinjam atau ditahan untuk pemesan. Arsipkan setelah semuanya kembali.`)
  }
}

export async function updateBook(id: string, patch: UpdateBookInput, actorId: string): Promise<Book> {
  assertId(id, "Buku")
  const { authors, publisher: publisherName, archived, ...fields } = patch
  await db()
    .transaction(async (tx) => {
      if (authors || publisherName) {
        await lockNames(tx)
      }
      const before = await lockBook(tx, id)
      const set: Partial<typeof book.$inferInsert> = { ...fields }
      const changes = changedFields(before, fields)

      if (publisherName !== undefined) {
        const [publisherId = null] = await findOrCreate(tx, "publisher", publisherName ? [publisherName] : [])
        if (publisherId !== before.publisherId) {
          const [old] = before.publisherId ? await tx.select({ name: publisher.name }).from(publisher).where(eq(publisher.id, before.publisherId)) : []
          set.publisherId = publisherId
          changes.publisher = { from: old?.name ?? null, to: publisherName }
        }
      }

      if (authors) {
        const old = await tx
          .select({ id: author.id, name: author.name })
          .from(bookAuthor)
          .innerJoin(author, eq(author.id, bookAuthor.authorId))
          .where(eq(bookAuthor.bookId, id))
          .orderBy(asc(bookAuthor.position), asc(author.name))
        const ids = await findOrCreate(tx, "author", authors)
        if (ids.join() !== old.map((row) => row.id).join()) {
          await tx.delete(bookAuthor).where(eq(bookAuthor.bookId, id))
          await setAuthors(tx, id, ids)
          changes.authors = { from: old.map((row) => row.name), to: authors }
        }
      }

      if (archived !== undefined && archived !== (before.archivedAt !== null)) {
        if (archived) {
          await assertNoCopyInUse(tx, id)
        }
        set.archivedAt = archived ? new Date() : null
        changes.archived = { from: !archived, to: archived }
      }

      if (Object.keys(changes).length === 0) {
        return
      }
      // Named here because a change of authors alone leaves `set` empty.
      await tx.update(book).set({ ...set, updatedAt: new Date() }).where(eq(book.id, id))
      await audit(tx, { userId: actorId, action: "book.update", entity: "book", entityId: id, data: changes })
    })
    .catch(rethrowBookError)
  return getBook(id)
}

/** The foreign keys of loans and reservations decide whether a book may go, so a loan made meanwhile is never lost. */
export async function deleteBook(id: string, actorId: string): Promise<void> {
  assertId(id, "Buku")
  const coverPath = await db()
    .transaction(async (tx) => {
      const copies = await tx.delete(bookCopy).where(eq(bookCopy.bookId, id)).returning({ barcode: bookCopy.barcode })
      const [row] = await tx.delete(book).where(eq(book.id, id)).returning()
      if (!row) throw notFound("Buku")
      await audit(tx, { userId: actorId, action: "book.delete", entity: "book", entityId: id, data: { title: row.title, isbn13: row.isbn13, barcodes: copies.map((copy) => copy.barcode) } })
      return row.coverPath
    })
    .catch((error) => {
      if (referenceViolation(error) === null) throw error
      throw new AppError(409, "BOOK_HAS_HISTORY", "Buku ini punya riwayat peminjaman, reservasi, atau stock opname, jadi tidak dapat dihapus. Arsipkan saja.")
    })
  await removeCoverFile(coverPath)
}

/** Sets or, with null, removes the cover. The old file goes only after the new one is committed. */
export async function setCover(id: string, image: Uint8Array | null, actorId: string): Promise<Book> {
  assertId(id, "Buku")
  const file = image && (await saveCoverFile(image))
  let old: string | null
  try {
    old = await db().transaction(async (tx) => {
      const { coverPath } = await lockBook(tx, id)
      if (coverPath !== file) {
        await tx.update(book).set({ coverPath: file }).where(eq(book.id, id))
        await audit(tx, { userId: actorId, action: "book.update", entity: "book", entityId: id, data: { coverPath: { from: coverPath, to: file } } })
      }
      return coverPath
    })
  } catch (error) {
    await removeCoverFile(file)
    throw error
  }
  await removeCoverFile(old)
  return getBook(id)
}
