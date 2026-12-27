import type { Metadata } from "next"

import { RulesPage } from "@/features/library-settings/rules-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Aturan" }

export default async function Page() {
  await requirePageUser(["admin"])
  return <RulesPage />
}
