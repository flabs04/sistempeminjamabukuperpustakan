import { NotFoundError, type DataAdapter, type ResourceMap } from "@/kit/data/adapter"
import type { ListQuery } from "@/kit/data/list"

/** An error the API answered with. `message` is Indonesian and safe to show. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Message per form field, for VALIDATION_ERROR. */
    readonly fields: Record<string, string> = {}
  ) {
    super(message)
    this.name = "ApiError"
  }
}

export async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Tidak dapat terhubung ke server. Periksa koneksi Anda.")
  }
  if (response.status === 204) {
    return undefined as T
  }
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      window.location.assign("/sign-in")
    }
    const error = json?.error
    throw new ApiError(response.status, error?.code ?? "INTERNAL_ERROR", error?.message ?? "Server sedang bermasalah. Coba lagi.", error?.fields)
  }
  return json as T
}

export function listParams(query: ListQuery): string {
  const params = new URLSearchParams()
  if (query.page) params.set("page", String(query.page))
  if (query.pageSize) params.set("pageSize", String(query.pageSize))
  if (query.search) params.set("q", query.search)
  if (query.sort?.length) params.set("sort", query.sort.map((rule) => (rule.desc ? "-" : "") + rule.id).join(","))
  for (const [key, value] of Object.entries(query.filters ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item) params.append(key, item)
    }
  }
  return params.toString()
}

/** The Kit's data contract over `/api/<resource>`. See context/ARCHITECTURE.md, section 5. */
export function createHttpAdapter<R extends ResourceMap>(): DataAdapter<R> {
  const at = (resource: string, id?: string) => `/api/${resource}${id === undefined ? "" : `/${encodeURIComponent(id)}`}`
  return {
    list: (resource, query) => request(`${at(resource)}?${listParams(query)}`),
    get: async (resource, id) => {
      try {
        return await request(at(resource, id))
      } catch (error) {
        throw error instanceof ApiError && error.status === 404 ? new NotFoundError(resource, id) : error
      }
    },
    create: (resource, input) => request(at(resource), "POST", input),
    update: (resource, id, patch) => request(at(resource, id), "PATCH", patch),
    remove: (resource, id) => request(at(resource, id), "DELETE"),
    action: (resource, name, payload) => request(`${at(resource)}/${name}`, "POST", payload ?? {}),
  }
}
