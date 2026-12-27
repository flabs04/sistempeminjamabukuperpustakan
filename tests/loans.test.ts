import { and, eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import * as lostRoute from "@/app/api/loans/[id]/mark-lost/route"
import * as renewRoute from "@/app/api/loans/[id]/renew/route"
import * as loanRoute from "@/app/api/loans/[id]/route"
import * as checkoutRoute from "@/app/api/loans/checkout/route"
import * as returnRoute from "@/app/api/loans/return/route"
import * as loansRoute from "@/app/api/loans/route"
import type { Loan } from "@/lib/schemas/loans"
import { db } from "@/server/db"
import { auditLog, book, bookCopy, fine, finePayment, holiday, librarySettings, loan, member, memberType, reservation } from "@/server/db/schema"
import { checkout, getLoan, markLost, renewLoan, returnCopy } from "@/server/services/loans"

import { cookieFor, make, none, params, request, resetDatabase } from "./helpers"

/** Friday 1 January 2027 in WIB; a 7-day loan is due on Friday the 8th. */
const JAN_1 = at("2027-01-01")
let staff: string
let typeId: string

function at(day: string, time = "10:00") {
  return new Date(`${day}T${time}:00+07:00`)
}

beforeEach(async () => {
  await resetDatabase()
  staff = (await make("librarian")).id
  typeId = (await db().insert(memberType).values({ name: "Siswa", loanLimit: 3, loanDays: 7, maxRenewals: 1, dailyFine: 500 }).returning())[0].id
})
afterAll(() => db().$client.end())

const addMember = async (values: Partial<typeof member.$inferInsert> = {}) => (await db().insert(member).values({ memberTypeId: typeId, name: "Budi Uji", ...values }).returning())[0]

/** One title with `count` copies. */
async function addCopies(count = 1, values: Partial<typeof bookCopy.$inferInsert> = {}, title = "Laskar Pelangi") {
  const [item] = await db().insert(book).values({ title }).returning()
  return db().insert(bookCopy).values(Array.from({ length: count }, () => ({ bookId: item.id, ...values }))).returning()
}

const lend = (memberId: string, copyIds: string[], now = JAN_1, checkoutId: string = crypto.randomUUID()) => checkout({ checkoutId, memberId, copyIds }, staff, now)
const bringBack = (barcode: string, now: Date, extra: { condition?: "good" | "fair" | "damaged"; damageFee?: number } = {}) => returnCopy({ barcode, ...extra }, staff, now)
const copyStatus = async (id: string) => (await db().select().from(bookCopy).where(eq(bookCopy.id, id)))[0].status
const finesOf = (loanId: string) => db().select().from(fine).where(eq(fine.loanId, loanId))
const setType = (values: Partial<typeof memberType.$inferInsert>) => db().update(memberType).set(values).where(eq(memberType.id, typeId))
const refused = (status: number, code: string, message = "") => expect.objectContaining({ status, code, message: expect.stringContaining(message) })

describe("access", () => {
  it("refuses visitors and viewers on every route", async () => {
    const viewer = await cookieFor((await make("viewer")).email)
    const id = crypto.randomUUID()
    for (const [cookie, status] of [["", 401], [viewer, 403]] as const) {
      expect((await loansRoute.GET(request(cookie, "/api/loans"), none)).status).toBe(status)
      expect((await loanRoute.GET(request(cookie, `/api/loans/${id}`), params({ id }))).status).toBe(status)
      expect((await checkoutRoute.POST(request(cookie, "/api/loans/checkout", "POST", {}), none)).status).toBe(status)
      expect((await returnRoute.POST(request(cookie, "/api/loans/return", "POST", {}), none)).status).toBe(status)
      expect((await renewRoute.POST(request(cookie, `/api/loans/${id}/renew`, "POST"), params({ id }))).status).toBe(status)
      expect((await lostRoute.POST(request(cookie, `/api/loans/${id}/mark-lost`, "POST", { fee: 0 }), params({ id }))).status).toBe(status)
    }
  })

  it("lets both an admin and a librarian lend, return, renew and close a loan over HTTP", async () => {
    const who = await addMember()
    for (const cookie of [await cookieFor("librarian@example.com"), await cookieFor((await make("admin")).email)]) {
      const copies = await addCopies(2)
      const lent = await checkoutRoute.POST(request(cookie, "/api/loans/checkout", "POST", { checkoutId: crypto.randomUUID(), memberId: who.id, copyIds: copies.map((copy) => copy.id) }), none)
      expect(lent.status).toBe(201)
      const loans: Loan[] = await lent.json()
      expect(loans).toHaveLength(2)
      const { id } = loans.find((row) => row.copyId === copies[1].id)!
      const { dueOn } = await getLoan(id)
      const renew = () => renewRoute.POST(request(cookie, `/api/loans/${id}/renew`, "POST", { dueOn }), params({ id }))
      expect((await renew()).status).toBe(201)
      // The same request again, as after a lost answer, must not add a second renewal.
      expect((await renew()).status).toBe(409)
      expect((await getLoan(id)).renewalCount).toBe(1)
      expect((await returnRoute.POST(request(cookie, "/api/loans/return", "POST", { barcode: ` ${copies[0].barcode.toLowerCase()} ` }), none)).status).toBe(201)
      const lost = await lostRoute.POST(request(cookie, `/api/loans/${id}/mark-lost`, "POST", { fee: 0 }), params({ id }))
      expect(await lost.json()).toMatchObject({ status: "lost", returnedAt: null })
      expect((await loanRoute.GET(request(cookie, `/api/loans/${id}`), params({ id }))).status).toBe(200)
    }
  })

  it("rejects invalid input", async () => {
    const cookie = await cookieFor("librarian@example.com")
    const send = async (body: unknown) => (await checkoutRoute.POST(request(cookie, "/", "POST", body), none)).status
    const id = crypto.randomUUID()
    expect(await send({ checkoutId: id, memberId: id, copyIds: [] })).toBe(400)
    expect(await send({ checkoutId: id, memberId: id, copyIds: [id, id] })).toBe(400)
    expect((await returnRoute.POST(request(cookie, "/", "POST", { barcode: "BK000001", damageFee: 5000 }), none)).status).toBe(400)
    expect((await lostRoute.POST(request(cookie, "/", "POST", { fee: -1 }), params({ id }))).status).toBe(400)
    expect((await loanRoute.GET(request(cookie, "/"), params({ id: "bukan-uuid" }))).status).toBe(404)
  })
})

describe("checkout", () => {
  it("lends, snapshots the due day and rate, and writes the log", async () => {
    await setType({ maxFine: 10_000 })
    const who = await addMember()
    const copies = await addCopies(2)
    const loans = await lend(who.id, copies.map((copy) => copy.id))
    expect(loans.map((row) => row.dueOn)).toEqual(["2027-01-08", "2027-01-08"])
    expect(loans[0]).toMatchObject({ status: "active", memberCode: who.code, bookTitle: "Laskar Pelangi", lateDays: 0, lateFine: 0, renewalCount: 0 })
    const rows = await db().select().from(loan)
    expect(rows[0]).toMatchObject({ dailyFine: 500, maxFine: 10_000, loanedBy: staff })
    expect(await copyStatus(copies[0].id)).toBe("on_loan")
    const [log] = await db().select().from(auditLog).where(eq(auditLog.action, "loan.checkout"))
    expect(log).toMatchObject({ userId: staff, entityId: who.id, data: { barcodes: copies.map((copy) => copy.barcode), dueOn: "2027-01-08" } })
  })

  it("BR-1: needs an active member whose membership has not passed", async () => {
    const [copy] = await addCopies()
    for (const status of ["suspended", "inactive"] as const) {
      await expect(lend((await addMember({ status })).id, [copy.id])).rejects.toEqual(refused(422, "MEMBER_INACTIVE"))
    }
    await expect(lend((await addMember({ expiresOn: "2026-12-31" })).id, [copy.id])).rejects.toEqual(refused(422, "MEMBER_EXPIRED", "31 Des 2026"))
    // The last day still counts, until midnight in WIB.
    const lastDay = await addMember({ expiresOn: "2027-01-01" })
    await expect(lend(lastDay.id, [copy.id], at("2027-01-02", "00:01"))).rejects.toEqual(refused(422, "MEMBER_EXPIRED"))
    expect(await lend(lastDay.id, [copy.id], at("2027-01-01", "23:59"))).toHaveLength(1)
  })

  it("BR-2: allows up to the limit and not one more", async () => {
    const who = await addMember()
    const copies = await addCopies(5)
    await lend(who.id, [copies[0].id])
    await expect(lend(who.id, copies.slice(1, 4).map((copy) => copy.id))).rejects.toEqual(refused(422, "LOAN_LIMIT_REACHED", "2 buku lagi"))
    expect(await lend(who.id, [copies[1].id, copies[2].id])).toHaveLength(2)
    await expect(lend(who.id, [copies[3].id])).rejects.toEqual(refused(422, "LOAN_LIMIT_REACHED", "Batas pinjam 3 buku sudah tercapai."))
  })

  it("BR-3: refuses from the day after the due day while a book is late", async () => {
    const who = await addMember()
    const [first, second] = await addCopies(2)
    await lend(who.id, [first.id])
    await expect(lend(who.id, [second.id], at("2027-01-09", "00:01"))).rejects.toEqual(refused(422, "HAS_OVERDUE"))
    expect(await lend(who.id, [second.id], at("2027-01-08", "23:59"))).toHaveLength(1)
  })

  it("BR-3: allows unpaid fines up to the limit, counting what was already paid", async () => {
    const who = await addMember()
    const [old, next] = await addCopies(2)
    const [{ id: loanId }] = await lend(who.id, [old.id])
    await bringBack(old.barcode, JAN_1)
    const [owed] = await db().insert(fine).values({ loanId, memberId: who.id, reason: "damaged", amount: 20_001 }).returning()
    await expect(lend(who.id, [next.id])).rejects.toEqual(refused(422, "FINE_LIMIT_REACHED", "Rp 20.001"))
    await db().insert(finePayment).values({ id: crypto.randomUUID(), fineId: owed.id, amount: 1, method: "cash", receivedBy: staff })
    expect(await lend(who.id, [next.id])).toHaveLength(1)
  })

  it("BR-4: refuses every status except available, and archived books, naming the book", async () => {
    const who = await addMember()
    for (const [status, reason] of [["on_hold", "ditahan"], ["maintenance", "diperbaiki"], ["lost", "hilang"], ["withdrawn", "ditarik"]] as const) {
      const [copy] = await addCopies(1, { status })
      await expect(lend(who.id, [copy.id])).rejects.toEqual(refused(409, "COPY_NOT_AVAILABLE", reason))
    }
    const [archived] = await addCopies()
    await db().update(book).set({ archivedAt: JAN_1 }).where(eq(book.id, archived.bookId))
    await expect(lend(who.id, [archived.id])).rejects.toEqual(refused(409, "COPY_NOT_AVAILABLE", "diarsipkan"))
    const [taken] = await addCopies()
    await lend(who.id, [taken.id])
    await expect(lend((await addMember()).id, [taken.id])).rejects.toEqual(refused(409, "COPY_NOT_AVAILABLE", `Buku ${taken.barcode} "Laskar Pelangi" sedang dipinjam sampai 8 Jan 2027.`))
  })

  it("BR-5: moves a due day on a closed day to the next open day", async () => {
    await db().insert(holiday).values({ date: "2027-01-11", name: "Libur uji" })
    const [copy] = await addCopies()
    // 3 + 7 = Sunday the 10th, Monday is a holiday.
    expect((await lend((await addMember()).id, [copy.id], at("2027-01-03")))[0].dueOn).toBe("2027-01-12")
  })

  it("BR-12: counts from today in WIB, not in UTC", async () => {
    const [copy] = await addCopies()
    // Still 1 January in UTC.
    expect((await lend((await addMember()).id, [copy.id], at("2027-01-02", "01:00")))[0].dueOn).toBe("2027-01-09")
  })

  it("BR-11: changes nothing when one of several books fails", async () => {
    const who = await addMember()
    const good = await addCopies(2)
    const [bad] = await addCopies(1, { status: "maintenance" })
    await expect(lend(who.id, [good[0].id, bad.id, good[1].id])).rejects.toEqual(refused(409, "COPY_NOT_AVAILABLE", bad.barcode))
    await expect(lend(who.id, [good[0].id, crypto.randomUUID()])).rejects.toEqual(refused(404, "NOT_FOUND"))
    expect(await db().select().from(loan)).toHaveLength(0)
    expect(await copyStatus(good[0].id)).toBe("available")
    expect(await db().select().from(auditLog).where(eq(auditLog.action, "loan.checkout"))).toHaveLength(0)
  })

  it("answers a repeated request with the first result, even at the same moment", async () => {
    await setType({ loanLimit: 2 })
    const who = await addMember()
    const ids = (await addCopies(3)).map((copy) => copy.id)
    const key = crypto.randomUUID()
    const [one, two] = await Promise.all([lend(who.id, ids.slice(0, 2), JAN_1, key), lend(who.id, [ids[1], ids[0]], JAN_1, key)])
    expect(two).toEqual(one)
    expect(await lend(who.id, ids.slice(0, 2), JAN_1, key)).toEqual(one)
    expect(await db().select().from(loan)).toHaveLength(2)
    const other = await addMember()
    for (const [memberId, copyIds] of [[other.id, ids.slice(0, 2)], [who.id, [ids[0]]], [who.id, [ids[0], ids[2]]]] as const) {
      await expect(lend(memberId, [...copyIds], JAN_1, key)).rejects.toEqual(refused(409, "CHECKOUT_CONFLICT"))
    }
  })

  it("gives one copy to exactly one of several simultaneous requests", async () => {
    const cookie = await cookieFor("librarian@example.com")
    const [copy] = await addCopies()
    const people = await Promise.all(Array.from({ length: 5 }, () => addMember()))
    const requests = people.map((who) => request(cookie, "/", "POST", { checkoutId: crypto.randomUUID(), memberId: who.id, copyIds: [copy.id] }))
    const responses = await Promise.all(requests.map((sent) => checkoutRoute.POST(sent, none)))
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409, 409, 409])
    const failed = await responses.find((response) => response.status === 409)!.json()
    expect(failed.error.code).toBe("COPY_NOT_AVAILABLE")
    expect(await db().select().from(loan)).toHaveLength(1)
  })

  it("never lets simultaneous requests pass the member's limit", async () => {
    const who = await addMember()
    const copies = await addCopies(6)
    const results = await Promise.allSettled(copies.map((copy) => lend(who.id, [copy.id])))
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3)
    for (const result of results) {
      if (result.status === "rejected") expect(result.reason).toEqual(refused(422, "LOAN_LIMIT_REACHED"))
    }
  })

  it("does not deadlock when lending, returning and renewing cross each other", async () => {
    await setType({ loanLimit: 50, maxRenewals: 20 })
    const people = [await addMember(), await addMember()]
    const copies = await addCopies(6)
    const ids = copies.map((copy) => copy.id)
    for (let round = 0; round < 5; round++) {
      const lent = await lend(people[0].id, ids.slice(0, 3))
      const late = at("2027-01-08")
      const results = await Promise.allSettled([
        ...copies.slice(0, 3).map((copy) => bringBack(copy.barcode, late, { condition: "damaged", damageFee: 1000 })),
        lend(people[0].id, [...ids].reverse(), late),
        lend(people[1].id, ids, late),
        ...lent.map((row) => renewLoan(row.id, staff, late)),
      ])
      for (const result of results) {
        if (result.status === "rejected") expect(result.reason).toMatchObject({ name: "AppError" })
      }
      await db().update(loan).set({ status: "returned", returnedAt: late }).where(eq(loan.status, "active"))
      await db().update(bookCopy).set({ status: "available" })
      await db().update(fine).set({ status: "paid" })
    }
  })
})

