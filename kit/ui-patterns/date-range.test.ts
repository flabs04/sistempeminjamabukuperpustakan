import { describe, expect, it } from "vitest"

import { resolveRange } from "./date-range"

describe("resolveRange", () => {
  it("starts days at midnight WIB", () => {
    const now = new Date("2026-12-31T18:00:00Z") // 1 Jan 2027, 01.00 WIB
    const from = (preset: Parameters<typeof resolveRange>[0]) => resolveRange(preset, now).from
    expect(from("today")).toBe("2026-12-31T17:00:00.000Z")
    expect(from("7d")).toBe("2026-12-25T17:00:00.000Z")
    expect(from("ytd")).toBe("2026-12-31T17:00:00.000Z")
    expect(from("12m")).toBe("2026-01-01T17:00:00.000Z")
  })
})
