import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import * as correctionsRoute from "@/app/api/fines/[id]/corrections/route"
import * as paymentsRoute from "@/app/api/fines/[id]/payments/route"
import * as fineRoute from "@/app/api/fines/[id]/route"
import * as waiveRoute from "@/app/api/fines/[id]/waive/route"
import * as finesRoute from "@/app/api/fines/route"
import { db } from "@/server/db"
import { auditLog, book, bookCopy, fine, finePayment, loan, member, memberType } from "@/server/db/schema"

import { cookieFor, make, none, params, request, resetDatabase } from "./helpers"

let admin: string
let librarian: string
let staffId: string
let typeId: string

beforeEach(async () => {
  await resetDatabase()
  staffId = (await make("librarian")).id
  librarian = await cookieFor("librarian@example.com")
  admin = await cookieFor((await make("admin")).email)
  typeId = (await db().insert(memberType).values({ name: "Siswa", loanLimit: 3, loanDays: 7 }).returning())[0].id
})
afterAll(() => db().$client.end())

/** A returned loan with one unpaid late fine. */
async function makeFine(amount: number, name = "Budi Uji", title = "Laskar Pelangi") {
  const [person] = await db().insert(member).values({ memberTypeId: typeId, name }).returning()
  const [item] = await db().insert(book).values({ title }).returning()
  const [copy] = await db().insert(bookCopy).values({ bookId: item.id }).returning()
  const [lent] = await db()
    .insert(loan)
    .values({ checkoutId: crypto.randomUUID(), memberId: person.id, copyId: copy.id, dueOn: "2027-01-08", dailyFine: 500, loanedBy: staffId, status: "returned", returnedAt: new Date() })
    .returning()
  const [row] = await db().insert(fine).values({ loanId: lent.id, memberId: person.id, reason: "late", lateDays: 3, amount }).returning()
  return { id: row.id, memberId: person.id, memberCode: person.code, bookId: item.id, barcode: copy.barcode }
}

const entry = (amount: number, extra = {}) => ({ paymentId: crypto.randomUUID(), amount, method: "cash", note: "", ...extra })
const post = (handler: typeof paymentsRoute.POST, cookie: string, id: string, body: unknown) => handler(request(cookie, `/api/fines/${id}`, "POST", body), params({ id }))
const pay = (id: string, body: unknown, cookie = librarian) => post(paymentsRoute.POST, cookie, id, body)
const correct = (id: string, body: unknown, cookie = admin) => post(correctionsRoute.POST, cookie, id, body)
const waive = (id: string, body: unknown, cookie = admin) => post(waiveRoute.POST, cookie, id, body)
const payments = (id: string) => db().select().from(finePayment).where(eq(finePayment.fineId, id))
const list = async (query: string) => (await finesRoute.GET(request(librarian, `/api/fines?${query}`), none)).json()
const code = async (response: Response) => (await response.json()).error.code

describe("access", () => {
  it("keeps viewers out, and librarians away from waiving and correcting", async () => {
    const { id } = await makeFine(1500)
    const viewer = await cookieFor((await make("viewer")).email)
    expect((await finesRoute.GET(request("", "/api/fines"), none)).status).toBe(401)
    expect((await finesRoute.GET(request(viewer, "/api/fines"), none)).status).toBe(403)
    expect((await fineRoute.GET(request(viewer, `/api/fines/${id}`), params({ id }))).status).toBe(403)
    expect((await pay(id, entry(1500), viewer)).status).toBe(403)
    for (const cookie of [viewer, librarian]) {
      expect((await waive(id, { reason: "Alasan" }, cookie)).status).toBe(403)
      expect((await correct(id, entry(500, { note: "Salah" }), cookie)).status).toBe(403)
    }
    expect(await payments(id)).toHaveLength(0)
  })
})

