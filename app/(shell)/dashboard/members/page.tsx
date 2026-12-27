import type { Metadata } from "next"

import { MembersPage } from "@/features/members/members-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Anggota" }

export default async function Page() {
  await requirePageUser(["admin", "librarian"])
  return <MembersPage />
}
