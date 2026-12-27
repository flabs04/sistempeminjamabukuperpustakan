import { count, eq, isNull } from "drizzle-orm"

import { db } from "../db"
import { book, bookCopy, librarySettings, loan, member } from "../db/schema"

export async function getLibraryName(): Promise<string> {
  const [row] = await db().select({ name: librarySettings.name }).from(librarySettings)
  return row?.name ?? "Perpustakaan"
}

export async function getSummary() {
  const [[books], [copies], [members], [loans]] = await Promise.all([
    db().select({ total: count() }).from(book).where(isNull(book.archivedAt)),
    db().select({ total: count() }).from(bookCopy),
    db().select({ total: count() }).from(member).where(eq(member.status, "active")),
    db().select({ total: count() }).from(loan).where(eq(loan.status, "active")),
  ])
  return { books: books.total, copies: copies.total, members: members.total, activeLoans: loans.total }
}
