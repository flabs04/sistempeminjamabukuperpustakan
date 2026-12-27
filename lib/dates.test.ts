import { describe, expect, it } from "vitest"

import { addDays, addOpenDays, dayInWib, dueDay, lateDays, lateFine, startOfDay, type OpeningDays } from "./dates"

const sundays: OpeningDays = { closedWeekdays: [0], holidays: new Set() }

describe("days in WIB", () => {
  it("changes day at midnight WIB, not UTC", () => {
    expect(dayInWib(new Date("2026-12-27T16:59:59Z"))).toBe("2026-12-27")
    expect(dayInWib(new Date("2026-12-27T17:00:00Z"))).toBe("2026-12-28")
    expect(startOfDay("2026-12-28").toISOString()).toBe("2026-12-27T17:00:00.000Z")
  })
  it("crosses months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29")
  })
})

describe("due day", () => {
  it("adds the loan days", () => expect(dueDay("2026-12-28", 7, sundays)).toBe("2027-01-04"))
  it("moves off Sundays and holidays", () => {
    expect(dueDay("2026-12-27", 7, sundays)).toBe("2027-01-04")
    expect(dueDay("2026-12-27", 7, { closedWeekdays: [0], holidays: new Set(["2027-01-04"]) })).toBe("2027-01-05")
  })
  it("refuses a library that never opens", () => {
    expect(() => dueDay("2026-12-28", 7, { closedWeekdays: [0, 1, 2, 3, 4, 5, 6], holidays: new Set() })).toThrow()
  })
  it("counts open days for a hold", () => expect(addOpenDays("2027-01-08", 2, sundays)).toBe("2027-01-11"))
})

describe("late fine", () => {
  it("matches the example in the PRD: Rp 1.500", () => {
    const days = lateDays("2027-01-08", "2027-01-12", sundays)
    expect(days).toBe(3)
    expect(lateFine(days, 500, null)).toBe(1500)
  })
  it("is zero on or before the due day, and on a closed day right after it", () => {
    expect(lateDays("2027-01-08", "2027-01-08", sundays)).toBe(0)
    expect(lateDays("2027-01-08", "2027-01-05", sundays)).toBe(0)
    expect(lateDays("2027-01-09", "2027-01-10", sundays)).toBe(0)
  })
  it("skips holidays", () => expect(lateDays("2027-01-08", "2027-01-12", { closedWeekdays: [0], holidays: new Set(["2027-01-11"]) })).toBe(2))
  it("stops at the cap, and a zero cap means no fine", () => {
    expect(lateFine(100, 500, 20000)).toBe(20000)
    expect(lateFine(3, 500, 0)).toBe(0)
  })
})
