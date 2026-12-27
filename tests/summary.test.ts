import { afterAll, beforeEach, describe, expect, it } from "vitest"

import * as auditRoute from "@/app/api/audit/route"
import * as badgesRoute from "@/app/api/summary/badges/route"
import { addDays, dayInWib } from "@/lib/dates"
import { db } from "@/server/db"
import { auditLog, book, bookCopy, fine, finePayment, loan, member, memberType } from "@/server/db/schema"
import { getOverview } from "@/server/services/summary"

import { cookieFor, make, none, request, resetDatabase } from "./helpers"

let staffId: string
let memberId: string
let bookId: string

beforeEach(async () => {
  await resetDatabase()
  staffId = (await make("librarian")).id
})
afterAll(() => db().$client.end())

async function stock() {
  const [type] = await db().insert(memberType).values({ name: "Siswa", loanLimit: 3, loanDays: 7 }).returning()
  memberId = (await db().insert(member).values({ memberTypeId: type.id, name: "Budi Uji" }).returning())[0].id
  bookId = (await db().insert(book).values({ title: "Laskar Pelangi" }).returning())[0].id
}

async function lend(values: Partial<typeof loan.$inferInsert> = {}) {
  const [copy] = await db().insert(bookCopy).values({ bookId }).returning()
  const [row] = await db()
    .insert(loan)
    .values({ checkoutId: crypto.randomUUID(), memberId, copyId: copy.id, dueOn: "2027-02-01", dailyFine: 500, loanedBy: staffId, ...values })
    .returning()
  return row
}

describe("overview", () => {
  it("works on an empty library", async () => {
    const overview = await getOverview({ withMembers: true })
    expect(overview).toMatchObject({ loanedToday: 0, returnedToday: 0, dueToday: 0, overdue: 0, unpaidFines: 0, popular: [], followUps: [], progress: { books: false, members: false, loans: false } })
    expect(overview.trend).toHaveLength(12)
  })

  it("starts the day, and the month, at 00:00 WIB", async () => {
    await stock()
    const last = new Date("2027-01-31T23:59:59+07:00")
    const first = new Date("2027-02-01T00:00:00+07:00")
    await lend({ loanedAt: last })
    await lend({ loanedAt: first })
    await lend({ loanedAt: new Date("2027-01-20T10:00:00+07:00"), status: "returned", returnedAt: first })

    const before = await getOverview({ withMembers: true, now: last })
    expect(before).toMatchObject({ loanedToday: 1, returnedToday: 0, dueToday: 0, overdue: 0 })
    const after = await getOverview({ withMembers: true, now: first })
    expect(after).toMatchObject({ loanedToday: 1, returnedToday: 1, dueToday: 2, overdue: 0 })
    expect(after.trend.slice(0, 1)).toEqual([{ month: "2026-03", loans: 0 }])
    expect(after.trend.slice(-2)).toEqual([{ month: "2027-01", loans: 2 }, { month: "2027-02", loans: 1 }])
    expect(await getOverview({ withMembers: true, now: new Date("2027-02-02T00:00:00+07:00") })).toMatchObject({ dueToday: 0, overdue: 2, overdueMembers: 1 })
  })

  it("lists the oldest overdue loans, and only names members when asked", async () => {
    await stock()
    for (const day of ["05", "03", "08", "04", "07", "06"]) {
      await lend({ dueOn: `2027-01-${day}`, loanedAt: new Date("2027-01-01T10:00:00+07:00") })
    }
    const now = new Date("2027-01-12T10:00:00+07:00")
    const { followUps, popular } = await getOverview({ withMembers: true, now })
    expect(followUps?.map((row) => row.dueOn)).toEqual(["2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"])
    // The PRD example due on the 8th is 3 days; from the 7th it is 4, because Sunday the 10th is closed.
    expect(followUps?.at(-1)).toMatchObject({ memberName: "Budi Uji", lateDays: 4 })
    expect(popular).toEqual([{ id: bookId, title: "Laskar Pelangi", loans: 6 }])
    const forViewer = await getOverview({ withMembers: false, now })
    expect(forViewer).toMatchObject({ overdue: 6, followUps: null })
    expect(JSON.stringify(forViewer)).not.toContain("Budi")
  })

  it("adds up what is still owed", async () => {
    await stock()
    const [one, two] = [await lend(), await lend()]
    const [open] = await db().insert(fine).values({ loanId: one.id, memberId, reason: "late", amount: 5000 }).returning()
    await db().insert(finePayment).values({ id: crypto.randomUUID(), fineId: open.id, amount: 2000, method: "cash", receivedBy: staffId })
    await db().insert(fine).values({ loanId: two.id, memberId, reason: "lost", amount: 9000, status: "waived", waivedBy: staffId, waivedReason: "Uji" })
    expect(await getOverview({ withMembers: false })).toMatchObject({ unpaidFines: 3000, unpaidFineCount: 1 })
  })
})

describe("badges", () => {
  it("counts active loans past their due day, for staff only", async () => {
    await stock()
    const today = dayInWib(new Date())
    await lend({ dueOn: addDays(today, -1) })
    await lend({ dueOn: today })
    await lend({ dueOn: addDays(today, -9), status: "returned", returnedAt: new Date() })
    const response = await badgesRoute.GET(request(await cookieFor("librarian@example.com"), "/api/summary/badges"), none)
    expect(await response.json()).toEqual({ overdue: 1 })
    const viewer = await cookieFor((await make("viewer")).email)
    expect((await badgesRoute.GET(request(viewer, "/api/summary/badges"), none)).status).toBe(403)
  })
})

describe("audit log", () => {
  it("is for admins, newest first, filtered by group, person and WIB day", async () => {
    await stock()
    expect((await auditRoute.GET(request(await cookieFor("librarian@example.com"), "/api/audit"), none)).status).toBe(403)
    const admin = await cookieFor((await make("admin")).email)
    await db().insert(auditLog).values([
      { userId: staffId, action: "member.create", entity: "member", entityId: memberId, createdAt: new Date("2027-01-31T23:59:59+07:00") },
      { userId: staffId, action: "holiday.create", entity: "holiday", entityId: "2027-02-01", createdAt: new Date("2027-02-01T00:00:00+07:00") },
      { userId: staffId, action: "loan.checkout", entity: "checkout", entityId: crypto.randomUUID(), data: { memberId } },
    ])
    const list = async (query: string) => (await auditRoute.GET(request(admin, `/api/audit?${query}`), none)).json()
    expect((await list("")).rows.map((row: { action: string }) => row.action)).toEqual(["loan.checkout", "holiday.create", "member.create", "user.create", "user.create"])
    expect((await list("group=member")).rows).toMatchObject([{ userName: "Uji librarian", label: expect.stringMatching(/^Budi Uji \(AG\d{6}\)$/) }])
    expect((await list("group=loan")).rows[0].label).toContain("Budi Uji")
    expect((await list("from=2027-02-01&to=2027-02-01")).rows).toMatchObject([{ action: "holiday.create", label: null }])
    expect((await list(`user=${staffId}`)).total).toBe(3)
    expect((await auditRoute.GET(request(admin, "/api/audit?from=kemarin"), none)).status).toBe(400)
  })
})
