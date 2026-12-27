"use client"

import { ArrowLeftRightIcon, BanknoteIcon, BookOpenIcon, HistoryIcon, PencilIcon, Trash2Icon, UserXIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { formatDay } from "@/features/users/user-parts"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { useList, useRecord } from "@/kit/data/hooks"
import { SettingsSkeleton } from "@/kit/settings/section"
import { useBreadcrumbLabel } from "@/kit/shell/breadcrumbs"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { Widget, WidgetHeader } from "@/kit/widgets/widget"
import type { Resources } from "@/lib/data"
import { addDays, dayInWib } from "@/lib/dates"
import { formatPhone, formatRupiah } from "@/lib/format"
import type { Fine } from "@/lib/schemas/fines"
import type { Loan } from "@/lib/schemas/loans"
import type { Member } from "@/lib/schemas/members"

import { useDialog } from "./dialog-parts"
import { MemberDialogs, type MemberDialog } from "./member-dialogs"
import { MemberStatusBadge } from "./member-status"

function Book({ title, barcode }: { title: string; barcode: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{title}</span>
      <span className="font-mono text-xs text-muted-foreground">{barcode}</span>
    </div>
  )
}

function LoanStatus({ loan }: { loan: Loan }) {
  const today = dayInWib(new Date())
  if (loan.status === "returned") return <StatusBadge tone="success">Dikembalikan</StatusBadge>
  if (loan.status === "lost") return <StatusBadge tone="danger">Hilang</StatusBadge>
  // Overdue but only closed days have passed: late, with no days to count yet.
  if (loan.dueOn < today) return <StatusBadge tone="danger">{loan.lateDays > 0 ? `Telat ${loan.lateDays} hari` : "Lewat jatuh tempo"}</StatusBadge>
  if (loan.dueOn <= addDays(today, 1)) return <StatusBadge tone="warning">Segera kembali</StatusBadge>
  return <StatusBadge tone="info">Dipinjam</StatusBadge>
}

const FINE_REASONS: Record<Fine["reason"], string> = { late: "Telat", damaged: "Rusak", lost: "Hilang" }
const FINE_STATUSES = {
  unpaid: <StatusBadge tone="danger">Belum dibayar</StatusBadge>,
  paid: <StatusBadge tone="success">Lunas</StatusBadge>,
  waived: <StatusBadge tone="muted">Dibebaskan</StatusBadge>,
}

const BOOK_CLASS = "max-w-40 sm:max-w-64"
const ACTIVE_COLUMNS: DataColumn<Loan>[] = [
  { id: "book", header: "Buku", className: BOOK_CLASS, cell: (loan) => <Book title={loan.bookTitle} barcode={loan.barcode} /> },
  { id: "dueOn", header: "Jatuh tempo", cell: (loan) => formatDay(loan.dueOn) },
  { id: "status", header: "Status", cell: (loan) => <LoanStatus loan={loan} /> },
]
const HISTORY_COLUMNS: DataColumn<Loan>[] = [
  { id: "book", header: "Buku", className: BOOK_CLASS, cell: (loan) => <Book title={loan.bookTitle} barcode={loan.barcode} /> },
  { id: "loanedAt", header: "Dipinjam", cell: (loan) => formatDay(loan.loanedAt) },
  { id: "returnedAt", header: "Kembali", cell: (loan) => (loan.returnedAt ? formatDay(loan.returnedAt) : "–") },
  { id: "status", header: "Status", cell: (loan) => <LoanStatus loan={loan} /> },
]
const FINE_COLUMNS: DataColumn<Fine>[] = [
  { id: "book", header: "Buku", className: BOOK_CLASS, cell: (fine) => <Book title={fine.bookTitle} barcode={fine.barcode} /> },
  { id: "reason", header: "Alasan", cell: (fine) => FINE_REASONS[fine.reason] },
  { id: "amount", header: "Denda", className: "tabular-nums", cell: (fine) => formatRupiah(fine.amount) },
  { id: "outstanding", header: "Sisa", className: "tabular-nums", cell: (fine) => formatRupiah(fine.outstanding) },
  { id: "status", header: "Status", cell: (fine) => FINE_STATUSES[fine.status] },
]

/** One titled, paged table of this member's records. */
function Records<K extends "loans" | "fines">({
  resource,
  filters,
  title,
  icon,
  extra,
  columns,
  empty,
}: {
  resource: K
  filters: Record<string, string | string[]>
  title: string
  icon: React.ComponentType<{ className?: string }>
  extra?: React.ReactNode
  columns: DataColumn<Resources[K]>[]
  empty: { title: string; description: string }
}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const records = useList<Resources, K>(resource, { filters, page, pageSize })
  return (
    <Widget>
      <WidgetHeader title={<h2>{title}</h2>} icon={icon} action={extra} />
      <div className="flex min-w-0 flex-col gap-3 px-(--card-spacing)">
        {records.isError ? (
          <ErrorState error={records.error} onRetry={() => records.refetch()} />
        ) : (
          <DataTable
            label={title}
            columns={columns}
            rows={records.data?.rows}
            getRowId={(row) => row.id}
            loading={records.isPending}
            skeletonRows={3}
            sort={[]}
            onSortChange={() => {}}
            empty={<EmptyState icon={icon} className="border" {...empty} />}
          />
        )}
        {records.data && records.data.total > 10 && (
          <DataTablePagination
            page={records.data.page}
            pageSize={records.data.pageSize}
            total={records.data.total}
            pageCount={records.data.pageCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
          />
        )}
      </div>
    </Widget>
  )
}

function Profile({ member }: { member: Member }) {
  const details = [
    ["Berlaku sampai", member.expiresOn ? formatDay(member.expiresOn) : "Tanpa batas"],
    ["Jenis anggota", member.memberTypeName],
    ["Kelas atau unit", member.classOrUnit],
    ["Nomor induk", member.identityNumber],
    ["Telepon", member.phone && formatPhone(member.phone)],
    ["Pesan WhatsApp otomatis", member.waOptInAt ? `Disetujui ${formatDay(member.waOptInAt)}` : "Belum disetujui"],
    ["Email", member.email],
    ["Alamat", member.address],
    ["Terdaftar", formatDay(member.createdAt)],
  ]
  return (
    <Widget>
      <div className="flex flex-col items-start gap-2 px-(--card-spacing)">
        <span className="text-sm text-muted-foreground">Kode anggota</span>
        <span className="font-mono text-3xl font-semibold tracking-tight">{member.code}</span>
        <MemberStatusBadge member={member} />
      </div>
      <dl className="grid gap-4 px-(--card-spacing) sm:grid-cols-2 lg:grid-cols-1">
        {details.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium break-words whitespace-pre-line">{value || "–"}</dd>
          </div>
        ))}
      </dl>
    </Widget>
  )
}

