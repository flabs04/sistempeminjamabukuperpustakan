import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { Role } from "@/lib/roles"

/** Stands in for the request Next would provide to `headers()`. */
const context = vi.hoisted(() => ({ headers: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => context.headers, cookies: async () => ({ set: () => {} }) }))

import * as authRoute from "@/app/api/auth/[...all]/route"
import * as userRoute from "@/app/api/users/[id]/route"
import * as passwordRoute from "@/app/api/users/[id]/password/route"
import * as usersRoute from "@/app/api/users/route"
import { db } from "@/server/db"
import { auditLog, session, user } from "@/server/db/schema"
import { createUser } from "@/server/services/users"

const ORIGIN = "http://localhost:3000"
const PASSWORD = "kata-sandi-uji-1"

const make = (role: Role, email: string) => createUser({ name: `Uji ${role}`, email, password: PASSWORD, role }, null)

const authCall = (path: string, body: unknown, cookie = "") =>
  authRoute.POST(new Request(`${ORIGIN}/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify(body) }))

const signIn = (email: string, password = PASSWORD) => authCall("/sign-in/email", { email, password })

async function cookieFor(email: string, password = PASSWORD): Promise<string> {
  const response = await signIn(email, password)
  expect(response.status).toBe(200)
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ")
}

function request(cookie: string, path: string, method = "GET", body?: unknown, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ cookie, "content-type": "application/json" })
  if (origin) headers.set("origin", origin)
  context.headers = headers
  return new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
}
const none = { params: Promise.resolve({}) }
const withId = (id: string) => ({ params: Promise.resolve({ id }) })

beforeEach(async () => {
  await db().delete(auditLog)
  await db().delete(user)
})
afterAll(() => db().$client.end())

describe("access", () => {
  it("refuses visitors and every role except admin", async () => {
    expect((await usersRoute.GET(request("", "/api/users"), none)).status).toBe(401)
    for (const role of ["librarian", "viewer"] as const) {
      const staff = await make(role, `${role}@example.com`)
      const cookie = await cookieFor(staff.email)
      expect((await usersRoute.GET(request(cookie, "/api/users"), none)).status).toBe(403)
      expect((await usersRoute.POST(request(cookie, "/api/users", "POST", {}), none)).status).toBe(403)
      expect((await userRoute.GET(request(cookie, `/api/users/${staff.id}`), withId(staff.id))).status).toBe(403)
      expect((await userRoute.PATCH(request(cookie, `/api/users/${staff.id}`, "PATCH", { role: "admin" }), withId(staff.id))).status).toBe(403)
      expect((await passwordRoute.POST(request(cookie, `/api/users/${staff.id}/password`, "POST", {}), withId(staff.id))).status).toBe(403)
    }
  })

  it("refuses writes from another site or without an origin", async () => {
    await make("admin", "admin@example.com")
    const cookie = await cookieFor("admin@example.com")
    for (const origin of ["https://evil.example", null]) {
      expect((await usersRoute.POST(request(cookie, "/api/users", "POST", {}, origin), none)).status).toBe(403)
    }
  })

  it("has no public sign-up, and nobody can edit their own account", async () => {
    expect((await authCall("/sign-up/email", { name: "X", email: "x@example.com", password: PASSWORD })).ok).toBe(false)
    const viewer = await make("viewer", "viewer@example.com")
    const cookie = await cookieFor(viewer.email)
    for (const body of [{ role: "admin", isActive: true }, { name: "Nama Orang Lain" }]) {
      expect((await authCall("/update-user", body, cookie)).ok).toBe(false)
    }
    const [row] = await db().select().from(user).where(eq(user.id, viewer.id))
    expect(row).toMatchObject({ role: "viewer", name: viewer.name })
  })

  it("rejects a wrong password", async () => {
    await make("admin", "admin@example.com")
    expect((await signIn("admin@example.com", "salah-salah-salah")).status).toBe(401)
  })
})

describe("managing staff", () => {
  it("creates, finds, edits and records an account", async () => {
    await make("admin", "admin@example.com")
    const cookie = await cookieFor("admin@example.com")
    const created = await usersRoute.POST(request(cookie, "/api/users", "POST", { name: "Petugas 100%", email: "Baru@Example.com", password: PASSWORD, role: "librarian" }), none)
    expect(created.status).toBe(201)
    const staff = await created.json()
    expect(staff).toMatchObject({ email: "baru@example.com", role: "librarian", isActive: true })
    expect(JSON.stringify(staff)).not.toContain("password")

    // % is searched as a character, not as a wildcard.
    const found = await (await usersRoute.GET(request(cookie, "/api/users?q=100%25&role=librarian&status=active&sort=-lastSignInAt,name,evil"), none)).json()
    expect(found).toMatchObject({ total: 1, page: 1, pageCount: 1 })

    const patched = await userRoute.PATCH(request(cookie, `/api/users/${staff.id}`, "PATCH", { name: "Nama Baru", email: staff.email, role: staff.role }), withId(staff.id))
    expect((await patched.json()).name).toBe("Nama Baru")
    // The form sends every field; the log keeps only what changed.
    const [update] = await db().select().from(auditLog).where(eq(auditLog.action, "user.update"))
    expect(update.data).toEqual({ name: { from: "Petugas 100%", to: "Nama Baru" } })
  })

  it("explains invalid and duplicate input per field", async () => {
    await make("admin", "admin@example.com")
    const cookie = await cookieFor("admin@example.com")
    const invalid = await usersRoute.POST(request(cookie, "/api/users", "POST", { name: "", email: "x", password: "pendek", role: "raja" }), none)
    expect(invalid.status).toBe(400)
    expect(Object.keys((await invalid.json()).error.fields).sort()).toEqual(["email", "name", "password", "role"])
    const duplicate = await usersRoute.POST(request(cookie, "/api/users", "POST", { name: "A", email: "ADMIN@example.com", password: PASSWORD, role: "viewer" }), none)
    expect(duplicate.status).toBe(409)
    expect((await duplicate.json()).error.fields.email).toBeTruthy()
  })

  it("signs a deactivated person out at once and keeps them out", async () => {
    await make("admin", "admin@example.com")
    const staff = await make("admin", "kedua@example.com")
    const theirs = await cookieFor(staff.email)
    const mine = await cookieFor("admin@example.com")
    expect((await userRoute.PATCH(request(mine, `/api/users/${staff.id}`, "PATCH", { isActive: false }), withId(staff.id))).status).toBe(200)
    expect((await usersRoute.GET(request(theirs, "/api/users"), none)).status).toBe(401)
    expect((await signIn(staff.email)).status).toBe(403)
    const kept = await (await userRoute.GET(request(mine, `/api/users/${staff.id}`), withId(staff.id))).json()
    expect(kept.lastSignInAt).not.toBeNull()
  })

  it("never lets an admin lock themselves out, alone or in a race", async () => {
    const one = await make("admin", "satu@example.com")
    const two = await make("admin", "dua@example.com")
    const [first, second] = [await cookieFor(one.email), await cookieFor(two.email)]
    for (const patch of [{ role: "viewer" }, { isActive: false }]) {
      expect((await userRoute.PATCH(request(first, `/api/users/${one.id}`, "PATCH", patch), withId(one.id))).status).toBe(422)
    }
    const { updateUser } = await import("@/server/services/users")
    await Promise.allSettled([updateUser(two.id, { isActive: false }, one.id), updateUser(one.id, { isActive: false }, two.id)])
    const active = await db().select().from(user).where(eq(user.isActive, true))
    expect(active).toHaveLength(1)
    expect(second).toBeTruthy()
  })

  it("replaces a password and ends old sessions", async () => {
    await make("admin", "admin@example.com")
    const staff = await make("librarian", "petugas@example.com")
    await cookieFor(staff.email)
    const mine = await cookieFor("admin@example.com")
    const response = await passwordRoute.POST(request(mine, `/api/users/${staff.id}/password`, "POST", { password: "kata-sandi-baru-2" }), withId(staff.id))
    expect(response.status).toBe(204)
    expect(await db().select().from(session).where(eq(session.userId, staff.id))).toHaveLength(0)
    expect((await signIn(staff.email)).status).toBe(401)
    await cookieFor(staff.email, "kata-sandi-baru-2")
  })
})
