import { asc, eq, ilike, or, sql, type SQL } from "drizzle-orm"
import type { z } from "zod"

import type { ListResult } from "@/kit/data/list"
import type { Category, categorySchema, Shelf, shelfSchema } from "@/lib/schemas/catalog"
import { id as idSchema } from "@/lib/schemas/common"

import type { ListInput } from "../api"
import { db } from "../db"
import { category, shelf } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"

/** Categories and shelves, plus the small helpers every catalog service shares. */

export const isId = (value: string) => idSchema.safeParse(value).success

/** An address with a malformed id names nothing; Postgres would answer with a type error instead. */
export function assertId(id: string, what: string): void {
  if (!isId(id)) {
    throw notFound(what)
  }
}

/** The violated constraint when a row is still referenced, or refers to nothing; else null. */
export function referenceViolation(error: unknown): string | null {
  const cause = (error as { cause?: unknown })?.cause ?? error
  const { code, constraint_name } = (cause ?? {}) as { code?: string; constraint_name?: string }
  return code === "23503" ? (constraint_name ?? "") : null
}

/** A LIKE pattern that matches the text itself, wildcards included. */
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`

/** Only the fields that differ, as the audit log stores them. */
export function changedFields<T extends object>(before: T, patch: Partial<T>): Record<string, { from: unknown; to: unknown }> {
  return Object.fromEntries(
    (Object.keys(patch) as (keyof T)[]).filter((key) => patch[key] !== undefined && patch[key] !== before[key]).map((key) => [key, { from: before[key], to: patch[key] }])
  )
}

export function pageOf(total: number, input: { page: number; pageSize: number }) {
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  return { total, page, pageSize: input.pageSize, pageCount, offset: (page - 1) * input.pageSize }
}

export const sorted = (expression: SQL, desc: boolean) => (desc ? sql`${expression} desc nulls last` : sql`${expression} asc nulls last`)

type CategoryInput = z.infer<typeof categorySchema>
type ShelfInput = z.infer<typeof shelfSchema>

const categoryColumns = {
  id: category.id,
  name: category.name,
  ddcCode: category.ddcCode,
  bookCount: sql<number>`(select count(*)::int from book b where b.category_id = "category"."id")`,
}
const shelfColumns = {
  id: shelf.id,
  code: shelf.code,
  location: shelf.location,
  copyCount: sql<number>`(select count(*)::int from book_copy c where c.shelf_id = "shelf"."id")`,
}

export async function listCategories(input: ListInput<never, never>): Promise<ListResult<Category>> {
  const pattern = containing(input.search)
  const where = or(ilike(category.name, pattern), ilike(category.ddcCode, pattern))
  const { offset, ...page } = pageOf(await db().$count(category, where), input)
  const rows = await db()
    .select(categoryColumns)
    .from(category)
    .where(where)
    .orderBy(sql`lower(${category.name})`, asc(category.id))
    .limit(input.pageSize)
    .offset(offset)
  return { rows, ...page }
}

export async function getCategory(id: string): Promise<Category> {
  assertId(id, "Kategori")
  const [row] = await db().select(categoryColumns).from(category).where(eq(category.id, id))
  if (!row) throw notFound("Kategori")
  return row
}

function rethrowDuplicateCategory(error: unknown): never {
  if (uniqueViolation(error) === "category_name_key") {
    throw new AppError(409, "CATEGORY_EXISTS", "Kategori dengan nama ini sudah ada.", { name: "Nama ini sudah dipakai." })
  }
  throw error
}

export async function createCategory(input: CategoryInput, actorId: string): Promise<Category> {
  const id = await db()
    .transaction(async (tx) => {
      const [row] = await tx.insert(category).values(input).returning({ id: category.id })
      await audit(tx, { userId: actorId, action: "category.create", entity: "category", entityId: row.id, data: input })
      return row.id
    })
    .catch(rethrowDuplicateCategory)
  return getCategory(id)
}

export async function updateCategory(id: string, patch: Partial<CategoryInput>, actorId: string): Promise<Category> {
  assertId(id, "Kategori")
  await db()
    .transaction(async (tx) => {
      const [before] = await tx.select().from(category).where(eq(category.id, id)).for("update")
      if (!before) throw notFound("Kategori")
      const changes = changedFields(before, patch)
      if (Object.keys(changes).length === 0) return
      await tx.update(category).set(patch).where(eq(category.id, id))
      await audit(tx, { userId: actorId, action: "category.update", entity: "category", entityId: id, data: changes })
    })
    .catch(rethrowDuplicateCategory)
  return getCategory(id)
}

export async function deleteCategory(id: string, actorId: string): Promise<void> {
  assertId(id, "Kategori")
  await db()
    .transaction(async (tx) => {
      const [row] = await tx.delete(category).where(eq(category.id, id)).returning()
      if (!row) throw notFound("Kategori")
      await audit(tx, { userId: actorId, action: "category.delete", entity: "category", entityId: id, data: row })
    })
    .catch((error) => {
      if (referenceViolation(error) === null) throw error
      throw new AppError(409, "CATEGORY_IN_USE", "Kategori ini masih dipakai buku, termasuk yang diarsipkan. Pindahkan bukunya ke kategori lain dulu.")
    })
}

export async function listShelves(input: ListInput<never, never>): Promise<ListResult<Shelf>> {
  const pattern = containing(input.search)
  const where = or(ilike(shelf.code, pattern), ilike(shelf.location, pattern))
  const { offset, ...page } = pageOf(await db().$count(shelf, where), input)
  const rows = await db()
    .select(shelfColumns)
    .from(shelf)
    .where(where)
    .orderBy(sql`lower(${shelf.code})`, asc(shelf.id))
    .limit(input.pageSize)
    .offset(offset)
  return { rows, ...page }
}

export async function getShelf(id: string): Promise<Shelf> {
  assertId(id, "Rak")
  const [row] = await db().select(shelfColumns).from(shelf).where(eq(shelf.id, id))
  if (!row) throw notFound("Rak")
  return row
}

function rethrowDuplicateShelf(error: unknown): never {
  if (uniqueViolation(error) === "shelf_code_key") {
    throw new AppError(409, "SHELF_EXISTS", "Rak dengan kode ini sudah ada.", { code: "Kode ini sudah dipakai." })
  }
  throw error
}

export async function createShelf(input: ShelfInput, actorId: string): Promise<Shelf> {
  const id = await db()
    .transaction(async (tx) => {
      const [row] = await tx.insert(shelf).values(input).returning({ id: shelf.id })
      await audit(tx, { userId: actorId, action: "shelf.create", entity: "shelf", entityId: row.id, data: input })
      return row.id
    })
    .catch(rethrowDuplicateShelf)
  return getShelf(id)
}

export async function updateShelf(id: string, patch: Partial<ShelfInput>, actorId: string): Promise<Shelf> {
  assertId(id, "Rak")
  await db()
    .transaction(async (tx) => {
      const [before] = await tx.select().from(shelf).where(eq(shelf.id, id)).for("update")
      if (!before) throw notFound("Rak")
      const changes = changedFields(before, patch)
      if (Object.keys(changes).length === 0) return
      await tx.update(shelf).set(patch).where(eq(shelf.id, id))
      await audit(tx, { userId: actorId, action: "shelf.update", entity: "shelf", entityId: id, data: changes })
    })
    .catch(rethrowDuplicateShelf)
  return getShelf(id)
}

export async function deleteShelf(id: string, actorId: string): Promise<void> {
  assertId(id, "Rak")
  await db()
    .transaction(async (tx) => {
      const [row] = await tx.delete(shelf).where(eq(shelf.id, id)).returning()
      if (!row) throw notFound("Rak")
      await audit(tx, { userId: actorId, action: "shelf.delete", entity: "shelf", entityId: id, data: row })
    })
    .catch((error) => {
      if (referenceViolation(error) === null) throw error
      throw new AppError(409, "SHELF_IN_USE", "Rak ini masih dipakai eksemplar atau stock opname. Pindahkan eksemplarnya ke rak lain dulu.")
    })
}
