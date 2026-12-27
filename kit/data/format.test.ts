import { describe, expect, it } from "vitest"

import { dayKey, formatDate, formatMoney, formatNumber, formatPercent, formatRelative } from "./format"

describe("Indonesian formatting", () => {
  it("treats money as whole rupiah", () => {
    expect(formatMoney(1500000)).toBe("Rp 1.500.000")
    expect(formatMoney(1500000, { compact: true })).toBe("Rp 1,5 jt")
    expect(formatMoney(620, { compact: true })).toBe("Rp 620")
  })

  it("writes numbers and percentages with a decimal comma", () => {
    expect(formatNumber(2412)).toBe("2.412")
    expect(formatPercent(0.1234)).toBe("12,3%")
  })

  it("renders dates in WIB, past midnight included", () => {
    expect(formatDate("2026-12-28T07:30:00Z")).toBe("28 Des 2026")
    expect(formatDate("2026-12-28T07:30:00Z", "datetime")).toBe("28 Des 2026, 14.30 WIB")
    expect(formatDate("2026-12-27T17:05:00Z", "datetime")).toBe("28 Des 2026, 00.05 WIB")
    expect(formatDate("2026-12-28T02:05:00Z", "time")).toBe("09.05")
    expect(dayKey("2026-12-27T16:59:59Z")).toBe("2026-12-27")
    expect(dayKey("2026-12-27T17:00:00Z")).toBe("2026-12-28")
  })

  it("counts relative days as WIB calendar days", () => {
    const now = new Date("2026-12-28T01:00:00Z") // 08.00 WIB
    expect(formatRelative("2026-12-28T00:59:30Z", now)).toBe("baru saja")
    expect(formatRelative("2026-12-27T22:00:00Z", now)).toBe("3 jam yang lalu")
    expect(formatRelative("2026-12-27T00:00:00Z", now)).toBe("kemarin")
    // 21.00 WIB two evenings ago: 35 hours, but not "kemarin".
    expect(formatRelative("2026-12-26T14:00:00Z", now)).toBe("kemarin dulu")
    expect(formatRelative("2026-12-31T01:00:00Z", now)).toBe("dalam 3 hari")
  })
})
