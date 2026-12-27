import type { Metadata } from "next"

import { LoansPage } from "@/features/loans/loans-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Peminjaman" }

export default async function Page() {
  await requirePageUser(["admin", "librarian"])
  return <LoansPage />
}
