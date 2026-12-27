import type { Metadata } from "next"

import { FinesPage } from "@/features/fines/fines-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Denda" }

export default async function Page() {
  const user = await requirePageUser(["admin", "librarian"])
  return <FinesPage isAdmin={user.role === "admin"} />
}
