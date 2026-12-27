import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import * as bookRoute from "@/app/api/books/[id]/route"
import * as bookCopiesRoute from "@/app/api/books/[id]/copies/route"
import * as coverRoute from "@/app/api/books/[id]/cover/route"
import * as booksRoute from "@/app/api/books/route"
import * as categoryRoute from "@/app/api/categories/[id]/route"
import * as categoriesRoute from "@/app/api/categories/route"
import * as copyRoute from "@/app/api/copies/[id]/route"
import * as copiesRoute from "@/app/api/copies/route"
import * as coverFileRoute from "@/app/api/covers/[file]/route"
import * as shelfRoute from "@/app/api/shelves/[id]/route"
import * as shelvesRoute from "@/app/api/shelves/route"
import type { Book, Copy } from "@/lib/schemas/catalog"
import { db } from "@/server/db"
import { auditLog, author, bookCopy, loan, member, memberType, user } from "@/server/db/schema"

import { none, ORIGIN, params, request, resetDatabase, signedIn } from "./helpers"

const uploads = await mkdtemp(path.join(tmpdir(), "covers-"))
process.env.UPLOAD_DIR = uploads

const at = (id: string) => params({ id })
const NOWHERE = "00000000-0000-4000-8000-000000000000"

const input = (over: object = {}) => ({
  isbn13: null, title: "Laskar Pelangi", subtitle: null, authors: ["Andrea Hirata"], publisher: "Bentang Pustaka", categoryId: null, publishYear: 2005,
  edition: null, language: "id", pageCount: 529, callNumber: "813 AND l", synopsis: null, ...over,
})
const copyInput = (over: object = {}) => ({ count: 2, shelfId: null, condition: "good", price: 85000, acquiredOn: null, notes: null, ...over })

let cookie = ""
const post = (over?: object) => booksRoute.POST(request(cookie, "/api/books", "POST", input(over)), none)
const addBook = async (over?: object): Promise<Book> => (await post(over)).json()
const addCopies = async (bookId: string, over?: object): Promise<Copy[]> =>
  (await bookCopiesRoute.POST(request(cookie, "/api/x", "POST", copyInput(over)), at(bookId))).json()
const patchBook = (id: string, body: object) => bookRoute.PATCH(request(cookie, "/api/x", "PATCH", body), at(id))
const patchCopy = (id: string, body: object) => copyRoute.PATCH(request(cookie, "/api/x", "PATCH", body), at(id))
const listBooks = async (query: string) => (await booksRoute.GET(request(cookie, `/api/books?${query}`), none)).json()

