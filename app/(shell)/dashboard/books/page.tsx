import type { Metadata } from "next"

import { BooksPage } from "@/features/books/books-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Buku" }

export default async function Page() {
  await requirePageUser(["admin", "librarian"])
  return <BooksPage />
}
