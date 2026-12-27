import type { Metadata } from "next"

import { UsersPage } from "@/features/users/users-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Pengguna" }

export default async function Page() {
  const user = await requirePageUser(["admin"])
  return <UsersPage currentUserId={user.id} />
}
