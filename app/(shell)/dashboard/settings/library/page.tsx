import type { Metadata } from "next"

import { LibraryPage } from "@/features/library-settings/library-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Perpustakaan" }

export default async function Page() {
  await requirePageUser(["admin"])
  return <LibraryPage />
}
