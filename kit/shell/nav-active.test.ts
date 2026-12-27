import { describe, expect, it } from "vitest"

import { activeHref, isActive } from "./nav-active"

const links = [
  { title: "Ringkasan", href: "/dashboard" },
  { title: "Buku", href: "/dashboard/books" },
]

describe("active nav link", () => {
  it("marks home only on its own page", () => {
    expect(isActive("/dashboard", "/dashboard")).toBe(true)
    expect(isActive("/dashboard/settings", "/dashboard")).toBe(false)
    expect(activeHref("/dashboard/settings", links)).toBeNull()
  })

  it("marks other links on their sub-pages too", () => {
    expect(activeHref("/dashboard/books/12", links)).toBe("/dashboard/books")
    expect(isActive("/dashboard/bookshelf", "/dashboard/books")).toBe(false)
  })
})
