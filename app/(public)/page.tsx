import type { Metadata } from "next"
import { cache } from "react"

import { HomePage } from "@/features/public/home-page"
import { getLibraryName } from "@/server/services/summary"

// The name comes from the database, which a build does not have.
export const dynamic = "force-dynamic"

const libraryName = cache(getLibraryName)

export async function generateMetadata(): Promise<Metadata> {
  const name = await libraryName()
  return { title: { absolute: name }, description: `Cara meminjam dan mengembalikan buku di ${name}.` }
}

export default async function Page() {
  return <HomePage libraryName={await libraryName()} />
}
