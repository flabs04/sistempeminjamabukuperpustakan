import type { Metadata } from "next"

import { CirculationPage } from "@/features/circulation/circulation-page"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Pinjam & Kembali" }

export default async function Page({ searchParams }: { searchParams: Promise<{ member?: string | string[] }> }) {
  await requirePageUser(["admin", "librarian"])
  const { member } = await searchParams
  return <CirculationPage memberCode={typeof member === "string" ? member : undefined} />
}
