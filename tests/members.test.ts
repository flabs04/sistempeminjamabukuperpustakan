import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import * as holidayRoute from "@/app/api/holidays/[id]/route"
import * as holidaysRoute from "@/app/api/holidays/route"
import * as typeRoute from "@/app/api/member-types/[id]/route"
import * as typesRoute from "@/app/api/member-types/route"
import * as memberRoute from "@/app/api/members/[id]/route"
import * as membersRoute from "@/app/api/members/route"
import * as settingsRoute from "@/app/api/settings/route"
import { addDays, dayInWib } from "@/lib/dates"
import type { Member } from "@/lib/schemas/members"
import { db } from "@/server/db"
import { auditLog, book, bookCopy, conversation, fine, finePayment, loan, member, memberType, user, visit } from "@/server/db/schema"

import { none, params, request, resetDatabase, signedIn } from "./helpers"

const withId = (id: string) => params({ id })
const today = dayInWib(new Date())

let cookie: string
let typeId: string

beforeEach(async () => {
  await resetDatabase()
  const [type] = await db().insert(memberType).values({ name: "Siswa", loanLimit: 3, loanDays: 7, dailyFine: 500 }).returning()
  typeId = type.id
  cookie = await signedIn("librarian")
})
afterAll(() => db().$client.end())

const input = (over: object = {}) => ({ name: "Siti Uji", memberTypeId: typeId, identityNumber: null, classOrUnit: null, email: null, phone: null, address: null, expiresOn: null, waOptIn: false, ...over })
const post = (over: object = {}) => membersRoute.POST(request(cookie, "/api/members", "POST", input(over)), none)
const add = async (over: object = {}): Promise<Member> => {
  const response = await post(over)
  expect(response.status).toBe(201)
  return response.json()
}
const patch = (id: string, body: object) => memberRoute.PATCH(request(cookie, `/api/members/${id}`, "PATCH", body), withId(id))
const remove = (id: string) => memberRoute.DELETE(request(cookie, `/api/members/${id}`, "DELETE"), withId(id))
const list = async (query: string) => (await membersRoute.GET(request(cookie, `/api/members?${query}`), none)).json()
const names = async (query: string) => (await list(query)).rows.map((row: Member) => row.name)

/** An active loan of a new copy. */
async function lend(memberId: string, dueOn: string) {
  const [{ id: staffId }] = await db().select({ id: user.id }).from(user)
  const [{ id: bookId }] = await db().insert(book).values({ title: "Buku Uji" }).returning()
  const [{ id: copyId }] = await db().insert(bookCopy).values({ bookId, status: "on_loan" }).returning()
  const [row] = await db().insert(loan).values({ checkoutId: crypto.randomUUID(), memberId, copyId, dueOn, dailyFine: 500, loanedBy: staffId }).returning()
  return { ...row, staffId }
}

describe("access", () => {
  it("lets staff read, and only admins change the rules", async () => {
    const calls = (as: string) => ({
      members: [
        () => membersRoute.GET(request(as, "/api/members"), none),
        () => membersRoute.POST(request(as, "/api/members", "POST", {}), none),
        () => memberRoute.GET(request(as, "/api/members/x"), withId("x")),
        () => memberRoute.PATCH(request(as, "/api/members/x", "PATCH", {}), withId("x")),
        () => memberRoute.DELETE(request(as, "/api/members/x", "DELETE"), withId("x")),
      ],
      read: [
        () => typesRoute.GET(request(as, "/api/member-types"), none),
        () => holidaysRoute.GET(request(as, "/api/holidays"), none),
        () => settingsRoute.GET(request(as, "/api/settings"), none),
      ],
      write: [
        () => typesRoute.POST(request(as, "/api/member-types", "POST", {}), none),
        () => typeRoute.PATCH(request(as, `/api/member-types/${typeId}`, "PATCH", {}), withId(typeId)),
        () => typeRoute.DELETE(request(as, `/api/member-types/${typeId}`, "DELETE"), withId(typeId)),
        () => holidaysRoute.POST(request(as, "/api/holidays", "POST", {}), none),
        () => holidayRoute.DELETE(request(as, "/api/holidays/2027-01-01", "DELETE"), withId("2027-01-01")),
        () => settingsRoute.PATCH(request(as, "/api/settings", "PATCH", {}), none),
      ],
    })
    const viewer = await signedIn("viewer")
    for (const [as, status] of [["", 401], [viewer, 403]] as const) {
      const { members, read, write } = calls(as)
      for (const call of [...members, ...read, ...write]) expect((await call()).status).toBe(status)
    }
    const { read, write } = calls(cookie)
    for (const call of read) expect((await call()).status).toBe(200)
    for (const call of write) expect((await call()).status).toBe(403)
  })
})

