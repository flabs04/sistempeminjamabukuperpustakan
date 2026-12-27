import type { Metadata } from "next"

import { MemberPage } from "@/features/members/member-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Detail anggota" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["admin", "librarian"])
  return <MemberPage id={(await params).id} />
}
