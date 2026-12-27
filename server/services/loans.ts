import { and, asc, count, desc, eq, ilike, inArray, lt, ne, or, sql, type SQL } from "drizzle-orm"

import type { ListResult } from "@/kit/data/list"
import { parseCode } from "@/lib/barcode"
import { addOpenDays, dayInWib, dueDay, lateDays, lateFine, type Day, type OpeningDays } from "@/lib/dates"
import { formatRupiah } from "@/lib/format"
import type { Block, CheckoutInput, Loan, ReturnInput, ReturnResult, ScannedMember } from "@/lib/schemas/loans"

import type { ListInput } from "../api"
import { db, type Database, type Transaction } from "../db"
import { book, bookCopy, fine, loan, member, memberType, reservation } from "../db/schema"
import { AppError, notFound } from "../errors"
import { audit } from "./audit"
import { assertId, containing, isId, pageOf, sorted } from "./catalog-lists"
import { getOpeningDays, getSettings, unpaidFines } from "./library"

/*
 * Every write locks in the same order, so two of them can never deadlock:
 * member, then copies by id, then loan, then reservation.
 */

type Reader = Database | Transaction

export const LOAN_SORTS = ["loanedAt", "dueOn", "returnedAt"] as const
export const LOAN_FILTERS = ["status", "member", "book"] as const

const dayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
const showDay = (day: Day | Date) => dayFormat.format(new Date(day))

function selectLoans(tx: Reader) {
  return tx
    .select({
      id: loan.id,
      checkoutId: loan.checkoutId,
      status: loan.status,
      memberId: loan.memberId,
      memberName: member.name,
      memberCode: member.code,
      bookId: book.id,
      bookTitle: book.title,
      copyId: loan.copyId,
      barcode: bookCopy.barcode,
      copyPrice: bookCopy.price,
      loanedAt: loan.loanedAt,
      dueOn: loan.dueOn,
      returnedAt: loan.returnedAt,
      renewalCount: loan.renewalCount,
      dailyFine: loan.dailyFine,
      maxFine: loan.maxFine,
      chargedDays: fine.lateDays,
      chargedFine: fine.amount,
    })
    .from(loan)
    .innerJoin(member, eq(member.id, loan.memberId))
    .innerJoin(bookCopy, eq(bookCopy.id, loan.copyId))
    .innerJoin(book, eq(book.id, bookCopy.bookId))
    .leftJoin(fine, and(eq(fine.loanId, loan.id), eq(fine.reason, "late")))
    .$dynamic()
}

type Row = Awaited<ReturnType<typeof selectLoans>>[number]

function toLoan({ dailyFine, maxFine, chargedDays, chargedFine, ...row }: Row, opening: OpeningDays, now: Date): Loan {
  // What was charged stays true even when holidays are edited later.
  const until = row.status === "active" ? now : row.returnedAt
  const late = chargedDays ?? (until ? lateDays(row.dueOn, dayInWib(until), opening) : 0)
  return {
    ...row,
    loanedAt: row.loanedAt.toISOString(),
    returnedAt: row.returnedAt?.toISOString() ?? null,
    lateDays: late,
    lateFine: row.status === "active" ? lateFine(late, dailyFine, maxFine) : (chargedFine ?? 0),
  }
}

async function findLoans(tx: Reader, where: SQL | undefined, now: Date): Promise<Loan[]> {
  const rows = await selectLoans(tx).where(where).orderBy(asc(bookCopy.barcode))
  const opening = await getOpeningDays(tx)
  return rows.map((row) => toLoan(row, opening, now))
}

