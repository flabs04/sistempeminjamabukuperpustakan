import { sql } from "drizzle-orm"
import { expect } from "vitest"

import * as authRoute from "@/app/api/auth/[...all]/route"
import type { Role } from "@/lib/roles"
import { db } from "@/server/db"
import { createUser } from "@/server/services/users"

export const ORIGIN = "http://localhost:3000"
export const PASSWORD = "kata-sandi-uji-1"

/** `next/headers` is mocked in mocks.ts and reads this. */
const context = globalThis as { __testHeaders?: Headers }

/** Empties every table and restores the single settings row. Call it in `beforeEach`. */
export async function resetDatabase() {
  await db().execute(sql`do $$ declare names text; begin
    select string_agg(format('%I', tablename), ', ') into names from pg_tables where schemaname = 'public';
    execute 'truncate ' || names || ' restart identity cascade';
  end $$`)
  await db().execute(sql`insert into library_settings (name) values ('Perpustakaan Uji')`)
}

export const make = (role: Role, email = `${role}@example.com`) => createUser({ name: `Uji ${role}`, email, password: PASSWORD, role }, null)

export const authCall = (path: string, body: unknown, cookie = "") =>
  authRoute.POST(new Request(`${ORIGIN}/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify(body) }))

export const signIn = (email: string, password = PASSWORD) => authCall("/sign-in/email", { email, password })

export async function cookieFor(email: string, password = PASSWORD): Promise<string> {
  const response = await signIn(email, password)
  expect(response.status).toBe(200)
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ")
}

/** Creates a staff account with this role and returns its cookie. */
export async function signedIn(role: Role): Promise<string> {
  return cookieFor((await make(role)).email)
}

export function request(cookie: string, path: string, method = "GET", body?: unknown, origin: string | null = ORIGIN): Request {
  const headers = new Headers({ cookie, "content-type": "application/json" })
  if (origin) headers.set("origin", origin)
  context.__testHeaders = headers
  return new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
}

/** The second argument Next gives a route handler. */
export const params = <P extends Record<string, string>>(value: P) => ({ params: Promise.resolve(value) })
export const none = { params: Promise.resolve({}) }