describe("return", () => {
  it("charges the PRD example exactly Rp 1.500", async () => {
    const [copy] = await addCopies()
    const [{ id }] = await lend((await addMember()).id, [copy.id])
    expect(await getLoan(id, db(), at("2027-01-12"))).toMatchObject({ dueOn: "2027-01-08", lateDays: 3, lateFine: 1500 })
    const result = await bringBack(copy.barcode, at("2027-01-12"))
    expect(result).toMatchObject({ fines: [{ reason: "late", amount: 1500 }], copyStatus: "available", loan: { status: "returned", lateDays: 3, lateFine: 1500 } })
    expect(await finesOf(id)).toMatchObject([{ reason: "late", amount: 1500, lateDays: 3, status: "unpaid" }])
    expect(await copyStatus(copy.id)).toBe("available")
    const [log] = await db().select().from(auditLog).where(eq(auditLog.action, "loan.return"))
    expect(log.entityId).toBe(id)
  })

  it("charges nothing up to the end of the due day in WIB, or over closed days only", async () => {
    const who = await addMember()
    const [one, two, three] = await addCopies(3)
    await lend(who.id, [one.id, two.id])
    expect((await bringBack(one.barcode, at("2027-01-08", "23:59"))).fines).toEqual([])
    // 00:01 on the 9th in WIB is still the 8th in UTC.
    expect((await bringBack(two.barcode, at("2027-01-09", "00:01"))).fines).toMatchObject([{ reason: "late", amount: 500 }])
    await db().update(fine).set({ status: "paid" })
    await lend(who.id, [three.id], at("2027-01-02"))
    // Due Saturday the 9th, back on the closed Sunday.
    expect((await bringBack(three.barcode, at("2027-01-10"))).loan).toMatchObject({ lateDays: 0, lateFine: 0 })
    expect(await db().select().from(fine)).toHaveLength(1)
  })

  it("BR-7: uses the rate and cap of the day it was lent", async () => {
    await setType({ maxFine: 1200 })
    const [copy] = await addCopies()
    await lend((await addMember()).id, [copy.id])
    await setType({ dailyFine: 9999, maxFine: null, loanDays: 1 })
    expect((await bringBack(copy.barcode, at("2027-01-11"))).fines).toMatchObject([{ amount: 1000 }])
    await setType({ dailyFine: 500, maxFine: 1200, loanDays: 7 })
    await lend((await addMember()).id, [copy.id])
    expect((await bringBack(copy.barcode, at("2027-01-12"))).fines).toMatchObject([{ amount: 1200 }])
  })

  it("SIR-4: charges damage next to lateness and sends the copy to repair", async () => {
    const who = await addMember()
    const [one, two] = await addCopies(2)
    const loans = await lend(who.id, [one.id, two.id])
    // Nobody gets a damaged book, even when someone waits.
    await db().insert(reservation).values({ bookId: one.bookId, memberId: (await addMember()).id })
    const result = await bringBack(one.barcode, at("2027-01-09"), { condition: "damaged", damageFee: 25_000 })
    expect(result).toMatchObject({ copyStatus: "maintenance", fines: [{ reason: "late", amount: 500 }, { reason: "damaged", amount: 25_000 }] })
    expect((await db().select().from(bookCopy).where(eq(bookCopy.id, one.id)))[0]).toMatchObject({ status: "maintenance", condition: "damaged" })
    const free = await bringBack(two.barcode, at("2027-01-08"), { condition: "damaged", damageFee: 0 })
    expect(free).toMatchObject({ copyStatus: "maintenance", fines: [] })
    expect(await finesOf(loans.find((row) => row.copyId === two.id)!.id)).toHaveLength(0)
  })

  it("accepts a book once, also from two desks at the same moment, and then repeats what was charged", async () => {
    const [copy] = await addCopies()
    const [{ id }] = await lend((await addMember()).id, [copy.id])
    const results = await Promise.allSettled([bringBack(copy.barcode, at("2027-01-12")), bringBack(copy.barcode, at("2027-01-12"))])
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"])
    await expect(bringBack(copy.barcode, at("2027-01-13"))).rejects.toEqual(refused(409, "ALREADY_RETURNED", "Denda tercatat Rp 1.500."))
    expect(await finesOf(id)).toHaveLength(1)
  })

  it("explains books that are not on loan and codes that are not books", async () => {
    const [copy] = await addCopies()
    await expect(bringBack(copy.barcode, JAN_1)).rejects.toEqual(refused(409, "ALREADY_RETURNED", "tidak sedang dipinjam"))
    for (const code of ["BK999999", "AG000001", "9786020000008", "x"]) {
      await expect(bringBack(code, JAN_1)).rejects.toEqual(refused(404, "BARCODE_UNKNOWN"))
    }
  })
})