export async function listLoans(input: ListInput<(typeof LOAN_SORTS)[number], (typeof LOAN_FILTERS)[number]>, now = new Date()): Promise<ListResult<Loan>> {
  const { status, member: members, book: books } = input.filters
  const conditions: (SQL | undefined)[] = []
  if (input.search) {
    const pattern = containing(input.search)
    conditions.push(or(ilike(member.name, pattern), ilike(member.code, pattern), ilike(book.title, pattern), ilike(bookCopy.barcode, pattern)))
  }
  if (status.length) {
    const stored = (["active", "returned", "lost"] as const).filter((value) => status.includes(value))
    conditions.push(or(inArray(loan.status, stored), status.includes("overdue") ? and(eq(loan.status, "active"), lt(loan.dueOn, dayInWib(now))) : undefined))
  }
  if (members.length) conditions.push(inArray(loan.memberId, members.filter(isId)))
  if (books.length) conditions.push(inArray(bookCopy.bookId, books.filter(isId)))
  const where = and(...conditions)
  const [{ total }] = await db()
    .select({ total: count() })
    .from(loan)
    .innerJoin(member, eq(member.id, loan.memberId))
    .innerJoin(bookCopy, eq(bookCopy.id, loan.copyId))
    .innerJoin(book, eq(book.id, bookCopy.bookId))
    .where(where)
  const { offset, ...page } = pageOf(total, input)
  const rows = await selectLoans(db())
    .where(where)
    .orderBy(...input.sort.map((rule) => sorted(sql`${loan[rule.id]}`, rule.desc)), desc(loan.loanedAt), asc(loan.id))
    .limit(input.pageSize)
    .offset(offset)
  const opening = await getOpeningDays()
  return { rows: rows.map((row) => toLoan(row, opening, now)), ...page }
}

export async function getLoan(id: string, tx: Reader = db(), now = new Date()): Promise<Loan> {
  assertId(id, "Peminjaman")
  const [found] = await findLoans(tx, eq(loan.id, id), now)
  if (!found) {
    throw notFound("Peminjaman")
  }
  return found
}

/** The copy's active loan, for the scan endpoint. */
export async function activeLoanOf(copyId: string): Promise<Loan | null> {
  const [found] = await findLoans(db(), and(eq(loan.copyId, copyId), eq(loan.status, "active")), new Date())
  return found ?? null
}

/** BR-1 without the numbers; renewals use it too. */
function standingBlocks(who: Pick<typeof member.$inferSelect, "name" | "status" | "expiresOn">, today: Day): Block[] {
  const blocks: Block[] = []
  if (who.status !== "active") {
    blocks.push({ code: "MEMBER_INACTIVE", message: `Keanggotaan ${who.name} ${who.status === "suspended" ? "sedang ditangguhkan" : "tidak aktif"}.` })
  }
  if (who.expiresOn && who.expiresOn < today) {
    blocks.push({ code: "MEMBER_EXPIRED", message: `Masa berlaku keanggotaan ${who.name} habis pada ${showDay(who.expiresOn)}.` })
  }
  return blocks
}

/** The member as the circulation desk sees them, with every reason (BR-1 to BR-3) not to lend `adding` more books. */
export async function memberStanding(tx: Reader, memberId: string, adding = 1, now = new Date()): Promise<{ member: ScannedMember; type: typeof memberType.$inferSelect }> {
  const [row] = await tx.select().from(member).innerJoin(memberType, eq(memberType.id, member.memberTypeId)).where(eq(member.id, memberId))
  if (!row) {
    throw notFound("Anggota")
  }
  const { member: who, member_type: type } = row
  const today = dayInWib(now)
  const [loans] = await tx
    .select({ active: count(), overdue: sql<number>`count(*) filter (where ${loan.dueOn} < ${today})`.mapWith(Number) })
    .from(loan)
    .where(and(eq(loan.memberId, memberId), eq(loan.status, "active")))
  const owed = await unpaidFines(tx, memberId)
  const { maxUnpaidFine } = await getSettings(tx)

  const blocks = standingBlocks(who, today)
  if (loans.overdue > 0) {
    blocks.push({ code: "HAS_OVERDUE", message: `Masih ada ${loans.overdue} buku telat yang belum dikembalikan.` })
  }
  if (owed > maxUnpaidFine) {
    blocks.push({ code: "FINE_LIMIT_REACHED", message: `Denda belum dibayar ${formatRupiah(owed)} melebihi batas ${formatRupiah(maxUnpaidFine)}.` })
  }
  if (loans.active + adding > type.loanLimit) {
    const room = type.loanLimit - loans.active
    blocks.push({
      code: "LOAN_LIMIT_REACHED",
      message: room > 0 ? `Batas pinjam ${type.loanLimit} buku. ${who.name} hanya dapat meminjam ${room} buku lagi.` : `Batas pinjam ${type.loanLimit} buku sudah tercapai.`,
    })
  }
  return {
    member: {
      id: who.id,
      code: who.code,
      name: who.name,
      memberTypeName: type.name,
      classOrUnit: who.classOrUnit,
      activeLoans: loans.active,
      loanLimit: type.loanLimit,
      unpaidFines: owed,
      dueOn: dueDay(today, type.loanDays, await getOpeningDays(tx)),
      blocks,
    },
    type,
  }
}

