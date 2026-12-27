import { describe, expect, it } from "vitest"

import { barcodePath, DEFAULT_SHEET, labelSize, moduleSize, QUIET_MODULES, SAFE_MODULE, toPages } from "./layout"

describe("label sheet", () => {
  it("draws valid Code 128 bars between two quiet zones", () => {
    const { path, modules } = barcodePath("BK000001")
    const bars = [...path.matchAll(/M(\d+) 0h(\d+)/g)].map((match) => [Number(match[1]), Number(match[2])])
    const [lastStart, lastWidth] = bars[bars.length - 1]
    // Start code B is 211214 and every symbol ends with 2331112, whose last bar is 2 wide.
    expect(bars.slice(0, 3)).toEqual([[QUIET_MODULES, 2], [QUIET_MODULES + 3, 1], [QUIET_MODULES + 6, 1]])
    expect(lastWidth).toBe(2)
    expect(lastStart + lastWidth + QUIET_MODULES).toBe(modules)
  })

  it("fits the default label at a size scanners can read", () => {
    const { width, height, barHeight } = labelSize(DEFAULT_SHEET)
    expect(width).toBeCloseTo(63.67, 1)
    expect(height).toBeCloseTo(33.88, 1)
    expect(barHeight).toBeGreaterThan(8)
    expect(moduleSize(width, barcodePath("BK000001").modules)).toBeGreaterThan(SAFE_MODULE)
  })

  it("starts on a partly used sheet and continues on the next", () => {
    const pages = toPages(["a", "b", "c"], { ...DEFAULT_SHEET, start: 23 })
    expect(pages).toHaveLength(2)
    expect(pages[0].slice(21)).toEqual([null, "a", "b"])
    expect(pages[1]).toEqual(["c"])
  })
})