describe("renew", () => {
  it("BR-8: counts from the old due day, up to the member type's limit of today", async () => {
    const [copy] = await addCopies()
    const [{ id }] = await lend((await addMember()).id, [copy.id])
    // 8 + 7 = 15 January, although it is only the 2nd.
    expect(await renewLoan(id, staff, at("2027-01-02"))).toMatchObject({ dueOn: "2027-01-15", renewalCount: 1 })
    await expect(renewLoan(id, staff, at("2027-01-02"))).rejects.toEqual(refused(422, "RENEWAL_NOT_ALLOWED", "1 kali"))
    await setType({ maxRenewals: 2, loanDays: 2 })
    // 15 + 2 is a Sunday.
    expect((await renewLoan(id, staff, at("2027-01-02"))).dueOn).toBe("2027-01-18")
    await setType({ maxRenewals: 0 })
    await expect(renewLoan(id, staff, at("2027-01-02"))).rejects.toEqual(refused(422, "RENEWAL_NOT_ALLOWED", "tidak mendapat perpanjangan"))
  })

  it("is allowed on the due day and refused after it", async () => {
    const [one, two] = await addCopies(2)
    const loans = await lend((await addMember()).id, [one.id, two.id])
    expect((await renewLoan(loans[0].id, staff, at("2027-01-08", "23:59"))).renewalCount).toBe(1)
    await expect(renewLoan(loans[1].id, staff, at("2027-01-09", "00:01"))).rejects.toEqual(refused(422, "RENEWAL_NOT_ALLOWED", "8 Jan 2027"))
  })

  it("refuses suspended and expired members and closed loans", async () => {
    const who = await addMember()
    const [copy] = await addCopies()
    const [{ id }] = await lend(who.id, [copy.id])
    await db().update(member).set({ status: "suspended" }).where(eq(member.id, who.id))
    await expect(renewLoan(id, staff, JAN_1)).rejects.toEqual(refused(422, "MEMBER_INACTIVE"))
    await db().update(member).set({ status: "active", expiresOn: "2026-12-31" }).where(eq(member.id, who.id))
    await expect(renewLoan(id, staff, JAN_1)).rejects.toEqual(refused(422, "MEMBER_EXPIRED"))
    await db().update(member).set({ expiresOn: null }).where(eq(member.id, who.id))
    await bringBack(copy.barcode, JAN_1)
    await expect(renewLoan(id, staff, JAN_1)).rejects.toEqual(refused(409, "ALREADY_RETURNED"))
  })

  it("is refused only while another member waits for the title", async () => {
    const [copy] = await addCopies()
    const [{ id }] = await lend((await addMember()).id, [copy.id])
    const [queued] = await db().insert(reservation).values({ bookId: copy.bookId, memberId: (await addMember()).id }).returning()
    await expect(renewLoan(id, staff, JAN_1)).rejects.toEqual(refused(422, "RENEWAL_NOT_ALLOWED", "dipesan"))
    await db().update(reservation).set({ status: "cancelled" }).where(eq(reservation.id, queued.id))
    expect((await renewLoan(id, staff, JAN_1)).renewalCount).toBe(1)
  })
})