function refuse(block: Block | undefined): void {
  if (block) {
    throw new AppError(422, block.code, block.message)
  }
}

const lockMember = (tx: Transaction, id: string) => tx.select({ id: member.id }).from(member).where(eq(member.id, id)).for("update")

async function assertLendable(tx: Transaction, copy: { id: string; barcode: string; title: string; status: string; archivedAt: Date | null }, memberId: string): Promise<void> {
  if (copy.status === "available" && !copy.archivedAt) {
    return
  }
  let reason = "sudah diarsipkan."
  if (copy.status === "on_hold") {
    const [mine] = await tx
      .select({ id: reservation.id })
      .from(reservation)
      .where(and(eq(reservation.copyId, copy.id), eq(reservation.status, "ready"), eq(reservation.memberId, memberId)))
      .for("update")
    if (mine) {
      return
    }
    reason = "sedang ditahan untuk anggota yang memesannya."
  } else if (copy.status === "on_loan") {
    const [current] = await tx.select({ dueOn: loan.dueOn, memberId: loan.memberId }).from(loan).where(and(eq(loan.copyId, copy.id), eq(loan.status, "active")))
    reason = `sedang dipinjam${current?.memberId === memberId ? " anggota ini" : ""}${current ? ` sampai ${showDay(current.dueOn)}` : ""}.`
  } else if (copy.status === "maintenance") {
    reason = "sedang diperbaiki."
  } else if (copy.status === "lost") {
    reason = "tercatat hilang."
  } else if (copy.status === "withdrawn") {
    reason = "sudah ditarik dari koleksi."
  }
  throw new AppError(409, "COPY_NOT_AVAILABLE", `Buku ${copy.barcode} "${copy.title}" ${reason}`)
}

/** SIR-1: lends every copy or none. Sending the same `checkoutId` again returns the first result. */
export async function checkout(input: CheckoutInput, actorId: string, now = new Date()): Promise<Loan[]> {
  const { checkoutId } = input
  const memberId = input.memberId.toLowerCase()
  const copyIds = [...new Set(input.copyIds.map((id) => id.toLowerCase()))]
  return db().transaction(async (tx) => {
    // Two requests with one checkoutId run one after the other, so the second sees the first one's loans.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${checkoutId.toLowerCase()}, 0))`)
    const earlier = await findLoans(tx, eq(loan.checkoutId, checkoutId), now)
    if (earlier.length > 0) {
      if (earlier.length === copyIds.length && earlier.every((row) => row.memberId === memberId && copyIds.includes(row.copyId))) {
        return earlier
      }
      throw new AppError(409, "CHECKOUT_CONFLICT", "Transaksi ini sudah tersimpan dengan isi yang berbeda. Muat ulang halaman, lalu scan lagi.")
    }

    await lockMember(tx, memberId)
    const { member: borrower, type } = await memberStanding(tx, memberId, copyIds.length, now)
    refuse(borrower.blocks[0])

    await tx.select({ id: bookCopy.id }).from(bookCopy).where(inArray(bookCopy.id, copyIds)).orderBy(asc(bookCopy.id)).for("update")
    // Read after the lock, so a book archived while this waited is seen as archived.
    const copies = await tx
      .select({ id: bookCopy.id, barcode: bookCopy.barcode, status: bookCopy.status, title: book.title, archivedAt: book.archivedAt })
      .from(bookCopy)
      .innerJoin(book, eq(book.id, bookCopy.bookId))
      .where(inArray(bookCopy.id, copyIds))
      .orderBy(asc(bookCopy.barcode))
    if (copies.length !== copyIds.length) {
      throw notFound("Salah satu buku")
    }
    for (const copy of copies) {
      await assertLendable(tx, copy, memberId)
    }

    await tx.insert(loan).values(
      copies.map((copy) => ({
        checkoutId,
        memberId,
        copyId: copy.id,
        loanedAt: now,
        dueOn: borrower.dueOn,
        dailyFine: type.dailyFine,
        maxFine: type.maxFine,
        loanedBy: actorId,
      }))
    )
    await tx.update(bookCopy).set({ status: "on_loan" }).where(inArray(bookCopy.id, copyIds))
    await tx
      .update(reservation)
      .set({ status: "fulfilled", closedAt: now })
      .where(and(inArray(reservation.copyId, copyIds), eq(reservation.memberId, memberId), eq(reservation.status, "ready")))
    await audit(tx, {
      userId: actorId,
      action: "loan.checkout",
      entity: "member",
      entityId: memberId,
      data: { checkoutId, dueOn: borrower.dueOn, barcodes: copies.map((copy) => copy.barcode) },
    })
    return findLoans(tx, eq(loan.checkoutId, checkoutId), now)
  })
}

