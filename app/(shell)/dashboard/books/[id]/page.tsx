import type { Metadata } from "next"

import { BookDetailPage } from "@/features/books/book-detail-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Detail buku" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["admin", "librarian"])
  const { id } = await params
  return <BookDetailPage key={id} id={id} />
}
