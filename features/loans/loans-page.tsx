"use client"

import { ArrowLeftRightIcon, BookOpenIcon, CalendarPlusIcon, MoreHorizontalIcon, SearchIcon, SearchXIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { formatDay } from "@/features/users/user-parts"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { ViewTabs } from "@/kit/data-table/view-tabs"
import { useList, useRecord } from "@/kit/data/hooks"
import { useListState } from "@/kit/data/url-state"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import type { Loan } from "@/lib/schemas/loans"
import { cn } from "@/lib/utils"

import { LoanDialogs, type LoanDialog } from "./loan-dialogs"
import { isOverdue, LoanStatus } from "./loan-parts"

const FILTERS = ["status", "member", "book"] as const

const VIEWS = [
  { value: "active", label: "Aktif" },
  { value: "overdue", label: "Telat" },
  { value: "returned", label: "Dikembalikan" },
  { value: "lost", label: "Hilang" },
  { value: "all", label: "Semua" },
]

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Button variant="secondary" size="sm" className="max-w-full max-md:h-11" onClick={onRemove} aria-label={`Hapus filter ${label}`}>
      <span className="truncate">{label}</span>
      <XIcon data-icon="inline-end" />
    </Button>
  )
}

function RowMenu({ loan, onOpen }: { loan: Loan; onOpen: (kind: LoanDialog["kind"], loan: Loan, trigger: HTMLElement | null) => void }) {
  const trigger = useRef<HTMLButtonElement>(null)
  if (loan.status !== "active") return null
  const overdue = isOverdue(loan)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button ref={trigger} variant="ghost" size="icon" className="max-md:size-11" aria-label={`Aksi untuk ${loan.barcode} ${loan.bookTitle}`} />}>
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 max-md:[&_[role=menuitem]]:min-h-11">
        <DropdownMenuItem disabled={overdue} onClick={() => onOpen("renew", loan, trigger.current)}>
          <CalendarPlusIcon />
          <span className="flex flex-col">
            Perpanjang
            {overdue && <span className="text-xs">Sudah lewat jatuh tempo</span>}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => onOpen("lost", loan, trigger.current)}>
          <TriangleAlertIcon />
          Tandai hilang
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const Book = ({ loan }: { loan: Loan }) => (
  <div className="flex min-w-0 flex-col">
    <span className="truncate font-medium">{loan.bookTitle}</span>
    <span className="font-mono text-xs text-muted-foreground">{loan.barcode}</span>
  </div>
)

const fineText = (loan: Loan) => <span className={cn("tabular-nums", loan.lateFine > 0 ? "text-destructive" : "text-muted-foreground")}>{formatRupiah(loan.lateFine)}</span>

