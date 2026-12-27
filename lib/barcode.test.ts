import { expect, it } from "vitest"

import { normalizeIsbn, parseCode } from "./barcode"

it("recognises each kind of code", () => {
  expect(parseCode(" bk000123\n")).toEqual({ kind: "copy", value: "BK000123" })
  expect(parseCode("AG1234567")).toEqual({ kind: "member", value: "AG1234567" })
  expect(parseCode("978-979-3062-79-2")).toEqual({ kind: "isbn", value: "9789793062792" })
  expect(parseCode("BK12").kind).toBe("unknown")
})
it("checks ISBN digits and converts ISBN-10", () => {
  expect(normalizeIsbn("9789793062793")).toBeNull()
  expect(normalizeIsbn("0-306-40615-2")).toBe("9780306406157")
  expect(normalizeIsbn("080442957X")).toBe("9780804429573")
  expect(normalizeIsbn("0306406153")).toBeNull()
})
