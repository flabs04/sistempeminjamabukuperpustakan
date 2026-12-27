import type { Metadata } from "next"

import { AccountPage } from "@/features/settings/account-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Akun" }

export default async function Page() {
  return <AccountPage user={await requirePageUser()} />
}