/** Why a loan that is over cannot be changed again, with what was charged: the first answer may have been lost on the way. */
async function alreadyClosed(tx: Reader, row: Loan): Promise<AppError> {
  const [{ total }] = await tx.select({ total: sql<number>`coalesce(sum(${fine.amount}), 0)::int` }).from(fine).where(eq(fine.loanId, row.id))
  const what = row.returnedAt ? `sudah dikembalikan ${row.memberName} pada ${showDay(new Date(row.returnedAt))}` : `sudah ditandai hilang saat dipinjam ${row.memberName}`
  return new AppError(409, "ALREADY_RETURNED", `Buku ${row.barcode} "${row.bookTitle}" ${what}.${total > 0 ? ` Denda tercatat ${formatRupiah(total)}.` : ""}`)
}

/** Locks member, copy and loan in the shared order and returns the loan, which must still be active. */
async function lockActiveLoan(tx: Transaction, target: Loan, now: Date): Promise<Loan & { dailyFine: number; maxFine: number | null }> {
  await lockMember(tx, target.memberId)
  await tx.select({ id: bookCopy.id }).from(bookCopy).where(eq(bookCopy.id, target.copyId)).for("update")
  const [rates] = await tx.select({ dailyFine: loan.dailyFine, maxFine: loan.maxFine }).from(loan).where(eq(loan.id, target.id)).for("update")
  // Read again: another request may have closed it while this one waited.
  const current = await getLoan(target.id, tx, now)
  if (current.status !== "active") {
    throw await alreadyClosed(tx, current)
  }
  return { ...current, ...rates }
}

type NewFine = { reason: "late" | "damaged" | "lost"; amount: number; lateDays?: number }

/** Stores the fines that cost something. */
async function charge(tx: Transaction, row: Loan, fines: NewFine[], now: Date): Promise<NewFine[]> {
  const owed = fines.filter((entry) => entry.amount > 0)
  if (owed.length > 0) {
    await tx.insert(fine).values(owed.map((entry) => ({ ...entry, loanId: row.id, memberId: row.memberId, createdAt: now })))
  }
  return owed
}

/** SIR-8: holds the copy for the first person waiting. Returns whether someone was. */
async function holdForQueue(tx: Transaction, row: Loan, now: Date): Promise<boolean> {
  // All rows, not `limit 1`: when two copies come back together, the second request must see the next person, not nobody.
  const [next] = await tx
    .select({ id: reservation.id })
    .from(reservation)
    .where(and(eq(reservation.bookId, row.bookId), eq(reservation.status, "waiting")))
    .orderBy(asc(reservation.createdAt), asc(reservation.id))
    .for("update")
  if (!next) {
    return false
  }
  const { holdDays } = await getSettings(tx)
  const expiresOn = addOpenDays(dayInWib(now), holdDays, await getOpeningDays(tx))
  await tx.update(reservation).set({ status: "ready", copyId: row.copyId, expiresOn }).where(eq(reservation.id, next.id))
  return true
}

