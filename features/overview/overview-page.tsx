import { LibraryBigIcon, UserPlusIcon } from "lucide-react"
import Link from "next/link"
import { Suspense } from "react"

import { buttonVariants } from "@/components/ui/button"
import { formatNumber } from "@/kit/data/format"
import { IconTile } from "@/kit/ui-patterns/icon-tile"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { StatCard } from "@/kit/ui-patterns/stat-card"
import { Widget } from "@/kit/widgets/widget"
import { currentTime } from "@/lib/clock"
import type { CurrentUser } from "@/lib/roles"

/** What `getSummary()` in server/services/summary.ts counts. */
interface Summary {
  books: number
  copies: number
  members: number
  activeLoans: number
}

const STATS: { key: keyof Summary; label: string }[] = [
  { key: "books", label: "Judul buku" },
  { key: "copies", label: "Eksemplar" },
  { key: "members", label: "Anggota aktif" },
  { key: "activeLoans", label: "Sedang dipinjam" },
]

const today = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" })

/** The stat cards; without a summary, their skeletons. */
function Stats({ summary }: { summary?: Summary }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-busy={!summary || undefined}>
      {STATS.map(({ key, label }) => (
        <StatCard key={key} label={label} loading={!summary} value={summary && formatNumber(summary[key], { locale: "id-ID" })} />
      ))}
    </div>
  )
}

async function LoadedStats({ summary }: { summary: Promise<Summary> }) {
  return <Stats summary={await summary} />
}

/** Ringkasan. Every figure is counted from the database; charts wait until there is circulation to draw. */
export function OverviewPage({ user, summary }: { user: CurrentUser; summary: Promise<Summary> }) {
  return (
    <>
      <PageHeader title={`Halo, ${user.name}`} description={today.format(currentTime())} />
      <Suspense fallback={<Stats />}>
        <LoadedStats summary={summary} />
      </Suspense>
      <Widget>
        <div className="flex flex-col gap-4 px-(--card-spacing) sm:flex-row sm:items-start">
          <IconTile icon={LibraryBigIcon} />
          <div className="flex flex-1 flex-col items-start gap-1">
            <h2 className="font-heading text-base font-semibold">Katalog, anggota, dan sirkulasi menyusul</h2>
            <p className="max-w-prose text-sm text-muted-foreground">
              Pencatatan buku, anggota, serta peminjaman dan pengembalian belum tersedia. Ketiganya hadir di tahap berikutnya, dan angka di atas akan
              mengikuti datanya.
              {user.role === "admin" && " Sambil menunggu, Anda bisa menyiapkan akun untuk petugas dan pimpinan."}
            </p>
            {user.role === "admin" && (
              <Link href="/dashboard/settings/users" className={buttonVariants({ size: "lg", className: "mt-3" })}>
                <UserPlusIcon data-icon="inline-start" />
                Tambah akun pengguna
              </Link>
            )}
          </div>
        </div>
      </Widget>
    </>
  )
}
