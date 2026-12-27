import type { Metadata } from "next"

import { NewBookPage } from "@/features/books/new-book-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Tambah buku" }

export default async function Page() {
  await requirePageUser(["admin", "librarian"])
  return <NewBookPage />
}
