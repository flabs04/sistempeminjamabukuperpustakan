import { eq } from "drizzle-orm"
import { afterAll, beforeEach, expect, it } from "vitest"

import * as scanRoute from "@/app/api/scan/[code]/route"
import { dayInWib } from "@/lib/dates"
import type { ScanResult } from "@/lib/schemas/loans"
import { db } from "@/server/db"
import { book, bookCopy, member, memberType } from "@/server/db/schema"
import { checkout } from "@/server/services/loans"

import { cookieFor, make, params, request, resetDatabase } from "./helpers"

let staff: string
let cookie: string

beforeEach(async () => {
  await resetDatabase()
  staff = (await make("librarian")).id
  cookie = await cookieFor("librarian@example.com")
})
afterAll(() => db().$client.end())

const scan = (code: string, as = cookie) => scanRoute.GET(request(as, `/api/scan/${encodeURIComponent(code)}`), params({ code }))
const result = async (code: string) => (await (await scan(code)).json()) as ScanResult

async function sample() {
  const [type] = await db().insert(memberType).values({ name: "Siswa", loanLimit: 1, loanDays: 7 }).returning()
  const [who] = await db().insert(member).values({ memberTypeId: type.id, name: "Budi Uji", classOrUnit: "7A" }).returning()
  const [item] = await db().insert(book).values({ title: "Laskar Pelangi", isbn13: "9786020000008" }).returning()
  const [copy] = await db().insert(bookCopy).values({ bookId: item.id, price: 85_000 }).returning()
  return { who, item, copy }
}

it("is for admins and librarians", async () => {
  expect((await scan("BK000001", "")).status).toBe(401)
  expect((await scan("BK000001", await cookieFor((await make("viewer")).email))).status).toBe(403)
  expect((await scan("BK000001", await cookieFor((await make("admin")).email))).status).toBe(404)
})

it("shows a member with their limits and every reason not to lend", async () => {
  const { who, copy } = await sample()
  expect(await result(` ${who.code.toLowerCase()} `)).toMatchObject({
    kind: "member",
    member: { id: who.id, name: "Budi Uji", memberTypeName: "Siswa", classOrUnit: "7A", activeLoans: 0, loanLimit: 1, unpaidFines: 0, blocks: [] },
  })
  await checkout({ checkoutId: crypto.randomUUID(), memberId: who.id, copyIds: [copy.id] }, staff, new Date(Date.now() - 30 * 86_400_000))
  await db().update(member).set({ status: "suspended", expiresOn: "2020-01-01" }).where(eq(member.id, who.id))
  const blocked = await result(who.code)
  if (blocked.kind !== "member") throw new Error("expected a member")
  expect(blocked.member.activeLoans).toBe(1)
  expect(blocked.member.dueOn > dayInWib(new Date())).toBe(true)
  expect(blocked.member.blocks.map((block) => block.code)).toEqual(["MEMBER_INACTIVE", "MEMBER_EXPIRED", "HAS_OVERDUE", "LOAN_LIMIT_REACHED"])
})

it("shows a copy with its active loan", async () => {
  const { who, copy } = await sample()
  expect(await result(copy.barcode)).toMatchObject({ kind: "copy", copy: { id: copy.id, bookTitle: "Laskar Pelangi", status: "available", price: 85_000 }, loan: null })
  await checkout({ checkoutId: crypto.randomUUID(), memberId: who.id, copyIds: [copy.id] }, staff)
  expect(await result(copy.barcode)).toMatchObject({ kind: "copy", copy: { status: "on_loan" }, loan: { memberName: "Budi Uji", status: "active" } })
})

it("finds a title by ISBN-13 or ISBN-10, and says when it is not in the catalogue", async () => {
  const { item } = await sample()
  expect(await result("978-602-00-0000-8")).toMatchObject({ kind: "isbn", isbn13: "9786020000008", book: { id: item.id, availableCount: 1 } })
  expect(await result("0306406152")).toEqual({ kind: "isbn", isbn13: "9780306406157", book: null })
})

it("answers 404 for codes nobody has", async () => {
  for (const code of ["BK999999", "AG999999", "halo", "9786020000009"]) {
    const response = await scan(code)
    expect(response.status).toBe(404)
    expect((await response.json()).error.code).toBe("BARCODE_UNKNOWN")
  }
})