describe("members", () => {
  it("stores phones in one form and finds them however they are typed", async () => {
    const siti = await add({ phone: "0812-3456-7890", identityNumber: "NIS-77" })
    expect(siti).toMatchObject({ phone: "6281234567890", status: "active", memberTypeName: "Siswa", activeLoans: 0, unpaidFines: 0 })
    expect(siti.code).toMatch(/^AG\d{6}$/)
    await add({ name: "Budi 100%", phone: "+62 857 1111 2222" })
    for (const q of ["0812", "0812 3456", "+62 812", "62812", "7890", "siti", "nis-77", siti.code.toLowerCase()]) {
      expect(await names(`q=${encodeURIComponent(q)}`)).toEqual(["Siti Uji"])
    }
    expect(await names("q=100%25")).toEqual(["Budi 100%"])
    expect(await names("sort=-name")).toEqual(["Siti Uji", "Budi 100%"])
    expect((await post({ phone: "123" })).status).toBe(400)
  })

  it("explains duplicates and a missing type on their field", async () => {
    await add({ phone: "081234567890", identityNumber: "77" })
    const other = await add({ name: "Lain" })
    for (const [field, value] of [["phone", "6281234567890"], ["identityNumber", "77"]]) {
      for (const response of [await post({ [field]: value }), await patch(other.id, { [field]: value })]) {
        expect(response.status).toBe(409)
        expect(Object.keys((await response.json()).error.fields)).toEqual([field])
      }
    }
    const missing = await post({ memberTypeId: crypto.randomUUID() })
    expect(missing.status).toBe(400)
    expect((await missing.json()).error.fields.memberTypeId).toBeTruthy()
    for (const id of ["bukan-uuid", crypto.randomUUID()]) expect((await patch(id, { name: "X" })).status).toBe(404)
  })

  it("keeps the first consent date and clears it when withdrawn", async () => {
    const { id, waOptInAt } = await add({ waOptIn: true })
    expect(waOptInAt).not.toBeNull()
    expect((await (await patch(id, { name: "Baru", waOptIn: true })).json()).waOptInAt).toBe(waOptInAt)
    expect((await (await patch(id, { name: "Lagi" })).json()).waOptInAt).toBe(waOptInAt)
    expect((await (await patch(id, { waOptIn: false })).json()).waOptInAt).toBeNull()
    expect((await (await patch(id, { waOptIn: true })).json()).waOptInAt).not.toBeNull()
  })

  it("counts loans and fines, and filters who needs attention", async () => {
    const late = await add({ name: "Telat" })
    const owing = await add({ name: "Denda" })
    await add({ name: "Habis", expiresOn: addDays(today, -1) })
    const gone = await add({ name: "Keluar", expiresOn: addDays(today, -1) })
    await patch(gone.id, { status: "inactive" })
    await add({ name: "Beres", expiresOn: today })
    await lend(late.id, addDays(today, -1))
    await lend(late.id, today)
    const { id: loanId, staffId } = await lend(owing.id, today)
    const [{ id: fineId }] = await db().insert(fine).values({ loanId, memberId: owing.id, reason: "damaged", amount: 5000 }).returning()
    await db().insert(finePayment).values({ id: crypto.randomUUID(), fineId, amount: 1500, method: "cash", receivedBy: staffId })

    const { rows, total } = await list("sort=name")
    expect(total).toBe(5)
    expect(rows.find((row: Member) => row.id === late.id)).toMatchObject({ activeLoans: 2, overdueLoans: 1, unpaidFines: 0 })
    expect(rows.find((row: Member) => row.id === owing.id)).toMatchObject({ activeLoans: 1, overdueLoans: 0, unpaidFines: 3500 })
    expect(await names("attention=overdue")).toEqual(["Telat"])
    expect(await names("attention=fines")).toEqual(["Denda"])
    expect(await names("attention=expired")).toEqual(["Habis"])
    expect(await names("sort=name&attention=overdue&attention=fines&attention=expired")).toEqual(["Denda", "Habis", "Telat"])
    expect(await names("attention=lain")).toEqual([])
    expect(await names("status=inactive")).toEqual(["Keluar"])
    expect((await list(`type=${typeId}`)).total).toBe(5)
    expect(await names("type=bukan-uuid")).toEqual([])
  })

  it("deletes only members without a history", async () => {
    const [clean, borrower, visitor, chatter] = [await add({ name: "A" }), await add({ name: "B" }), await add({ name: "C" }), await add({ name: "D" })]
    await lend(borrower.id, today)
    await db().insert(visit).values({ memberId: visitor.id })
    await db().insert(conversation).values({ jid: "uji@example", memberId: chatter.id })
    for (const { id } of [borrower, visitor, chatter]) {
      const refused = await remove(id)
      expect(refused.status).toBe(409)
      expect((await refused.json()).error.message).toContain("Tidak aktif")
    }
    expect((await remove(clean.id)).status).toBe(204)
    expect(await db().$count(member)).toBe(3)
  })

  it("does not deactivate someone who still has a book", async () => {
    const { id } = await add()
    const { id: loanId } = await lend(id, today)
    expect((await patch(id, { status: "inactive" })).status).toBe(409)
    await db().update(loan).set({ status: "returned", returnedAt: new Date() }).where(eq(loan.id, loanId))
    expect((await (await patch(id, { status: "inactive" })).json()).status).toBe("inactive")
  })

  it("logs changes without contact details", async () => {
    const { id } = await add({ phone: "081234567890", email: "lama@example.com", address: "Jalan Lama" })
    await patch(id, { name: "Baru", phone: "081298765432", email: "baru@example.com", address: "Jalan Baru", waOptIn: true })
    await patch(id, { name: "Baru" })
    const rows = await db().select().from(auditLog).where(eq(auditLog.entityId, id))
    expect(rows).toHaveLength(2)
    expect(rows[1].data).toEqual({
      name: { from: "Siti Uji", to: "Baru" },
      phone: { changed: true },
      email: { changed: true },
      address: { changed: true },
      waOptIn: { from: false, to: true },
    })
    expect(JSON.stringify(rows)).not.toMatch(/8123456|8129876|@example|Jalan/)
    await remove(id)
    expect(JSON.stringify(await db().select().from(auditLog))).not.toMatch(/8123456|8129876/)
  })
})

