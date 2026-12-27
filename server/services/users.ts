import { hashPassword } from "better-auth/crypto"
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { ROLES, type Role } from "@/lib/roles"
import type { CreateUserInput, StaffUser, UpdateUserInput } from "@/lib/schemas/users"

import type { ListInput } from "../api"
import { db, type Transaction } from "../db"
import { account, session, user } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"

export const USER_SORTS = ["name", "email", "role", "createdAt", "lastSignInAt"] as const
export const USER_FILTERS = ["role", "status"] as const

const columns = { id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive, createdAt: user.createdAt, lastSignInAt: user.lastSignInAt }

type Row = Omit<StaffUser, "createdAt" | "lastSignInAt"> & { createdAt: Date; lastSignInAt: Date | null }
const toStaffUser = (row: Row): StaffUser => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  lastSignInAt: row.lastSignInAt?.toISOString() ?? null,
})

export async function listUsers(input: ListInput<(typeof USER_SORTS)[number], (typeof USER_FILTERS)[number]>): Promise<ListResult<StaffUser>> {
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    const pattern = `%${input.search.replace(/[\\%_]/g, "\\$&")}%`
    conditions.push(or(ilike(user.name, pattern), ilike(user.email, pattern)))
  }
  if (input.filters.role.length) {
    conditions.push(inArray(user.role, input.filters.role.filter((role): role is Role => (ROLES as readonly string[]).includes(role))))
  }
  if (input.filters.status.length) {
    conditions.push(inArray(user.isActive, input.filters.status.map((status) => status === "active")))
  }
  const where = and(...conditions)
  const [{ total }] = await db().select({ total: count() }).from(user).where(where)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const order = input.sort.map((rule) => (rule.desc ? sql`${columns[rule.id]} desc nulls last` : asc(columns[rule.id])))
  const rows = await db()
    .select(columns)
    .from(user)
    .where(where)
    .orderBy(...(order.length ? order : [desc(user.createdAt)]), asc(user.id))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows: rows.map(toStaffUser), total, page, pageSize: input.pageSize, pageCount }
}

export async function getUser(id: string): Promise<StaffUser> {
  const [row] = await db().select(columns).from(user).where(eq(user.id, id))
  if (!row) {
    throw notFound("Pengguna")
  }
  return toStaffUser(row)
}

function rethrowDuplicateEmail(error: unknown): never {
  if (uniqueViolation(error) === "user_email_key") {
    throw new AppError(409, "EMAIL_TAKEN", "Email ini sudah dipakai pengguna lain.", { email: "Email ini sudah dipakai." })
  }
  throw error
}

/** `actorId` is null only for the command line, which creates the first admin. */
export async function createUser(input: CreateUserInput, actorId: string | null): Promise<StaffUser> {
  const id = crypto.randomUUID()
  const password = await hashPassword(input.password)
  try {
    await db().transaction(async (tx) => {
      await tx.insert(user).values({ id, name: input.name, email: input.email, role: input.role, emailVerified: true })
      await tx.insert(account).values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: "credential", password })
      await audit(tx, { userId: actorId, action: "user.create", entity: "user", entityId: id, data: { role: input.role } })
    })
  } catch (error) {
    rethrowDuplicateEmail(error)
  }
  return getUser(id)
}

/** One change to staff access at a time, so two admins cannot remove each other at once. */
const lockStaff = (tx: Transaction) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('staff-access'))`)

export async function updateUser(id: string, patch: UpdateUserInput, actorId: string): Promise<StaffUser> {
  try {
    await db().transaction(async (tx) => {
      await lockStaff(tx)
      const [actor] = await tx.select({ role: user.role, isActive: user.isActive }).from(user).where(eq(user.id, actorId))
      if (!actor?.isActive || actor.role !== "admin") {
        throw new AppError(403, "FORBIDDEN", "Anda tidak punya akses untuk melakukan ini.")
      }
      const [before] = await tx.select().from(user).where(eq(user.id, id))
      if (!before) {
        throw notFound("Pengguna")
      }
      const losesAdmin = (patch.role !== undefined && patch.role !== before.role) || patch.isActive === false
      if (id === actorId && losesAdmin) {
        throw new AppError(422, "SELF_LOCKOUT", "Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri.")
      }
      const changes = Object.fromEntries(
        (Object.keys(patch) as (keyof UpdateUserInput)[]).filter((key) => patch[key] !== undefined && patch[key] !== before[key]).map((key) => [key, { from: before[key], to: patch[key] }])
      )
      if (Object.keys(changes).length === 0) {
        return
      }
      await tx.update(user).set(patch).where(eq(user.id, id))
      if (patch.isActive === false) {
        await tx.delete(session).where(eq(session.userId, id))
      }
      await audit(tx, { userId: actorId, action: "user.update", entity: "user", entityId: id, data: changes })
    })
  } catch (error) {
    rethrowDuplicateEmail(error)
  }
  return getUser(id)
}

/** Sets a new password and signs the person out everywhere. */
export async function setPassword(id: string, password: string, actorId: string | null): Promise<void> {
  const hash = await hashPassword(password)
  await db().transaction(async (tx) => {
    const updated = await tx
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, id), eq(account.providerId, "credential")))
      .returning({ id: account.id })
    if (updated.length === 0) {
      throw notFound("Pengguna")
    }
    await tx.delete(session).where(eq(session.userId, id))
    await audit(tx, { userId: actorId, action: "user.set_password", entity: "user", entityId: id })
  })
}