/** Puts a copy on loan the way the database sees it. */
async function lend(copyId: string) {
  const [type] = await db().insert(memberType).values({ name: "Siswa", loanLimit: 3, loanDays: 7 }).returning()
  const [borrower] = await db().insert(member).values({ name: "Anggota Uji", memberTypeId: type.id }).returning()
  const [staff] = await db().select().from(user)
  await db().update(bookCopy).set({ status: "on_loan" }).where(eq(bookCopy.id, copyId))
  await db().insert(loan).values({ checkoutId: crypto.randomUUID(), memberId: borrower.id, copyId, dueOn: "2027-01-08", dailyFine: 500, loanedBy: staff.id })
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")

function upload(bookId: string, bytes: Uint8Array<ArrayBuffer>, name = "sampul.png") {
  const form = new FormData()
  form.set("file", new File([bytes], name, { type: "image/png" }))
  request(cookie, "/api/x") // sets the session the handler reads
  return coverRoute.POST(new Request(`${ORIGIN}/api/x`, { method: "POST", headers: { origin: ORIGIN, cookie }, body: form }), at(bookId))
}

beforeEach(async () => {
  await resetDatabase()
  cookie = await signedIn("librarian")
})
afterAll(async () => {
  await db().$client.end()
  await rm(uploads, { recursive: true })
})

describe("access", () => {
  it("refuses visitors and viewers everywhere", async () => {
    const viewer = await signedIn("viewer")
    const calls = (who: string) => [
      booksRoute.GET(request(who, "/api/x"), none), booksRoute.POST(request(who, "/api/x", "POST", {}), none),
      bookRoute.GET(request(who, "/api/x"), at(NOWHERE)), bookRoute.PATCH(request(who, "/api/x", "PATCH", {}), at(NOWHERE)), bookRoute.DELETE(request(who, "/api/x", "DELETE"), at(NOWHERE)),
      bookCopiesRoute.POST(request(who, "/api/x", "POST", {}), at(NOWHERE)),
      coverRoute.POST(request(who, "/api/x", "POST", {}), at(NOWHERE)), coverRoute.DELETE(request(who, "/api/x", "DELETE"), at(NOWHERE)),
      copiesRoute.GET(request(who, "/api/x"), none), copyRoute.PATCH(request(who, "/api/x", "PATCH", {}), at(NOWHERE)), copyRoute.DELETE(request(who, "/api/x", "DELETE"), at(NOWHERE)),
      categoriesRoute.GET(request(who, "/api/x"), none), categoriesRoute.POST(request(who, "/api/x", "POST", {}), none),
      categoryRoute.GET(request(who, "/api/x"), at(NOWHERE)), categoryRoute.PATCH(request(who, "/api/x", "PATCH", {}), at(NOWHERE)), categoryRoute.DELETE(request(who, "/api/x", "DELETE"), at(NOWHERE)),
      shelvesRoute.GET(request(who, "/api/x"), none), shelvesRoute.POST(request(who, "/api/x", "POST", {}), none),
      shelfRoute.GET(request(who, "/api/x"), at(NOWHERE)), shelfRoute.PATCH(request(who, "/api/x", "PATCH", {}), at(NOWHERE)), shelfRoute.DELETE(request(who, "/api/x", "DELETE"), at(NOWHERE)),
      coverFileRoute.GET(request(who, "/api/x"), params({ file: `${NOWHERE}.png` })),
    ]
    for (const [who, status] of [["", 401], [viewer, 403]] as const) {
      const statuses = (await Promise.all(calls(who))).map((response) => response.status)
      expect(new Set(statuses)).toEqual(new Set([status]))
    }
  })
})

describe("books", () => {
  it("creates, searches, filters and counts copies", async () => {
    const created = await post({ isbn13: "979-3062-79-7" })
    expect(created.status).toBe(201)
    const book: Book = await created.json()
    expect(book).toMatchObject({ isbn13: "9789793062792", authors: ["Andrea Hirata"], publisher: "Bentang Pustaka", copyCount: 0, availableCount: 0 })
    const other = await addBook({ title: "100% Bumi", authors: ["Tere Liye", "Andrea Hirata"], publishYear: null })
    const [one, two, three] = await addCopies(book.id, { count: 3 })
    expect(one.barcode).toMatch(/^BK\d{6}$/)
    await patchCopy(one.id, { status: "lost" })
    await patchCopy(two.id, { status: "maintenance" })

    expect((await listBooks("q=pelangi+hirata")).rows).toMatchObject([{ id: book.id, copyCount: 2, availableCount: 1 }])
    expect((await listBooks("q=9793062792")).total).toBe(1)
    expect((await listBooks("q=bentang")).total).toBe(2)
    expect((await listBooks("q=100%25")).rows).toMatchObject([{ authors: ["Tere Liye", "Andrea Hirata"] }])
    expect((await listBooks("availability=available")).rows).toMatchObject([{ id: book.id }])
    expect((await listBooks("availability=unavailable")).rows).toMatchObject([{ id: other.id }])
    expect((await listBooks("sort=-availableCount&pageSize=1&page=2")).rows).toMatchObject([{ id: other.id }])
    expect((await listBooks("category=bukan-uuid")).total).toBe(0)
    const copies = await (await copiesRoute.GET(request(cookie, `/api/copies?q=pelangi&status=available&book=${book.id}&id=${three.id}&id=${one.id}`), none)).json()
    expect(copies.rows).toMatchObject([{ id: three.id, bookTitle: "Laskar Pelangi", price: 85000 }])
    expect((await bookRoute.GET(request(cookie, "/api/x"), at("bukan-uuid"))).status).toBe(404)
  })

  it("answers a duplicate ISBN with an error on that field", async () => {
    await addBook({ isbn13: "9789793062792" })
    const duplicate = await post({ isbn13: "9793062797", title: "Lain" })
    expect(duplicate.status).toBe(409)
    expect((await duplicate.json()).error).toMatchObject({ code: "ISBN_TAKEN", fields: { isbn13: expect.any(String) } })
    expect((await post({ isbn13: "9789793062793" })).status).toBe(400)
  })

  it("reuses an author whatever the case, also when books are added at the same moment", async () => {
    const names = ["Pramoedya Ananta Toer", "PRAMOEDYA ANANTA TOER", "pramoedya  ananta toer"]
    const books = await Promise.all(names.map((name, index) => post({ title: `Buku ${index}`, authors: [name, name.toLowerCase()] })))
    expect(books.map((response) => response.status)).toEqual([201, 201, 201])
    expect(await db().select().from(author)).toHaveLength(1)
    expect((await books[0].json()).authors).toHaveLength(1)
  })

  it("records only what an edit changed", async () => {
    const book = await addBook()
    const saved = await (await patchBook(book.id, input({ title: "Sang Pemimpi", authors: ["Orang Kedua", "Andrea Hirata"], publisher: null }))).json()
    expect(saved).toMatchObject({ title: "Sang Pemimpi", authors: ["Orang Kedua", "Andrea Hirata"], publisher: null })
    await patchBook(book.id, input({ title: "Sang Pemimpi", authors: ["Orang Kedua", "Andrea Hirata"], publisher: null }))
    const log = await db().select().from(auditLog).where(eq(auditLog.action, "book.update"))
    expect(log.map((entry) => entry.data)).toEqual([
      {
        title: { from: "Laskar Pelangi", to: "Sang Pemimpi" },
        authors: { from: ["Andrea Hirata"], to: ["Orang Kedua", "Andrea Hirata"] },
        publisher: { from: "Bentang Pustaka", to: null },
      },
    ])
  })

  it("keeps a borrowed book: no delete, and no archive until it is back", async () => {
    const book = await addBook()
    const [copy, idle] = await addCopies(book.id)
    await lend(copy.id)
    const remove = () => bookRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(book.id))
    expect((await patchBook(book.id, { archived: true })).status).toBe(409)
    expect((await remove()).status).toBe(409)
    expect(await db().select().from(bookCopy)).toHaveLength(2)

    await db().update(bookCopy).set({ status: "available" }).where(eq(bookCopy.id, copy.id))
    expect((await remove()).status).toBe(409)
    expect((await copyRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(copy.id))).status).toBe(409)
    expect((await copyRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(idle.id))).status).toBe(204)
    expect((await (await patchBook(book.id, { archived: true })).json()).archivedAt).toEqual(expect.any(String))
    expect((await listBooks("")).total).toBe(0)
    expect((await listBooks("status=archived")).total).toBe(1)
    expect((await bookCopiesRoute.POST(request(cookie, "/api/x", "POST", copyInput()), at(book.id))).status).toBe(409)
    expect((await (await patchBook(book.id, { archived: false })).json()).archivedAt).toBeNull()
  })

  it("deletes a book that was never borrowed, with its copies", async () => {
    const book = await addBook()
    await addCopies(book.id)
    expect((await bookRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(book.id))).status).toBe(204)
    expect(await db().select().from(bookCopy)).toHaveLength(0)
  })
})

