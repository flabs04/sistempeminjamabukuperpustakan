import { CalendarCheckIcon, IdCardIcon, ScanBarcodeIcon } from "lucide-react"
import Link from "next/link"

import { Bookshelf } from "@/components/brand/bookshelf"
import { BrandLogo } from "@/components/brand/brand-logo"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const STEPS = [
  { icon: IdCardIcon, title: "Bawa kartu anggota", text: "Pilih buku dari rak, lalu bawa bersama kartu anggota Anda ke meja petugas." },
  { icon: ScanBarcodeIcon, title: "Petugas memindai buku", text: "Barcode pada buku dipindai dan pinjaman dicatat atas nama Anda." },
  { icon: CalendarCheckIcon, title: "Kembalikan tepat waktu", text: "Serahkan buku ke petugas paling lambat pada tanggal jatuh tempo." },
]

export function HomePage({ libraryName }: { libraryName: string }) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <BrandLogo name={libraryName} />
          <Link href="/sign-in" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-3 sm:h-9")}>
            Masuk petugas
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-8">
        <section className="grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <div className="flex min-w-0 flex-col items-start gap-5">
            <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance break-words sm:text-5xl sm:leading-tight">Pinjam buku di {libraryName}</h1>
            <p className="max-w-prose text-lg text-pretty text-muted-foreground">Temukan buku di rak, bawa ke meja petugas, dan pulang dengan bacaan baru.</p>
            <a href="#cara-meminjam" className={cn(buttonVariants({ size: "lg" }), "h-11 px-4")}>
              Lihat cara meminjam
            </a>
          </div>
          <div className="relative isolate overflow-hidden rounded-3xl bg-auth-panel px-6 pt-8 pb-6 text-auth-panel-foreground sm:px-10 sm:pt-12 sm:pb-10">
            <div aria-hidden className="absolute inset-0 -z-10 bg-radial-[at_70%_20%] from-primary/35 to-transparent to-65%" />
            <Bookshelf />
          </div>
        </section>

        <section id="cara-meminjam" aria-labelledby="cara-meminjam-title" className="scroll-mt-6 border-t py-10 sm:py-16">
          <h2 id="cara-meminjam-title" className="text-2xl font-semibold tracking-tight">
            Cara meminjam
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="flex flex-col gap-3 rounded-xl bg-card p-6 text-card-foreground shadow-(--surface-shadow)">
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span aria-hidden className="font-mono text-2xl font-semibold text-muted-foreground">
                    {index + 1}
                  </span>
                </div>
                <h3 className="font-semibold">{title}</h3>
                <p className="text-sm text-pretty text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-8">
          <p className="font-medium break-words text-foreground">{libraryName}</p>
          <p>Ada pertanyaan? Tanyakan kepada petugas di perpustakaan.</p>
        </div>
      </footer>
    </div>
  )
}