describe("payments", () => {
  it("takes a part, then the rest, and is paid exactly at zero", async () => {
    const { id } = await makeFine(1500)
    const part = await pay(id, entry(1000, { method: "qris", note: "Titip" }))
    expect(part.status).toBe(201)
    expect(await part.json()).toMatchObject({ status: "unpaid", paid: 1000, outstanding: 500, payments: [{ amount: 1000, method: "qris", note: "Titip", receivedByName: "Uji librarian" }] })
    expect(await code(await pay(id, entry(501)))).toBe("PAYMENT_TOO_LARGE")
    expect(await (await pay(id, entry(500))).json()).toMatchObject({ status: "paid", paid: 1500, outstanding: 0 })
    expect(await code(await pay(id, entry(1)))).toBe("FINE_PAID")
    const log = await db().select().from(auditLog).where(eq(auditLog.action, "fine.payment"))
    expect(log.map((row) => row.data)).toMatchObject([{ amount: 1000, outstanding: 500 }, { amount: 500, outstanding: 0 }])
  })

  it("refuses zero, negative and fractional amounts, and unknown fines", async () => {
    const { id } = await makeFine(1500)
    for (const amount of [0, -5, 10.5]) {
      expect((await pay(id, entry(amount))).status).toBe(400)
    }
    expect((await pay(crypto.randomUUID(), entry(1))).status).toBe(404)
    expect((await pay("bukan-uuid", entry(1))).status).toBe(404)
  })

  it("accepts only one of two full payments made at the same time", async () => {
    const { id } = await makeFine(1500)
    const { payFine } = await import("@/server/services/fines")
    const attempt = () => payFine(id, { paymentId: crypto.randomUUID(), amount: 1500, method: "cash", note: null }, staffId)
    const results = await Promise.allSettled([attempt(), attempt()])
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"])
    expect(await payments(id)).toHaveLength(1)
  })

  it("records a repeated request once, and refuses its id for anything else", async () => {
    const { id } = await makeFine(1500)
    const other = await makeFine(1500, "Siti Uji")
    const body = entry(1500)
    await pay(id, body)
    const again = await pay(id, body)
    expect(again.status).toBe(201)
    expect(await again.json()).toMatchObject({ status: "paid", paid: 1500 })
    for (const changed of [{ ...body, amount: 1000 }, { ...body, method: "transfer" }, { ...body, note: "Lain" }]) {
      expect(await code(await pay(id, changed))).toBe("PAYMENT_ID_REUSED")
    }
    expect(await code(await pay(other.id, body))).toBe("PAYMENT_ID_REUSED")
    expect(await db().select().from(finePayment)).toHaveLength(1)
    expect(await db().select().from(auditLog).where(eq(auditLog.action, "fine.payment"))).toHaveLength(1)
  })

  it("answers a double click, and one id raced across two fines, without paying twice", async () => {
    const [one, two] = [await makeFine(1500), await makeFine(1500, "Siti Uji")]
    const { payFine } = await import("@/server/services/fines")
    const same = { paymentId: crypto.randomUUID(), amount: 1500, method: "cash" as const, note: null }
    expect((await Promise.allSettled([payFine(one.id, same, staffId), payFine(one.id, same, staffId)])).every((result) => result.status === "fulfilled")).toBe(true)
    const raced = { ...same, paymentId: crypto.randomUUID() }
    const three = await makeFine(1500, "Tono Uji")
    const results = await Promise.allSettled([payFine(two.id, raced, staffId), payFine(three.id, raced, staffId)])
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "PAYMENT_ID_REUSED" } })
    expect(await db().select().from(finePayment)).toHaveLength(2)
  })
})

describe("corrections", () => {
  it("takes back at most what was paid and reopens the fine", async () => {
    const { id } = await makeFine(1500)
    expect(await code(await correct(id, entry(1, { note: "Salah" })))).toBe("CORRECTION_TOO_LARGE")
    await pay(id, entry(1500))
    expect((await correct(id, entry(500))).status).toBe(400)
    expect(await code(await correct(id, entry(1501, { note: "Salah" })))).toBe("CORRECTION_TOO_LARGE")
    const body = entry(500, { note: "Salah hitung" })
    for (const attempt of [1, 2]) {
      const reopened = await (await correct(id, body)).json()
      expect(reopened, `attempt ${attempt}`).toMatchObject({ status: "unpaid", paid: 1000, outstanding: 500 })
      expect(reopened.payments.map((payment: { amount: number }) => payment.amount).sort()).toEqual([-500, 1500])
    }
    expect(await code(await correct(id, entry(1001, { note: "Lagi" })))).toBe("CORRECTION_TOO_LARGE")
    expect((await (await pay(id, entry(500))).json()).status).toBe("paid")
  })
})

describe("waiving", () => {
  it("needs a reason and an unpaid fine, then closes it for good", async () => {
    const { id } = await makeFine(1500)
    await pay(id, entry(500))
    expect((await waive(id, { reason: "  " })).status).toBe(400)
    expect(await (await waive(id, { reason: "Buku rusak sejak awal" })).json()).toMatchObject({
      status: "waived", paid: 500, outstanding: 0, waivedByName: "Uji admin", waivedReason: "Buku rusak sejak awal",
    })
    expect(await code(await waive(id, { reason: "Lagi" }))).toBe("FINE_WAIVED")
    expect(await code(await pay(id, entry(500)))).toBe("FINE_WAIVED")
    expect(await code(await correct(id, entry(500, { note: "Salah" })))).toBe("FINE_WAIVED")
    const [log] = await db().select().from(auditLog).where(eq(auditLog.action, "fine.waive"))
    expect(log).toMatchObject({ entityId: id, data: { reason: "Buku rusak sejak awal", amount: 1000 } })

    const paid = await makeFine(1500, "Siti Uji")
    await pay(paid.id, entry(1500))
    expect(await code(await waive(paid.id, { reason: "Alasan" }))).toBe("FINE_PAID")
  })
})

describe("list", () => {
  it("searches, filters, sorts and totals every match", async () => {
    const budi = await makeFine(2000)
    const siti = await makeFine(3000, "Siti 100%", "Bumi Manusia")
    await pay(siti.id, entry(2500))
    expect(await list("status=unpaid&sort=-outstanding&pageSize=1")).toMatchObject({ total: 2, pageCount: 2, totalOutstanding: 2500, rows: [{ id: budi.id, paid: 0, outstanding: 2000 }] })
    expect((await list("sort=outstanding")).rows[0]).toMatchObject({ id: siti.id, outstanding: 500 })
    for (const query of ["q=100%25", "q=bumi", `q=${siti.memberCode}`, `q=${siti.barcode}`, `member=${siti.memberId}`, `book=${siti.bookId}`]) {
      expect(await list(query), query).toMatchObject({ total: 1, totalOutstanding: 500, rows: [{ id: siti.id }] })
    }
    for (const query of ["status=paid", "reason=lost", "status=bohong", "member=bukan-uuid"]) {
      expect(await list(query), query).toMatchObject({ total: 0, totalOutstanding: 0, rows: [] })
    }
  })
})