/** ANG-2: one member with loans, history and fines. */
export function MemberPage({ id }: { id: string }) {
  const router = useRouter()
  const { data: member, error, refetch } = useRecord<Resources, "members">("members", id)
  const dialogs = useDialog<MemberDialog>()
  const editButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  useBreadcrumbLabel(member?.name ?? "Detail anggota")

  if (!member) {
    if (error?.name === "NotFoundError") {
      return (
        <EmptyState
          icon={UserXIcon}
          className="border bg-card"
          title="Anggota tidak ditemukan"
          description="Mungkin sudah dihapus, atau alamatnya salah."
          action={
            <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/members" />}>
              Kembali ke daftar anggota
            </Button>
          }
        />
      )
    }
    return error ? <ErrorState error={error} onRetry={() => refetch()} className="border bg-card" /> : <SettingsSkeleton />
  }

  return (
    <>
      <PageHeader
        title={member.name}
        description={[member.memberTypeName, member.classOrUnit].filter(Boolean).join(" · ")}
        actions={
          <>
            <Button ref={deleteButton} variant="ghost" size="lg" className="max-md:h-11" onClick={() => dialogs.show({ kind: "delete", member }, deleteButton.current)}>
              <Trash2Icon data-icon="inline-start" />
              Hapus
            </Button>
            <Button ref={editButton} variant="outline" size="lg" className="max-md:h-11" onClick={() => dialogs.show({ kind: "edit", member }, editButton.current)}>
              <PencilIcon data-icon="inline-start" />
              Ubah data
            </Button>
            <Button size="lg" className="max-md:h-11" nativeButton={false} render={<Link href={`/dashboard/circulation?member=${encodeURIComponent(member.code)}`} />}>
              <ArrowLeftRightIcon data-icon="inline-start" />
              Pinjamkan buku
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Profile member={member} />
        <div className="flex min-w-0 flex-col gap-6">
          <Records
            resource="loans"
            filters={{ member: id, status: "active" }}
            title="Pinjaman aktif"
            icon={BookOpenIcon}
            columns={ACTIVE_COLUMNS}
            empty={{ title: "Tidak ada pinjaman aktif", description: "Buku yang sedang dipinjam tampil di sini." }}
          />
          <Records
            resource="fines"
            filters={{ member: id }}
            title="Denda"
            icon={BanknoteIcon}
            extra={
              <span className="pe-2 text-sm">
                Belum dibayar: <strong className={member.unpaidFines > 0 ? "text-destructive" : undefined}>{formatRupiah(member.unpaidFines)}</strong>
              </span>
            }
            columns={FINE_COLUMNS}
            empty={{ title: "Tidak ada denda", description: "Denda telat, rusak, atau hilang tampil di sini." }}
          />
          <Records
            resource="loans"
            filters={{ member: id, status: ["returned", "lost"] }}
            title="Riwayat"
            icon={HistoryIcon}
            columns={HISTORY_COLUMNS}
            empty={{ title: "Belum ada riwayat", description: "Pinjaman yang sudah selesai tampil di sini." }}
          />
        </div>
      </div>
      <MemberDialogs state={dialogs} fallback={editButton} onDeleted={() => router.replace("/dashboard/members")} />
    </>
  )
}
