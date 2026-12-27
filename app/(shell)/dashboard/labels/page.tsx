import type { Metadata } from "next"

import { LabelsPage } from "@/features/labels/labels-page"
import { getLibraryName } from "@/server/services/summary"
import { requirePageUser } from "@/server/session"

export const metadata: Metadata = { title: "Cetak label" }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePageUser(["admin", "librarian"])
  const { copies, book } = await searchParams
  const ids = (value: string | string[] | undefined) => (value ? String(value).split(",").filter(Boolean) : [])
  return <LabelsPage key={`${copies}|${book}`} libraryName={await getLibraryName()} copyIds={ids(copies)} bookIds={ids(book)} />
}