describe("reservations", () => {
  it("holds returned copies in queue order, also when two come back at once", async () => {
    await db().update(librarySettings).set({ holdDays: 2 })
    const [one, two, three] = await addCopies(3)
    await lend((await addMember()).id, [one.id, two.id, three.id])
    const [second, first] = [await addMember({ name: "Kedua" }), await addMember({ name: "Pertama" })]
    await db().insert(reservation).values([
      { bookId: one.bookId, memberId: second.id, createdAt: at("2027-01-03") },
      { bookId: one.bookId, memberId: first.id, createdAt: at("2027-01-02") },
    ])
    // Two open days after Friday the 8th: Saturday and, past the closed Sunday, Monday.
    expect((await bringBack(one.barcode, at("2027-01-08"))).copyStatus).toBe("on_hold")
    const held = await db().select().from(reservation).where(eq(reservation.status, "ready"))
    expect(held).toMatchObject([{ memberId: first.id, copyId: one.id, expiresOn: "2027-01-11" }])
    expect((await bringBack(two.barcode, at("2027-01-08"))).copyStatus).toBe("on_hold")
    expect((await bringBack(three.barcode, at("2027-01-08"))).copyStatus).toBe("available")
  })

  it("gives each of two simultaneous returns its own person", async () => {
    const copies = await addCopies(2)
    const borrowers = [await addMember(), await addMember()]
    await lend(borrowers[0].id, [copies[0].id])
    await lend(borrowers[1].id, [copies[1].id])
    for (const day of ["2027-01-02", "2027-01-03"]) {
      await db().insert(reservation).values({ bookId: copies[0].bookId, memberId: (await addMember()).id, createdAt: at(day) })
    }
    const results = await Promise.all(copies.map((copy) => bringBack(copy.barcode, at("2027-01-08"))))
    expect(results.map((result) => result.copyStatus)).toEqual(["on_hold", "on_hold"])
    expect(await db().select().from(reservation).where(eq(reservation.status, "ready"))).toHaveLength(2)
  })

  it("lends a held copy only to the person it is held for, and closes the reservation", async () => {
    const [copy] = await addCopies(1, { status: "on_hold" })
    const [owner, other] = [await addMember(), await addMember()]
    const [held] = await db().insert(reservation).values({ bookId: copy.bookId, memberId: owner.id, copyId: copy.id, status: "ready", expiresOn: "2027-01-05" }).returning()
    await expect(lend(other.id, [copy.id])).rejects.toEqual(refused(409, "COPY_NOT_AVAILABLE", "memesannya"))
    expect(await lend(owner.id, [copy.id])).toHaveLength(1)
    const [after] = await db().select().from(reservation).where(eq(reservation.id, held.id))
    expect(after).toMatchObject({ status: "fulfilled" })
    expect(after.closedAt).not.toBeNull()
  })
})