/** Every loan, one row per copy. */
export function LoansPage() {
  const list = useListState({ filters: FILTERS, defaultSort: "-loanedAt" })
  // The page opens on books still out; "all" is an address value, not a status.
  const view = VIEWS.find((entry) => entry.value === list.filters.status[0])?.value ?? "active"
  const query = useMemo(() => ({ ...list.query, filters: { ...list.filters, status: view === "all" ? [] : [view] } }), [list.query, list.filters, view])
  const loans = useList<Resources, "loans">("loans", query)
  const memberId = list.filters.member[0] ?? null
  const bookId = list.filters.book[0] ?? null
  const member = useRecord<Resources, "members">("members", memberId)
  const book = useRecord<Resources, "books">("books", bookId)

  const [dialog, setDialog] = useState<LoanDialog | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  const columns = useMemo<DataColumn<Loan>[]>(
    () => [
      { id: "book", header: "Buku", className: "max-w-56", cell: (loan) => <Book loan={loan} /> },
      {
        id: "member",
        header: "Anggota",
        className: "max-w-44",
        cell: (loan) => (
          <div className="flex min-w-0 flex-col">
            <span className="truncate">{loan.memberName}</span>
            <span className="font-mono text-xs text-muted-foreground">{loan.memberCode}</span>
          </div>
        ),
      },
      { id: "status", header: "Status", cell: (loan) => <LoanStatus loan={loan} /> },
      { id: "dueOn", header: "Jatuh tempo", sortId: "dueOn", cell: (loan) => formatDay(loan.dueOn) },
      { id: "lateFine", header: "Denda telat", cell: fineText },
      { id: "loanedAt", header: "Dipinjam", sortId: "loanedAt", sortDescFirst: true, className: "hidden text-muted-foreground lg:table-cell", cell: (loan) => formatDay(loan.loanedAt) },
      {
        id: "returnedAt",
        header: "Kembali",
        sortId: "returnedAt",
        sortDescFirst: true,
        className: "hidden text-muted-foreground xl:table-cell",
        cell: (loan) => (loan.returnedAt ? formatDay(loan.returnedAt) : "–"),
      },
      {
        id: "actions",
        header: "Aksi",
        className: "w-12 [th&]:text-transparent",
        cell: (loan) => <RowMenu loan={loan} onOpen={openDialog} />,
      },
    ],
    []
  )

  function openDialog(kind: LoanDialog["kind"], loan: Loan, trigger: HTMLElement | null) {
    opener.current = trigger
    setDialog({ kind, loan })
    setOpen(true)
  }

  const search = list.query.search
  const filtered = !!search || !!memberId || !!bookId
  const clearFilters = () => list.applySnapshot({ search: "", sort: list.snapshot.sort, filters: { status: list.filters.status } })

  return (
    <>
      <PageHeader
        title="Peminjaman"
        description="Buku yang dipinjam, telat, kembali, dan hilang."
        actions={
          <Button size="lg" className="max-md:h-11" nativeButton={false} render={<Link href="/dashboard/circulation" />}>
            <ArrowLeftRightIcon data-icon="inline-start" />
            Pinjam atau kembalikan
          </Button>
        }
      />

      <div className="flex flex-col gap-3">
        <ViewTabs
          list="loans"
          views={VIEWS}
          current={view}
          onViewChange={(value) => list.applySnapshot({ ...list.snapshot, filters: { ...list.filters, status: value === "active" ? [] : [value] } })}
          snapshot={list.snapshot}
          onApply={list.applySnapshot}
          canSave={filtered}
        />
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-full max-md:h-11 sm:w-72">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchBox}
              type="search"
              aria-label="Cari peminjaman"
              placeholder="Anggota, judul, atau barcode"
              value={list.searchInput}
              onChange={(event) => list.setSearch(event.target.value)}
            />
          </InputGroup>
          {memberId && <FilterChip label={`Anggota: ${member.data?.name ?? "…"}`} onRemove={() => list.setFilter("member", [])} />}
          {bookId && <FilterChip label={`Buku: ${book.data?.title ?? "…"}`} onRemove={() => list.setFilter("book", [])} />}
          {filtered && (
            <Button variant="ghost" size="sm" className="max-md:h-11" onClick={clearFilters}>
              Hapus filter
            </Button>
          )}
        </div>
      </div>

      {loans.isError ? (
        <ErrorState error={loans.error} onRetry={() => loans.refetch()} className="border bg-card" />
      ) : (
        <>
          <DataTable
            label="Peminjaman"
            columns={columns}
            rows={loans.data?.rows}
            getRowId={(loan) => loan.id}
            loading={loans.isPending}
            skeletonRows={5}
            sort={list.sort}
            onSortChange={list.setSort}
            renderMobileRow={(loan) => (
              <div role="listitem" className="flex items-center gap-2 rounded-xl border bg-card p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
                  <Book loan={loan} />
                  <span className="truncate text-muted-foreground">
                    {loan.memberName} · {loan.returnedAt ? `kembali ${formatDay(loan.returnedAt)}` : `jatuh tempo ${formatDay(loan.dueOn)}`}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    <LoanStatus loan={loan} />
                    {loan.lateFine > 0 && <>Denda telat {fineText(loan)}</>}
                  </span>
                </div>
                <RowMenu loan={loan} onOpen={openDialog} />
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title={search ? `Tidak ada hasil untuk "${search}"` : "Tidak ada peminjaman yang cocok"}
                  description="Coba kata lain, tab lain, atau hapus filter."
                  action={
                    <Button variant="outline" onClick={clearFilters}>
                      Hapus filter
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={BookOpenIcon}
                  className="border bg-card"
                  title={view === "overdue" ? "Tidak ada buku yang telat" : view === "active" ? "Tidak ada buku yang sedang dipinjam" : "Belum ada peminjaman di sini"}
                  description="Peminjaman dicatat di halaman Pinjam & Kembali."
                  action={
                    <Button nativeButton={false} render={<Link href="/dashboard/circulation" />}>
                      Mulai scan
                    </Button>
                  }
                />
              )
            }
          />
          {loans.data && loans.data.total > 0 && (
            <DataTablePagination
              page={loans.data.page}
              pageSize={loans.data.pageSize}
              total={loans.data.total}
              pageCount={loans.data.pageCount}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          )}
          <span className="sr-only" role="status">
            {loans.data?.total === 0 && "Tidak ada peminjaman yang cocok"}
          </span>
        </>
      )}

      {/* A loan marked lost leaves the tab, and its row with it. */}
      <LoanDialogs dialog={dialog} open={open} onClose={() => setOpen(false)} returnFocus={() => (opener.current?.isConnected ? opener.current : searchBox.current)} />
    </>
  )
}