/** SIR-3 and SIR-4: a scanned book comes back. */
export async function returnCopy(input: ReturnInput, actorId: string, now = new Date()): Promise<ReturnResult> {
  const code = parseCode(input.barcode)
  return db().transaction(async (tx) => {
    const [copy] = code.kind === "copy" ? await tx.select({ id: bookCopy.id, barcode: bookCopy.barcode, title: book.title }).from(bookCopy).innerJoin(book, eq(book.id, bookCopy.bookId)).where(eq(bookCopy.barcode, code.value)) : []
    if (!copy) {
      throw new AppError(404, "BARCODE_UNKNOWN", `Kode ${code.value} bukan buku perpustakaan ini. Scan label yang berawalan BK.`)
    }
    const [latest] = await tx.select({ id: loan.id }).from(loan).where(eq(loan.copyId, copy.id)).orderBy(sql`${loan.status} = 'active' desc`, desc(loan.loanedAt)).limit(1)
    if (!latest) {
      throw new AppError(409, "ALREADY_RETURNED", `Buku ${copy.barcode} "${copy.title}" tidak sedang dipinjam.`)
    }
    const current = await lockActiveLoan(tx, await getLoan(latest.id, tx, now), now)

    const damaged = input.condition === "damaged"
    const fines = await charge(
      tx,
      current,
      [
        { reason: "late", amount: current.lateFine, lateDays: current.lateDays },
        { reason: "damaged", amount: damaged ? (input.damageFee ?? 0) : 0 },
      ],
      now
    )
    await tx.update(loan).set({ status: "returned", returnedAt: now, returnedBy: actorId }).where(eq(loan.id, current.id))
    const copyStatus = damaged ? "maintenance" : (await holdForQueue(tx, current, now)) ? "on_hold" : "available"
    await tx.update(bookCopy).set({ status: copyStatus, condition: input.condition }).where(eq(bookCopy.id, copy.id))
    await audit(tx, { userId: actorId, action: "loan.return", entity: "loan", entityId: current.id, data: { condition: input.condition, fines, copyStatus } })
    return { loan: await getLoan(current.id, tx, now), fines: fines as ReturnResult["fines"], copyStatus }
  })
}

/** SIR-6 and BR-8. */
export async function renewLoan(id: string, actorId: string, now = new Date(), expectedDueOn?: string): Promise<Loan> {
  return db().transaction(async (tx) => {
    const current = await lockActiveLoan(tx, await getLoan(id, tx, now), now)
    if (expectedDueOn && expectedDueOn !== current.dueOn) {
      throw new AppError(409, "ALREADY_RENEWED", `Jatuh tempo "${current.bookTitle}" sudah berubah menjadi ${showDay(current.dueOn)}. Muat ulang daftar sebelum memperpanjang lagi.`)
    }
    const today = dayInWib(now)
    const [{ member: borrower, member_type: type }] = await tx.select().from(member).innerJoin(memberType, eq(memberType.id, member.memberTypeId)).where(eq(member.id, current.memberId))
    refuse(standingBlocks(borrower, today)[0])

    const deny = (reason: string) => new AppError(422, "RENEWAL_NOT_ALLOWED", `"${current.bookTitle}" tidak dapat diperpanjang: ${reason}`)
    if (current.dueOn < today) {
      throw deny(`sudah lewat jatuh tempo ${showDay(current.dueOn)}.`)
    }
    if (current.renewalCount >= type.maxRenewals) {
      throw deny(type.maxRenewals === 0 ? `${type.name} tidak mendapat perpanjangan.` : `sudah mencapai batas ${type.maxRenewals} kali.`)
    }
    const [waiting] = await tx
      .select({ id: reservation.id })
      .from(reservation)
      .where(and(eq(reservation.bookId, current.bookId), eq(reservation.status, "waiting"), ne(reservation.memberId, current.memberId)))
      .limit(1)
    if (waiting) {
      throw deny("sudah dipesan anggota lain.")
    }

    const dueOn = dueDay(current.dueOn, type.loanDays, await getOpeningDays(tx))
    await tx.update(loan).set({ dueOn, renewalCount: current.renewalCount + 1 }).where(eq(loan.id, id))
    await audit(tx, { userId: actorId, action: "loan.renew", entity: "loan", entityId: id, data: { dueOn: { from: current.dueOn, to: dueOn } } })
    return getLoan(id, tx, now)
  })
}

/** SIR-5: closes the loan with the late fine up to today and the replacement cost. */
export async function markLost(id: string, fee: number, actorId: string, now = new Date()): Promise<Loan> {
  return db().transaction(async (tx) => {
    const current = await lockActiveLoan(tx, await getLoan(id, tx, now), now)
    const fines = await charge(
      tx,
      current,
      [
        { reason: "late", amount: current.lateFine, lateDays: current.lateDays },
        { reason: "lost", amount: fee },
      ],
      now
    )
    await tx.update(loan).set({ status: "lost" }).where(eq(loan.id, id))
    await tx.update(bookCopy).set({ status: "lost" }).where(eq(bookCopy.id, current.copyId))
    await audit(tx, { userId: actorId, action: "loan.mark_lost", entity: "loan", entityId: id, data: { fines } })
    return getLoan(id, tx, now)
  })
}
