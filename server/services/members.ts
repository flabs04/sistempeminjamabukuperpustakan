import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { dayInWib } from "@/lib/dates"
import { id as idSchema } from "@/lib/schemas/common"
import { MEMBER_STATUSES, type Member, type MemberInput, type MemberStatus, type UpdateMemberInput } from "@/lib/schemas/members"

import type { ListInput } from "../api"
import { db, type Transaction } from "../db"
import { conversation, fine, loan, member, memberType, reservation, visit } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"
import { fineOutstanding } from "./library"
import { changedFields } from "./settings"

export const MEMBER_SORTS = ["name", "code", "createdAt", "expiresOn"] as const
export const MEMBER_FILTERS = ["status", "type", "attention"] as const

const activeLoansOf = sql`from ${loan} where ${loan.memberId} = ${member.id} and ${loan.status} = 'active'`
const overdueLoansOf = (today: string) => sql`${activeLoansOf} and ${loan.dueOn} < ${today}`
const unpaidFinesOf = sql`from ${fine} where ${fine.memberId} = ${member.id} and ${fine.status} = 'unpaid'`

const selectMembers = (today: string) =>
  db()
    .select({
      id: member.id,
      code: member.code,
      name: member.name,
      memberTypeId: member.memberTypeId,
      memberTypeName: memberType.name,
      identityNumber: member.identityNumber,
      classOrUnit: member.classOrUnit,
      email: member.email,
      phone: member.phone,
      address: member.address,
      status: member.status,
      expiresOn: member.expiresOn,
      waOptInAt: member.waOptInAt,
      createdAt: member.createdAt,
      activeLoans: sql<number>`(select count(*)::int ${activeLoansOf})`,
      overdueLoans: sql<number>`(select count(*)::int ${overdueLoansOf(today)})`,
      unpaidFines: sql<number>`(select coalesce(sum(${fineOutstanding}), 0)::int ${unpaidFinesOf})`,
    })
    .from(member)
    .innerJoin(memberType, eq(memberType.id, member.memberTypeId))

type Row = Omit<Member, "createdAt" | "waOptInAt"> & { createdAt: Date; waOptInAt: Date | null }
const toMember = (row: Row): Member => ({ ...row, createdAt: row.createdAt.toISOString(), waOptInAt: row.waOptInAt?.toISOString() ?? null })

