import { describe, expect, it } from "vitest"

import { formatPhone, formatRupiah } from "./format"

describe("formatRupiah", () => {
  it("writes whole rupiah with an ordinary space and no decimals", () => {
    expect(formatRupiah(1500000)).toBe("Rp 1.500.000")
    expect(formatRupiah(500)).toBe("Rp 500")
    expect(formatRupiah(0)).toBe("Rp 0")
  })

  it("puts the minus sign before Rp", () => {
    expect(formatRupiah(-1500)).toBe("-Rp 1.500")
  })
})

describe("formatPhone", () => {
  it("shows Indonesian numbers with a leading 0, in groups", () => {
    expect(formatPhone("6281234567890")).toBe("0812-3456-7890")
    expect(formatPhone("628123456789")).toBe("0812-3456-789")
    expect(formatPhone("62812345678901")).toBe("0812-3456-78901")
  })

  it("keeps the country code of foreign numbers", () => {
    expect(formatPhone("6591234567")).toBe("+6591234567")
    expect(formatPhone("")).toBe("")
  })
})