describe("lost books", () => {
  it("SIR-5: closes the loan with the late fine so far and the fee", async () => {
    const [copy] = await addCopies(1, { price: 85_000 })
    const [{ id, copyPrice }] = await lend((await addMember()).id, [copy.id])
    expect(copyPrice).toBe(85_000)
    expect(await markLost(id, 80_000, staff, at("2027-01-12"))).toMatchObject({ status: "lost", returnedAt: null, lateDays: 3, lateFine: 1500 })
    expect(await copyStatus(copy.id)).toBe("lost")
    expect((await finesOf(id)).map(({ reason, amount }) => ({ reason, amount }))).toEqual([{ reason: "late", amount: 1500 }, { reason: "lost", amount: 80_000 }])
    await expect(markLost(id, 80_000, staff, at("2027-01-12"))).rejects.toEqual(refused(409, "ALREADY_RETURNED", "ditandai hilang"))
    await expect(bringBack(copy.barcode, at("2027-01-13"))).rejects.toEqual(refused(409, "ALREADY_RETURNED", "ditandai hilang"))
    expect(await finesOf(id)).toHaveLength(2)
  })

  it("creates no fines when on time and free", async () => {
    const [copy] = await addCopies()
    const [{ id }] = await lend((await addMember()).id, [copy.id])
    expect(await markLost(id, 0, staff, at("2027-01-08"))).toMatchObject({ status: "lost", lateDays: 0, lateFine: 0 })
    expect(await finesOf(id)).toHaveLength(0)
  })
})