function matches(search: string): SQL | undefined {
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`
  const conditions = [ilike(member.name, pattern), ilike(member.code, pattern), ilike(member.identityNumber, pattern)]
  const digits = search.replace(/[\s().+-]/g, "")
  if (/^[0-9]+$/.test(digits)) {
    conditions.push(ilike(member.phone, `%${digits}%`))
    if (digits.startsWith("0")) {
      // Written 0812…, stored 62812….
      conditions.push(ilike(member.phone, `62${digits.slice(1)}%`))
    }
  }
  return or(...conditions)
}

export async function listMembers(input: ListInput<(typeof MEMBER_SORTS)[number], (typeof MEMBER_FILTERS)[number]>): Promise<ListResult<Member>> {
  const today = dayInWib(new Date())
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    conditions.push(matches(input.search))
  }
  if (input.filters.status.length) {
    conditions.push(inArray(member.status, input.filters.status.filter((status): status is MemberStatus => (MEMBER_STATUSES as readonly string[]).includes(status))))
  }
  if (input.filters.type.length) {
    conditions.push(inArray(member.memberTypeId, input.filters.type.filter((type) => idSchema.safeParse(type).success)))
  }
  if (input.filters.attention.length) {
    const wants = (reason: string) => input.filters.attention.includes(reason)
    conditions.push(
      or(
        sql`false`,
        wants("overdue") ? sql`exists (select 1 ${overdueLoansOf(today)})` : undefined,
        wants("fines") ? sql`exists (select 1 ${unpaidFinesOf})` : undefined,
        // A member who left needs no renewal.
        wants("expired") ? sql`(${member.expiresOn} < ${today} and ${member.status} <> 'inactive')` : undefined
      )
    )
  }
  const where = and(...conditions)
  const [{ total }] = await db().select({ total: count() }).from(member).where(where)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const order = input.sort.map((rule) => (rule.desc ? sql`${member[rule.id]} desc nulls last` : asc(member[rule.id])))
  const rows = await selectMembers(today)
    .where(where)
    .orderBy(...(order.length ? order : [desc(member.createdAt)]), asc(member.id))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows: rows.map(toMember), total, page, pageSize: input.pageSize, pageCount }
}

function assertId(id: string): void {
  if (!idSchema.safeParse(id).success) {
    throw notFound("Anggota")
  }
}

export async function getMember(id: string): Promise<Member> {
  assertId(id)
  const [row] = await selectMembers(dayInWib(new Date())).where(eq(member.id, id))
  if (!row) {
    throw notFound("Anggota")
  }
  return toMember(row)
}

function rethrowDuplicate(error: unknown): never {
  const constraint = uniqueViolation(error)
  if (constraint === "member_phone_key") {
    throw new AppError(409, "PHONE_TAKEN", "Nomor telepon ini sudah dipakai anggota lain.", { phone: "Nomor ini sudah dipakai anggota lain." })
  }
  if (constraint === "member_identity_number_key") {
    throw new AppError(409, "IDENTITY_NUMBER_TAKEN", "Nomor induk ini sudah dipakai anggota lain.", { identityNumber: "Nomor induk ini sudah dipakai anggota lain." })
  }
  throw error
}

/** Holds the type until the member is saved, so it cannot be deleted in between. */
async function assertMemberType(tx: Transaction, id: string): Promise<void> {
  const [found] = await tx.select({ id: memberType.id }).from(memberType).where(eq(memberType.id, id)).for("key share")
  if (!found) {
    throw new AppError(400, "VALIDATION_ERROR", "Periksa kembali isian Anda.", { memberTypeId: "Jenis anggota ini sudah tidak ada. Pilih yang lain." })
  }
}

export async function createMember({ waOptIn, ...input }: MemberInput, actorId: string): Promise<Member> {
  const id = crypto.randomUUID()
  try {
    await db().transaction(async (tx) => {
      await assertMemberType(tx, input.memberTypeId)
      await tx.insert(member).values({ id, ...input, waOptInAt: waOptIn ? new Date() : null })
      await audit(tx, { userId: actorId, action: "member.create", entity: "member", entityId: id, data: { name: input.name, memberTypeId: input.memberTypeId, waOptIn } })
    })
  } catch (error) {
    rethrowDuplicate(error)
  }
  return getMember(id)
}

export async function updateMember(id: string, { waOptIn, ...patch }: UpdateMemberInput, actorId: string): Promise<Member> {
  assertId(id)
  try {
    await db().transaction(async (tx) => {
      const [before] = await tx.select().from(member).where(eq(member.id, id)).for("update")
      if (!before) {
        throw notFound("Anggota")
      }
      const changes = changedFields<UpdateMemberInput>({ ...before, waOptIn: before.waOptInAt !== null }, { ...patch, waOptIn })
      if (Object.keys(changes).length === 0) {
        return
      }
      // Contact details can be erased on request; the log is kept forever, so it only says that they changed.
      for (const field of ["phone", "email", "address"]) {
        if (field in changes) changes[field] = { changed: true }
      }
      if (patch.memberTypeId && "memberTypeId" in changes) {
        await assertMemberType(tx, patch.memberTypeId)
      }
      if (patch.status === "inactive" && "status" in changes) {
        const active = await tx.$count(loan, and(eq(loan.memberId, id), eq(loan.status, "active")))
        if (active > 0) {
          const message = `${before.name} masih meminjam ${active} buku. Selesaikan pengembaliannya dulu.`
          throw new AppError(409, "MEMBER_HAS_LOANS", message, { status: message })
        }
      }
      // Consent given earlier keeps its first date.
      const consent = "waOptIn" in changes ? { waOptInAt: waOptIn ? new Date() : null } : {}
      await tx.update(member).set({ ...patch, ...consent }).where(eq(member.id, id))
      await audit(tx, { userId: actorId, action: "member.update", entity: "member", entityId: id, data: changes })
    })
  } catch (error) {
    rethrowDuplicate(error)
  }
  return getMember(id)
}

/** Only for a member entered by mistake: anyone with a history is set to "Tidak aktif" instead. */
export async function deleteMember(id: string, actorId: string): Promise<void> {
  assertId(id)
  await db().transaction(async (tx) => {
    const [before] = await tx.select({ code: member.code, name: member.name }).from(member).where(eq(member.id, id)).for("update")
    if (!before) {
      throw notFound("Anggota")
    }
    for (const table of [loan, reservation, fine, visit, conversation]) {
      if ((await tx.$count(table, eq(table.memberId, id))) > 0) {
        throw new AppError(409, "MEMBER_HAS_HISTORY", `${before.name} punya riwayat di perpustakaan, jadi tidak dapat dihapus. Ubah statusnya menjadi "Tidak aktif".`)
      }
    }
    await tx.delete(member).where(eq(member.id, id))
    await audit(tx, { userId: actorId, action: "member.delete", entity: "member", entityId: id, data: before })
  })
}
