import { and, count, desc, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm"
import { z } from "zod"

import type { ListResult } from "@/kit/data/list"
import { addDays, startOfDay } from "@/lib/dates"
import { day } from "@/lib/schemas/common"

import { validate, type ListInput } from "../api"
import { db } from "../db"
import { auditLog, user } from "../db/schema"

/** `group` is the part of the action before the dot, such as "fine". `from` and `to` are WIB days, both included. */
export const AUDIT_FILTERS = ["group", "user", "from", "to"] as const

const rangeSchema = z.object({ from: day.optional(), to: day.optional() })

/** The name people know the record by, or null once it is gone.. */
const label = sql<string | null>`case
  when "audit_log"."entity" = 'user' then (select u.name from "user" u where u.id = "audit_log"."entity_id")
  when "audit_log"."entity_id" !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then null
  when "audit_log"."entity" = 'member' then (select m.name || ' (' || m.code || ')' from member m where m.id = "audit_log"."entity_id"::uuid)
  when "audit_log"."entity" = 'checkout' then (select m.name || ' (' || m.code || ')' from member m where m.id = ("audit_log"."data" ->> 'memberId')::uuid)
  when "audit_log"."entity" = 'book' then (select b.title from book b where b.id = "audit_log"."entity_id"::uuid)
  when "audit_log"."entity" = 'book_copy' then (select c.barcode || ' ' || b.title from book_copy c join book b on b.id = c.book_id where c.id = "audit_log"."entity_id"::uuid)
  when "audit_log"."entity" = 'loan' then (select c.barcode || ' ' || b.title || ', ' || m.name from loan l join book_copy c on c.id = l.copy_id join book b on b.id = c.book_id join member m on m.id = l.member_id where l.id = "audit_log"."entity_id"::uuid)
  when "audit_log"."entity" = 'fine' then (select m.name || ' (' || m.code || ')' from fine f join member m on m.id = f.member_id where f.id = "audit_log"."entity_id"::uuid)
end`

/** OPR-5, newest first. */
export async function listAudit(input: ListInput<never, (typeof AUDIT_FILTERS)[number]>): Promise<ListResult<{ id: string }>> {
  const { group, user: users } = input.filters
  const { from, to } = validate(rangeSchema, { from: input.filters.from[0], to: input.filters.to[0] })
  const conditions: SQL[] = []
  if (group.length) {
    conditions.push(inArray(sql`split_part(${auditLog.action}, '.', 1)`, group))
  }
  if (users.length) {
    conditions.push(inArray(auditLog.userId, users))
  }
  if (from) {
    conditions.push(gte(auditLog.createdAt, startOfDay(from)))
  }
  if (to) {
    conditions.push(lt(auditLog.createdAt, startOfDay(addDays(to, 1))))
  }
  const where = and(...conditions)
  const [{ total }] = await db().select({ total: count() }).from(auditLog).where(where)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const rows = await db()
    .select({ id: auditLog.id, userName: user.name, action: auditLog.action, label, data: auditLog.data, createdAt: auditLog.createdAt })
    .from(auditLog)
    .leftJoin(user, eq(auditLog.userId, user.id))
    .where(where)
    // Ids grow with time, and the primary key serves this order.
    .orderBy(desc(auditLog.id))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows: rows.map((row) => ({ ...row, id: String(row.id), createdAt: row.createdAt.toISOString() })), total, page, pageSize: input.pageSize, pageCount }
}
