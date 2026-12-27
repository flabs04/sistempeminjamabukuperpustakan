import { CheckIcon } from "lucide-react"
import Link from "next/link"

import { Bookshelf } from "@/components/brand/bookshelf"
import { BrandLogo } from "@/components/brand/brand-logo"

const POINTS = ["Buku dan anggota dalam satu catatan", "Hak akses sesuai peran petugas", "Bisa dibuka di komputer dan HP"]

/** The auth frame: a dark bookshelf panel beside the form on wide screens, the form alone on small ones. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative isolate hidden flex-col justify-between gap-10 overflow-hidden bg-auth-panel p-10 text-auth-panel-foreground lg:flex">
        <div aria-hidden className="absolute inset-0 -z-10 bg-radial-[at_70%_20%] from-primary/35 to-transparent to-65%" />
        <Link href="/" className="w-fit max-w-full rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring">
          <BrandLogo />
        </Link>
        <Bookshelf className="mx-auto max-w-lg" />
        <div className="flex max-w-md flex-col gap-6">
          <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">Setiap buku tercatat, dari rak sampai kembali.</p>
          <ul className="flex flex-col gap-3 text-sm opacity-80">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3">
                <CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex min-w-0 flex-col px-4 py-6 sm:px-8 sm:py-8">
        <Link href="/" className="flex min-h-11 w-fit max-w-full items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden">
          <BrandLogo />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </main>
    </div>
  )
}

export function AuthHeader({ title, description }: { title: string; description: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  )
}
