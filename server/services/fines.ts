import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"
import type { z } from "zod"

import type { ListResult } from "@/kit/data/list"
import { formatRupiah } from "@/lib/format"
import { id as uuid } from "@/lib/schemas/common"
import type { correctionSchema, Fine, FineDetail, paymentSchema } from "@/lib/schemas/fines"

import type { ListInput } from "../api"
import { db, type Transaction } from "../db"
import { book, bookCopy, fine, finePayment, fineReason, fineStatus, loan, member, user } from "../db/schema"
import { AppError, notFound, uniqueViolation } from "../errors"
import { audit } from "./audit"
import { fineOutstanding } from "./library"

export const FINE_SORTS = ["createdAt", "amount", "outstanding"] as const
export const FINE_FILTERS = ["status", "reason", "member", "book"] as const

const columns = {
  id: fine.id,
  loanId: fine.loanId,
  memberId: fine.memberId,
  memberName: member.name,
  memberCode: member.code,
  bookTitle: book.title,
  barcode: bookCopy.barcode,
  reason: fine.reason,
  amount: fine.amount,
  /** Payments minus corrections. */
  paid: sql<number>`coalesce((select sum(${finePayment.amount}) from ${finePayment} where ${finePayment.fineId} = "fine"."id"), 0)::int`,
  outstanding: fineOutstanding,
  lateDays: fine.lateDays,
  status: fine.status,
  waivedByName: user.name,
  waivedReason: fine.waivedReason,
  createdAt: fine.createdAt,
}

const isUuid = (value: string) => uuid.safeParse(value).success
const known = <T extends string>(all: readonly T[], values: string[]) => all.filter((value) => values.includes(value))

const selectFines = () =>
  db()
    .select(columns)
    .from(fine)
    .innerJoin(member, eq(fine.memberId, member.id))
    .innerJoin(loan, eq(fine.loanId, loan.id))
    .innerJoin(bookCopy, eq(loan.copyId, bookCopy.id))
    .innerJoin(book, eq(bookCopy.bookId, book.id))
    .leftJoin(user, eq(fine.waivedBy, user.id))

type Row = Omit<Fine, "createdAt"> & { createdAt: Date }
const toFine = (row: Row): Fine => ({ ...row, createdAt: row.createdAt.toISOString() })

/** `totalOutstanding` adds up every fine that matches, not only this page. */
export async function listFines(
  input: ListInput<(typeof FINE_SORTS)[number], (typeof FINE_FILTERS)[number]>
): Promise<ListResult<Fine> & { totalOutstanding: number }> {
  const { status, reason, member: members, book: books } = input.filters
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    const pattern = `%${input.search.replace(/[\\%_]/g, "\\$&")}%`
    conditions.push(or(ilike(member.name, pattern), ilike(member.code, pattern), ilike(book.title, pattern), ilike(bookCopy.barcode, pattern)))
  }
  if (status.length) {
    conditions.push(inArray(fine.status, known(fineStatus.enumValues, status)))
  }
  if (reason.length) {
    conditions.push(inArray(fine.reason, known(fineReason.enumValues, reason)))
  }
  if (members.length) {
    conditions.push(inArray(fine.memberId, members.filter(isUuid)))
  }
  if (books.length) {
    conditions.push(inArray(bookCopy.bookId, books.filter(isUuid)))
  }
  const where = and(...conditions)
  const [{ total, totalOutstanding }] = await db()
    // A sum of integers is a bigint, which the driver returns as text.
    .select({ total: count(), totalOutstanding: sql`coalesce(sum(${fineOutstanding}), 0)`.mapWith(Number) })
    .from(fine)
    .innerJoin(member, eq(fine.memberId, member.id))
    .innerJoin(loan, eq(fine.loanId, loan.id))
    .innerJoin(bookCopy, eq(loan.copyId, bookCopy.id))
    .innerJoin(book, eq(bookCopy.bookId, book.id))
    .where(where)
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize))
  const page = Math.min(input.page, pageCount)
  const order = input.sort.map((rule) => (rule.desc ? desc(columns[rule.id]) : asc(columns[rule.id])))
  const rows = await selectFines()
    .where(where)
    .orderBy(...(order.length ? order : [desc(fine.createdAt)]), asc(fine.id))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize)
  return { rows: rows.map(toFine), total, totalOutstanding, page, pageSize: input.pageSize, pageCount }
}

export async function getFine(id: string): Promise<FineDetail> {
  const [row] = isUuid(id) ? await selectFines().where(eq(fine.id, id)) : []
  if (!row) {
    throw notFound("Denda")
  }
  const payments = await db()
    .select({ id: finePayment.id, amount: finePayment.amount, method: finePayment.method, note: finePayment.note, receivedByName: user.name, paidAt: finePayment.paidAt })
    .from(finePayment)
    .innerJoin(user, eq(finePayment.receivedBy, user.id))
    .where(eq(finePayment.fineId, id))
    .orderBy(asc(finePayment.paidAt), asc(finePayment.id))
  return { ...toFine(row), payments: payments.map((payment) => ({ ...payment, paidAt: payment.paidAt.toISOString() })) }
}

