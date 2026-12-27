import { CheckIcon, CircleCheckIcon, ScanBarcodeIcon } from "lucide-react"
import Link from "next/link"
import { Suspense } from "react"

import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PillBars } from "@/kit/charts/pill-bars"
import { formatDate, formatNumber } from "@/kit/data/format"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState } from "@/kit/ui-patterns/query-state"
import { StatCard } from "@/kit/ui-patterns/stat-card"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { Widget, WidgetHeader, WidgetValue } from "@/kit/widgets/widget"
import { currentTime } from "@/lib/clock"
import { startOfDay } from "@/lib/dates"
import { formatRupiah } from "@/lib/format"
import type { CurrentUser } from "@/lib/roles"

/** What `getOverview()` in server/services/summary.ts returns. */
interface Overview {
  loanedToday: number
  returnedToday: number
  dueToday: number
  overdue: number
  overdueMembers: number
  unpaidFines: number
  unpaidFineCount: number
  /** Oldest month first, "YYYY-MM". */
  trend: { month: string; loans: number }[]
  popular: { id: string; title: string; loans: number }[]
  progress: { books: boolean; members: boolean; loans: boolean }
  /** Null for viewers, who may not see member names. */
  followUps: { id: string; memberName: string; bookTitle: string; barcode: string; dueOn: string; lateDays: number }[] | null
}

const today = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" })
const monthName = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" })
const shortMonth = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "Asia/Jakarta" })

const TODAY_STATS = [
  { key: "loanedToday", label: "Dipinjam hari ini" },
  { key: "returnedToday", label: "Dikembalikan hari ini" },
  { key: "dueToday", label: "Jatuh tempo hari ini" },
  { key: "overdue", label: "Telat" },
] as const

/** The figures of today; without an overview, their skeletons. */
function Stats({ overview }: { overview?: Overview }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-busy={!overview || undefined}>
      {TODAY_STATS.map(({ key, label }) => (
        <StatCard key={key} label={label} loading={!overview} value={overview && formatNumber(overview[key])} />
      ))}
    </div>
  )
}

const LINK = buttonVariants({ variant: "ghost", size: "sm", className: "max-md:h-11" })

function Trend({ trend }: Pick<Overview, "trend">) {
  const months = trend.map(({ month, loans }) => ({ start: startOfDay(`${month}-01`), loans }))
  return (
    <Widget className="lg:col-span-2">
      <WidgetHeader title={<h2>Tren peminjaman 12 bulan</h2>} />
      <div className="px-(--card-spacing)" aria-hidden>
        <PillBars
          className="h-56"
          highlight="last"
          data={months.map(({ start, loans }) => ({ label: shortMonth.format(start), title: `${monthName.format(start)}, buku dipinjam`, value: loans }))}
        />
      </div>
      <ul className="sr-only">
        {months.map(({ start, loans }) => (
          <li key={start.getTime()}>
            {monthName.format(start)}: {loans} buku dipinjam
          </li>
        ))}
      </ul>
    </Widget>
  )
}

function UnpaidFines({ overview, staff }: { overview: Overview; staff: boolean }) {
  return (
    <Widget>
      <WidgetHeader
        title={<h2>Denda belum dibayar</h2>}
        action={
          staff && (
            <Link href="/dashboard/fines" className={LINK}>
              Lihat denda
            </Link>
          )
        }
      />
      <WidgetValue value={formatRupiah(overview.unpaidFines)} caption={`${formatNumber(overview.unpaidFineCount)} denda`} />
    </Widget>
  )
}

