import { asc, count, eq, sql } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { id as idSchema } from "@/lib/schemas/common"
import type { MemberType, MemberTypeInput } from "@/lib/schemas/members"

import type { ListInput } from "../api"
import { db } from "../db"
import { member, memberType } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"
import { changedFields } from "./settings"

const columns = {
  id: memberType.id,
  name: memberType.name,
  loanLimit: memberType.loanLimit,
  loanDays: memberType.loanDays,
  maxRenewals: memberType.maxRenewals,
  dailyFine: memberType.dailyFine,
  maxFine: memberType.maxFine,
  memberCount: sql<number>`(select count(*)::int from "member" where "member"."member_type_id" = "member_type"."id")`,
}

export async function listMemberTypes(input: ListInput<never, never>): Promise<ListResult<MemberType>> {
  const [{ total }] = await db().select({ total: count() }).from(memberType)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const rows = await db()
    .select(columns)
    .from(memberType)
    .orderBy(asc(memberType.name))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows, total, page, pageSize: input.pageSize, pageCount }
}

async function getMemberType(id: string): Promise<MemberType> {
  const [row] = await db().select(columns).from(memberType).where(eq(memberType.id, id))
  if (!row) {
    throw notFound("Jenis anggota")
  }
  return row
}

function assertId(id: string): void {
  if (!idSchema.safeParse(id).success) {
    throw notFound("Jenis anggota")
  }
}

function rethrowDuplicateName(error: unknown): never {
  if (uniqueViolation(error) === "member_type_name_key") {
    throw new AppError(409, "MEMBER_TYPE_NAME_TAKEN", "Nama jenis anggota ini sudah dipakai.", { name: "Nama ini sudah dipakai." })
  }
  throw error
}

export async function createMemberType(input: MemberTypeInput, actorId: string): Promise<MemberType> {
  const id = crypto.randomUUID()
  try {
    await db().transaction(async (tx) => {
      await tx.insert(memberType).values({ id, ...input })
      await audit(tx, { userId: actorId, action: "member_type.create", entity: "member_type", entityId: id, data: input })
    })
  } catch (error) {
    rethrowDuplicateName(error)
  }
  return getMemberType(id)
}

/** Existing loans keep their own due day, daily fine and maximum fine (BR-7). */
export async function updateMemberType(id: string, patch: Partial<MemberTypeInput>, actorId: string): Promise<MemberType> {
  assertId(id)
  try {
    await db().transaction(async (tx) => {
      const [before] = await tx.select().from(memberType).where(eq(memberType.id, id)).for("update")
      if (!before) {
        throw notFound("Jenis anggota")
      }
      const changes = changedFields<MemberTypeInput>(before, patch)
      if (Object.keys(changes).length === 0) {
        return
      }
      await tx.update(memberType).set(patch).where(eq(memberType.id, id))
      await audit(tx, { userId: actorId, action: "member_type.update", entity: "member_type", entityId: id, data: changes })
    })
  } catch (error) {
    rethrowDuplicateName(error)
  }
  return getMemberType(id)
}

export async function deleteMemberType(id: string, actorId: string): Promise<void> {
  assertId(id)
  await db().transaction(async (tx) => {
    // Locks every type in one order, so two admins cannot delete the last two at once.
    const types = await tx.select().from(memberType).orderBy(asc(memberType.id)).for("update")
    const target = types.find((type) => type.id === id)
    if (!target) {
      throw notFound("Jenis anggota")
    }
    const members = await tx.$count(member, eq(member.memberTypeId, id))
    if (members > 0) {
      throw new AppError(409, "MEMBER_TYPE_IN_USE", `"${target.name}" masih dipakai ${members} anggota. Pindahkan mereka ke jenis lain dulu.`)
    }
    if (types.length === 1) {
      throw new AppError(409, "LAST_MEMBER_TYPE", "Harus ada minimal satu jenis anggota.")
    }
    await tx.delete(memberType).where(eq(memberType.id, id))
    await audit(tx, { userId: actorId, action: "member_type.delete", entity: "member_type", entityId: id, data: { name: target.name } })
  })
}
