import type { Metadata } from "next"

import { AuditPage } from "@/features/audit/audit-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Log audit" }

export default async function Page() {
  await requirePageUser(["admin"])
  return <AuditPage />
}
