import { ArrowLeftIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { AuthHeader, AuthShell } from "@/features/auth/auth-shell"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Lupa kata sandi" }

export default function Page() {
  return (
    <AuthShell>
      <AuthHeader title="Lupa kata sandi?" description="Minta admin perpustakaan membuatkan kata sandi baru untuk akun Anda. Setelah itu, masuk dengan kata sandi baru tersebut." />
      <Link href="/sign-in" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 w-full sm:h-9")}>
        <ArrowLeftIcon data-icon="inline-start" aria-hidden />
        Kembali ke halaman masuk
      </Link>
    </AuthShell>
  )
}
