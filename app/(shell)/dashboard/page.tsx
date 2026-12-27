import type { Metadata } from "next"

import { OverviewPage } from "@/features/overview/overview-page"
import { getOverview } from "@/server/services/summary"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Ringkasan" }

export default async function Page() {
  const user = await requirePageUser()
  // Not awaited, so the page shows at once and the figures stream in.
  return <OverviewPage user={user} overview={getOverview({ withMembers: user.role !== "viewer" })} />
}