function FollowUps({ overview }: { overview: Overview }) {
  const { followUps, overdue, overdueMembers } = overview
  return (
    <Widget className="lg:col-span-2">
      <WidgetHeader
        title={<h2>Perlu ditindaklanjuti</h2>}
        action={
          followUps &&
          overdue > 0 && (
            <Link href="/dashboard/loans?status=overdue" className={LINK}>
              Lihat semua ({formatNumber(overdue)})
            </Link>
          )
        }
      />
      {overdue === 0 ? (
        <EmptyState icon={CircleCheckIcon} title="Tidak ada pinjaman telat" description="Semua buku yang dipinjam masih dalam batas waktunya." />
      ) : followUps ? (
        <ul className="flex flex-col divide-y px-(--card-spacing)">
          {followUps.map((loan) => (
            <li key={loan.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{loan.memberName}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {loan.bookTitle} ({loan.barcode}), jatuh tempo {formatDate(startOfDay(loan.dueOn))}
                </span>
              </div>
              {/* Closed days are not counted, so a loan can be overdue with no late days yet. */}
              <StatusBadge tone="danger">{loan.lateDays > 0 ? `Telat ${loan.lateDays} hari` : "Lewat jatuh tempo"}</StatusBadge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-(--card-spacing) text-sm text-muted-foreground">
          <strong className="font-semibold text-foreground">{formatNumber(overdue)} pinjaman</strong> dari{" "}
          <strong className="font-semibold text-foreground">{formatNumber(overdueMembers)} anggota</strong> sudah lewat jatuh tempo.
        </p>
      )}
    </Widget>
  )
}

function Popular({ popular }: Pick<Overview, "popular">) {
  return (
    <Widget>
      <WidgetHeader title={<h2>Buku terpopuler</h2>} />
      {popular.length === 0 ? (
        <p className="px-(--card-spacing) text-sm text-muted-foreground">Belum ada peminjaman dalam 12 bulan terakhir.</p>
      ) : (
        <ol className="flex flex-col divide-y px-(--card-spacing)" aria-label="Paling sering dipinjam dalam 12 bulan terakhir">
          {popular.map((book, index) => (
            <li key={book.id} className="flex items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="font-mono text-xs text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate">{book.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatNumber(book.loans)} kali</span>
            </li>
          ))}
        </ol>
      )}
    </Widget>
  )
}

const STEPS = [
  { key: "books", title: "Tambah buku", text: "Scan ISBN atau isi manual, lalu buat eksemplarnya.", href: "/dashboard/books" },
  { key: "members", title: "Tambah anggota", text: "Daftarkan orang yang boleh meminjam.", href: "/dashboard/members" },
  { key: "loans", title: "Pinjamkan buku pertama", text: "Scan anggota, scan buku, selesai.", href: "/dashboard/circulation" },
] as const

/** Replaces the charts until the first loan, when they would all be empty. */
function FirstSteps({ progress, staff }: { progress: Overview["progress"]; staff: boolean }) {
  return (
    <Widget>
      <WidgetHeader title={<h2>{staff ? "Mulai memakai perpustakaan" : "Belum ada peminjaman"}</h2>} />
      {staff ? (
        <ol className="flex flex-col divide-y px-(--card-spacing)">
          {STEPS.map(({ key, title, text, href }, index) => (
            <li key={key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-sm">
                {progress[key] ? <CheckIcon className="size-4 text-success" aria-label="Selesai" /> : index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{title}</span>
                <span className="text-sm text-muted-foreground">{text}</span>
              </div>
              {!progress[key] && (
                <Link href={href} className={buttonVariants({ variant: "outline", size: "sm", className: "max-md:h-11" })} aria-label={title}>
                  Buka
                </Link>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-(--card-spacing) text-sm text-muted-foreground">Tren dan daftar buku terpopuler muncul setelah petugas mencatat peminjaman pertama.</p>
      )}
    </Widget>
  )
}

async function Loaded({ promise, staff }: { promise: Promise<Overview>; staff: boolean }) {
  const overview = await promise
  return (
    <>
      <Stats overview={overview} />
      {overview.progress.loans ? (
        <div className="grid gap-4 *:min-w-0 lg:grid-cols-3">
          <Trend trend={overview.trend} />
          <UnpaidFines overview={overview} staff={staff} />
          <FollowUps overview={overview} />
          <Popular popular={overview.popular} />
        </div>
      ) : (
        <FirstSteps progress={overview.progress} staff={staff} />
      )}
    </>
  )
}

/** Ringkasan (LAP-1, LAP-2). Viewers get the same figures, without names or links to pages they cannot open. */
export function OverviewPage({ user, overview }: { user: CurrentUser; overview: Promise<Overview> }) {
  const staff = user.role !== "viewer"
  return (
    <>
      <PageHeader
        title={`Halo, ${user.name}`}
        description={today.format(currentTime())}
        actions={
          staff && (
            <Link href="/dashboard/circulation" className={buttonVariants({ size: "lg", className: "max-md:h-11" })}>
              <ScanBarcodeIcon data-icon="inline-start" />
              Mulai scan
            </Link>
          )
        }
      />
      <Suspense
        fallback={
          <>
            <Stats />
            <Skeleton className="h-72 rounded-2xl" />
          </>
        }
      >
        <Loaded promise={overview} staff={staff} />
      </Suspense>
    </>
  )
}
