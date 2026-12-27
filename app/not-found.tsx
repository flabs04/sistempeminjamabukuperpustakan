import type { Metadata } from "next"

import { ErrorScreen } from "./errors/error-screen"

export const metadata: Metadata = { title: "Halaman tidak ditemukan" }

export default function NotFound() {
  return <ErrorScreen code="404" title="Halaman tidak ditemukan" description="Halaman ini mungkin sudah dipindahkan, atau alamatnya salah ketik." />
}
