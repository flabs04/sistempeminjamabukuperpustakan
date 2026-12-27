import type { Metadata } from "next"

import { AppearanceSettingsPage } from "@/features/settings/appearance-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Tampilan" }

export default async function Page() {
  await requirePageUser()
  return <AppearanceSettingsPage />
}
