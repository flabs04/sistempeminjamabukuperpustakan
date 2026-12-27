import { vi } from "vitest"

/** Stands in for the request Next would provide; `request()` in helpers.ts sets the headers. */
vi.mock("next/headers", () => ({
  headers: async () => (globalThis as { __testHeaders?: Headers }).__testHeaders ?? new Headers(),
  cookies: async () => ({ set: () => {} }),
}))