describe("copies", () => {
  it("lets only circulation change the status of a borrowed copy", async () => {
    const [copy] = await addCopies((await addBook()).id)
    await lend(copy.id)
    const refused = await patchCopy(copy.id, { status: "available" })
    expect(refused.status).toBe(409)
    expect((await refused.json()).error.code).toBe("COPY_IN_USE")
    expect((await patchCopy(copy.id, { status: "on_hold" })).status).toBe(400)
    expect(await (await patchCopy(copy.id, { condition: "fair", price: 90000 })).json()).toMatchObject({ status: "on_loan", condition: "fair", price: 90000 })
    const [log] = await db().select().from(auditLog).where(eq(auditLog.action, "copy.update"))
    expect(log.data).toEqual({ condition: { from: "good", to: "fair" }, price: { from: 85000, to: 90000 } })
  })
})

describe("categories and shelves", () => {
  it("creates, renames, and refuses duplicates and deleting what is in use", async () => {
    const category = await (await categoriesRoute.POST(request(cookie, "/api/x", "POST", { name: "Fiksi", ddcCode: "813" }), none)).json()
    expect((await categoriesRoute.POST(request(cookie, "/api/x", "POST", { name: "Fiksi", ddcCode: null }), none)).status).toBe(409)
    const shelf = await (await shelvesRoute.POST(request(cookie, "/api/x", "POST", { code: "A-1", location: "Lantai 1" }), none)).json()
    const book = await addBook({ categoryId: category.id })
    expect(book.categoryName).toBe("Fiksi")
    await addCopies(book.id, { shelfId: shelf.id })
    expect((await post({ categoryId: NOWHERE })).status).toBe(409)

    expect((await (await categoriesRoute.GET(request(cookie, "/api/x?q=fik"), none)).json()).rows).toMatchObject([{ name: "Fiksi", bookCount: 1 }])
    expect((await (await shelvesRoute.GET(request(cookie, "/api/x"), none)).json()).rows).toMatchObject([{ code: "A-1", copyCount: 2 }])
    expect((await categoryRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(category.id))).status).toBe(409)
    expect((await shelfRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(shelf.id))).status).toBe(409)
    expect(await (await shelfRoute.PATCH(request(cookie, "/api/x", "PATCH", { code: "A-2" }), at(shelf.id))).json()).toMatchObject({ code: "A-2", location: "Lantai 1" })

    await patchBook(book.id, { categoryId: null })
    expect((await categoryRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(category.id))).status).toBe(204)
  })
})

