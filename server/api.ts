import "server-only"

import { z } from "zod"

import type { SortRule } from "@/kit/data/list"
import type { CurrentUser, Role } from "@/lib/roles"

import { AppError } from "./errors"
import { currentUser } from "./session"

type Handler<P> = (input: { request: Request; user: CurrentUser; params: P }) => Promise<unknown>

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return Response.json({ error: { code: error.code, message: error.message, fields: error.fields } }, { status: error.status })
  }
  console.error(error)
  return Response.json({ error: { code: "INTERNAL_ERROR", message: "Terjadi gangguan di server. Coba lagi.", fields: {} } }, { status: 500 })
}

/** Browsers always send Origin on writes, so a missing or foreign one is refused. */
export function assertSameOrigin(request: Request): void {
  if (request.method === "GET" || request.method === "HEAD") {
    return
  }
  const expected = new URL(process.env.BETTER_AUTH_URL ?? request.url).origin
  if (request.headers.get("origin") !== expected) {
    throw new AppError(403, "FORBIDDEN", "Permintaan ditolak karena berasal dari situs lain.")
  }
}

/** Wraps every private route handler: origin, session, role, then errors as JSON. */
export function route<P = Record<string, never>>(roles: readonly Role[], handler: Handler<P>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      assertSameOrigin(request)
      const user = await currentUser()
      if (!user) {
        throw new AppError(401, "UNAUTHENTICATED", "Sesi Anda berakhir. Silakan masuk lagi.")
      }
      if (!roles.includes(user.role)) {
        throw new AppError(403, "FORBIDDEN", "Anda tidak punya akses untuk melakukan ini.")
      }
      const result = await handler({ request, user, params: await context.params })
      return result === undefined ? new Response(null, { status: 204 }) : Response.json(result, { status: request.method === "POST" ? 201 : 200 })
    } catch (error) {
      return errorResponse(error)
    }
  }
}

export function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value)
  if (result.success) {
    return result.data
  }
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) {
    fields[issue.path.join(".")] ??= issue.message
  }
  throw new AppError(400, "VALIDATION_ERROR", "Periksa kembali isian Anda.", fields)
}

export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  return validate(schema, await request.json().catch(() => null))
}

export interface ListInput<S extends string, F extends string> {
  page: number
  pageSize: number
  search: string
  sort: (SortRule & { id: S })[]
  filters: Record<F, string[]>
}

/** Reads list parameters. Sort and filter names outside the given lists are ignored. */
export function readList<S extends string, F extends string>(request: Request, allowed: { sort: readonly S[]; filters: readonly F[] }): ListInput<S, F> {
  const params = new URL(request.url).searchParams
  const integer = (name: string, fallback: number, max: number) => {
    const value = Number(params.get(name) ?? fallback)
    return Number.isInteger(value) && value >= 1 ? Math.min(value, max) : fallback
  }
  return {
    page: integer("page", 1, 1_000_000),
    pageSize: integer("pageSize", 20, 100),
    search: (params.get("q") ?? "").trim().slice(0, 200),
    sort: (params.get("sort") ?? "")
      .split(",")
      .map((part) => ({ id: part.replace(/^-/, "") as S, desc: part.startsWith("-") }))
      .filter((rule) => allowed.sort.includes(rule.id)),
    filters: Object.fromEntries(allowed.filters.map((name) => [name, params.getAll(name)])) as Record<F, string[]>,
  }
}