/** Locks the fine, so changes to its money happen one at a time, then adds up what was paid. */
async function lockFine(tx: Transaction, id: string) {
  const [row] = isUuid(id) ? await tx.select({ amount: fine.amount, status: fine.status }).from(fine).where(eq(fine.id, id)).for("update") : []
  if (!row) {
    throw notFound("Denda")
  }
  // A separate statement on purpose: only one that starts after the lock sees the payment we waited for.
  const [{ paid }] = await tx.select({ paid: sql<number>`coalesce(sum(${finePayment.amount}), 0)::int` }).from(finePayment).where(eq(finePayment.fineId, id))
  return { ...row, paid }
}

const alreadyWaived = () => new AppError(409, "FINE_WAIVED", "Denda ini sudah dibebaskan.")
const alreadyPaid = () => new AppError(409, "FINE_PAID", "Denda ini sudah lunas.")
const reusedPaymentId = () =>
  new AppError(409, "PAYMENT_ID_REUSED", "Formulir ini sudah tercatat dengan isi yang berbeda. Tutup formulir, lalu periksa riwayat pembayarannya.")

type Entry = z.output<typeof paymentSchema>

/**
 * Adds one signed row to `fine_payment` and keeps the status in step. `check`
 * refuses what the rules forbid. The same entry sent again changes nothing.
 */
async function addEntry(id: string, input: Entry, action: string, actorId: string, check: (current: Awaited<ReturnType<typeof lockFine>>) => void) {
  const { paymentId, amount, method, note } = input
  try {
    await db().transaction(async (tx) => {
      const current = await lockFine(tx, id)
      const [earlier] = await tx.select().from(finePayment).where(eq(finePayment.id, paymentId))
      if (earlier) {
        if (earlier.fineId === id && earlier.amount === amount && earlier.method === method && earlier.note === note) {
          return
        }
        throw reusedPaymentId()
      }
      check(current)
      const outstanding = current.amount - current.paid - amount
      await tx.insert(finePayment).values({ id: paymentId, fineId: id, amount, method, note, receivedBy: actorId })
      await tx.update(fine).set({ status: outstanding === 0 ? "paid" : "unpaid" }).where(eq(fine.id, id))
      await audit(tx, { userId: actorId, action, entity: "fine", entityId: id, data: { paymentId, amount, method, note, outstanding } })
    })
  } catch (error) {
    // The same id used on another fine at the same moment, which this fine's lock does not cover.
    throw uniqueViolation(error) === "fine_payment_pkey" ? reusedPaymentId() : error
  }
  return getFine(id)
}

/** DND-2. */
export function payFine(id: string, input: Entry, actorId: string): Promise<FineDetail> {
  return addEntry(id, input, "fine.payment", actorId, ({ status, amount, paid }) => {
    if (status === "waived") throw alreadyWaived()
    if (status === "paid") throw alreadyPaid()
    if (input.amount > amount - paid) {
      const message = `Sisa denda ini ${formatRupiah(amount - paid)}. Pembayaran tidak boleh lebih.`
      throw new AppError(422, "PAYMENT_TOO_LARGE", message, { amount: message })
    }
  })
}

/** DND-4: payments are never edited, so a mistake is taken back with a negative row. */
export function correctFine(id: string, input: z.output<typeof correctionSchema>, actorId: string): Promise<FineDetail> {
  return addEntry(id, { ...input, amount: -input.amount }, "fine.correction", actorId, ({ status, paid }) => {
    if (status === "waived") throw alreadyWaived()
    if (input.amount > paid) {
      const message = `Pembayaran yang tercatat ${formatRupiah(paid)}. Koreksi tidak boleh lebih.`
      throw new AppError(422, "CORRECTION_TOO_LARGE", message, { amount: message })
    }
  })
}

/** DND-3: forgives what is left. Money already received stays recorded. */
export async function waiveFine(id: string, reason: string, actorId: string): Promise<FineDetail> {
  await db().transaction(async (tx) => {
    const { status, amount, paid } = await lockFine(tx, id)
    if (status === "waived") throw alreadyWaived()
    if (status === "paid") throw alreadyPaid()
    await tx.update(fine).set({ status: "waived", waivedBy: actorId, waivedReason: reason }).where(eq(fine.id, id))
    await audit(tx, { userId: actorId, action: "fine.waive", entity: "fine", entityId: id, data: { reason, amount: amount - paid } })
  })
  return getFine(id)
}