describe("covers", () => {
  const read = (file: string) => coverFileRoute.GET(request(cookie, "/api/x"), params({ file }))
  const stored = () => readdir(path.join(uploads, "covers"))

  it("stores, serves, replaces and removes a cover", async () => {
    const book = await addBook()
    const first = await (await upload(book.id, new Uint8Array(PNG), "../../jahat.html")).json()
    expect(first.coverUrl).toMatch(/^\/api\/covers\/[0-9a-f-]{36}\.png$/)
    const served = await read(first.coverUrl.split("/").pop())
    expect(served.headers.get("content-type")).toBe("image/png")
    expect(served.headers.get("x-content-type-options")).toBe("nosniff")
    expect(Buffer.from(await served.arrayBuffer()).equals(PNG)).toBe(true)

    const second = await (await upload(book.id, new Uint8Array(PNG))).json()
    expect(await stored()).toEqual([second.coverUrl.split("/").pop()])
    expect((await (await coverRoute.DELETE(request(cookie, "/api/x", "DELETE"), at(book.id))).json()).coverUrl).toBeNull()
    expect(await stored()).toEqual([])
  })

  it("rejects fakes, oversized files and other paths", async () => {
    const book = await addBook()
    expect((await upload(book.id, new TextEncoder().encode("<script>alert(1)</script>"))).status).toBe(400)
    const large = new Uint8Array(2 * 1024 * 1024 + 1)
    large.set(PNG)
    expect((await upload(book.id, large)).status).toBe(413)
    expect((await upload(book.id, new Uint8Array(5 * 1024 * 1024))).status).toBe(413)
    expect((await upload(NOWHERE, new Uint8Array(PNG))).status).toBe(404)
    expect(await stored()).toEqual([])
    for (const file of ["../../package.json", "..%2F..%2Fpackage.json", "package.json", `${NOWHERE}.png`, `${NOWHERE}.png/../x`]) {
      expect((await read(file)).status).toBe(404)
    }
  })
})