describe("rules", () => {
  beforeEach(async () => {
    cookie = await signedIn("admin")
  })

  it("manages member types and leaves existing loans alone", async () => {
    const { id: memberId } = await add()
    const before = await lend(memberId, today)
    const create = (name: string) => typesRoute.POST(request(cookie, "/api/member-types", "POST", { name, loanLimit: 5, loanDays: 14, maxRenewals: 2, dailyFine: 0, maxFine: null }), none)
    const change = (id: string, body: object) => typeRoute.PATCH(request(cookie, `/api/member-types/${id}`, "PATCH", body), withId(id))
    const drop = (id: string) => typeRoute.DELETE(request(cookie, `/api/member-types/${id}`, "DELETE"), withId(id))

    const created = await create("Guru")
    expect(created.status).toBe(201)
    const guru = await created.json()
    expect((await create("Guru")).status).toBe(409)
    expect((await (await change(guru.id, { name: "Siswa" })).json()).error.fields.name).toBeTruthy()

    expect(await (await change(typeId, { loanDays: 1, dailyFine: 9000, maxFine: 10_000 })).json()).toMatchObject({ dailyFine: 9000, memberCount: 1 })
    const [after] = await db().select().from(loan).where(eq(loan.id, before.id))
    expect(after).toMatchObject({ dueOn: before.dueOn, dailyFine: 500, maxFine: null })

    expect((await drop(typeId)).status).toBe(409)
    expect((await drop(guru.id)).status).toBe(204)
    await db().delete(loan)
    await db().delete(member)
    const last = await drop(typeId)
    expect((await last.json()).error.code).toBe("LAST_MEMBER_TYPE")
  })

  it("saves settings, with at least one open weekday", async () => {
    const save = (body: object) => settingsRoute.PATCH(request(cookie, "/api/settings", "PATCH", body), none)
    expect((await save({ closedWeekdays: [0, 1, 2, 3, 4, 5, 6] })).status).toBe(400)
    const saved = await (await save({ name: "Perpustakaan Baru", closedWeekdays: [0, 1, 2, 3, 4, 5] })).json()
    expect(saved).toEqual({ name: "Perpustakaan Baru", address: null, phone: null, closedWeekdays: [0, 1, 2, 3, 4, 5], maxUnpaidFine: 20000, holdDays: 2 })
    await save({ closedWeekdays: [0, 1, 2, 3, 4, 5] })
    const logs = await db().select().from(auditLog).where(eq(auditLog.action, "settings.update"))
    expect(logs).toHaveLength(1)
    expect(logs[0].data).toMatchObject({ closedWeekdays: { from: [0], to: [0, 1, 2, 3, 4, 5] } })
  })

  it("adds and removes holidays by date", async () => {
    const create = (date: string) => holidaysRoute.POST(request(cookie, "/api/holidays", "POST", { date, name: "Libur" }), none)
    const drop = (date: string) => holidayRoute.DELETE(request(cookie, `/api/holidays/${date}`, "DELETE"), withId(date))
    expect(await (await create("2027-01-01")).json()).toEqual({ id: "2027-01-01", date: "2027-01-01", name: "Libur" })
    expect((await (await create("2027-01-01")).json()).error.fields.date).toBeTruthy()
    expect((await create("2027-02-30")).status).toBe(400)
    expect((await (await holidaysRoute.GET(request(cookie, "/api/holidays"), none)).json()).total).toBe(1)
    expect((await drop("2027-01-01")).status).toBe(204)
    for (const date of ["2027-01-01", "salah"]) expect((await drop(date)).status).toBe(404)
  })
})