describe("list", () => {
  it("searches, filters, sorts and pages", async () => {
    const cookie = await cookieFor("librarian@example.com")
    const list = async (query: string) => (await (await loansRoute.GET(request(cookie, `/api/loans?${query}`), none)).json()) as { rows: Loan[]; total: number; pageCount: number }
    const [budi, ani] = [await addMember({ name: "Budi 100%" }), await addMember({ name: "Ani Uji" })]
    const [late] = await addCopies(1, {}, "Bumi Manusia")
    const [current, back, gone] = await addCopies(3, {}, "Laskar Pelangi")
    const today = new Date()
    const daysAgo = (days: number) => new Date(today.getTime() - days * 86_400_000)
    await lend(budi.id, [late.id], daysAgo(30))
    await lend(ani.id, [current.id, back.id], today)
    await bringBack(back.barcode, today)
    const [{ id: lostId }] = await lend(ani.id, [gone.id], today)
    await markLost(lostId, 0, staff, today)

    const barcodes = async (query: string) => (await list(query)).rows.map((row) => row.barcode).sort()
    expect(await barcodes("status=active")).toEqual([late.barcode, current.barcode].sort())
    expect(await barcodes("status=overdue")).toEqual([late.barcode])
    expect(await barcodes("status=returned&status=lost")).toEqual([back.barcode, gone.barcode].sort())
    expect(await barcodes("status=evil")).toEqual([])
    expect(await barcodes(`member=${budi.id}`)).toEqual([late.barcode])
    expect(await barcodes("member=bukan-uuid")).toEqual([])
    expect(await barcodes(`book=${late.bookId}`)).toEqual([late.barcode])
    for (const query of ["100%25", budi.code.toLowerCase(), "bumi", late.barcode]) {
      expect(await barcodes(`q=${query}`)).toEqual([late.barcode])
    }
    expect((await list("sort=dueOn&pageSize=1")).rows[0].barcode).toBe(late.barcode)
    expect((await list("sort=-returnedAt")).rows[0].barcode).toBe(back.barcode)
    expect(await list("pageSize=3")).toMatchObject({ total: 4, pageCount: 2 })
    const [row] = (await list("status=overdue")).rows
    expect(row.lateDays).toBeGreaterThan(10)
    expect(row.lateFine).toBe(row.lateDays * 500)
    // Overdue is worked out on reading; the stored status stays active.
    expect(await db().select().from(loan).where(and(eq(loan.id, row.id), eq(loan.status, "active")))).toHaveLength(1)
  })
})
