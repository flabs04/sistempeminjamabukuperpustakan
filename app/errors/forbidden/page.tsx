import type { Metadata } from "next"

import { ErrorScreen } from "../error-screen"

export const metadata: Metadata = { title: "Tidak ada akses" }

export default function Page() {
  return <ErrorScreen code="403" title="Anda tidak punya akses ke halaman ini" description="Peran akun Anda tidak mencakup halaman ini. Hubungi admin bila Anda membutuhkannya." />
}
