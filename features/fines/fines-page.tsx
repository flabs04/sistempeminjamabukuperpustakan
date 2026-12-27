"use client"

import { BanknoteIcon, SearchIcon, SearchXIcon, XIcon } from "lucide-react"
import { useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { FacetedFilter } from "@/kit/data-table/faceted-filter"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { ViewTabs } from "@/kit/data-table/view-tabs"
import { formatDate, formatNumber } from "@/kit/data/format"
import { useList, useRecord } from "@/kit/data/hooks"
import type { ListResult } from "@/kit/data/list"
import { useListState } from "@/kit/data/url-state"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import type { Fine } from "@/lib/schemas/fines"

import { FineDialogs, type FineDialog } from "./fine-dialogs"
import { FineStatus, REASON_LABELS, reasonText } from "./fine-parts"

const FILTERS = ["status", "reason", "member", "book"] as const

const VIEWS = [
  { value: "unpaid", label: "Belum dibayar" },
  { value: "paid", label: "Lunas" },
  { value: "waived", label: "Dibebaskan" },
  { value: "all", label: "Semua" },
]

const REASON_OPTIONS = Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label }))

/** An active filter that came from a link, with a button to drop it. */
function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Button variant="secondary" size="sm" className="max-w-full" onClick={onRemove} aria-label={`Hapus filter ${label}`}>
      <span className="truncate">{label}</span>
      <XIcon data-icon="inline-end" />
    </Button>
  )
}

/** Fines and their payments, for admins and librarians. */
export function FinesPage({ isAdmin }: { isAdmin: boolean }) {
  const list = useListState({ filters: FILTERS, defaultSort: "-createdAt" })
  // The page opens on what still has to be paid; "all" is an address value, not a status.
  const view = VIEWS.find((entry) => entry.value === list.filters.status[0])?.value ?? "unpaid"
  const query = useMemo(() => ({ ...list.query, filters: { ...list.filters, status: view === "all" ? [] : [view] } }), [list.query, list.filters, view])
  const fines = useList<Resources, "fines">("fines", query)
  const data = fines.data as (ListResult<Fine> & { totalOutstanding: number }) | undefined

  const memberId = list.filters.member[0] ?? null
  const bookId = list.filters.book[0] ?? null
  const member = useRecord<Resources, "members">("members", memberId)
  const book = useRecord<Resources, "books">("books", bookId)

  const [dialog, setDialog] = useState<FineDialog | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  const openDialog = (kind: FineDialog["kind"], fine: Fine) => {
    setDialog({ kind, fine, key: crypto.randomUUID() })
    setOpen(true)
  }
  const openFrom = (kind: FineDialog["kind"], fine: Fine) => (event: React.MouseEvent<HTMLElement>) => {
    opener.current = event.currentTarget
    openDialog(kind, fine)
  }
  // A paid fine leaves the "Belum dibayar" tab, and its row with it.
  const returnFocus = () => (opener.current?.isConnected ? opener.current : searchBox.current)

  const showView = (value: string) =>
    list.applySnapshot({ search: "", sort: list.snapshot.sort, filters: { ...list.filters, reason: [], status: value === "unpaid" ? [] : [value] } })
  const clearFilters = () => list.applySnapshot({ search: "", sort: list.snapshot.sort, filters: { status: list.filters.status } })

  const payButton = (fine: Fine) =>
    fine.status === "unpaid" && (
      <Button size="sm" variant="outline" className="max-md:h-11" onClick={openFrom("pay", fine)} aria-label={`Terima pembayaran ${fine.memberName}, ${fine.bookTitle}`}>
        Bayar
      </Button>
    )
  const nameButton = (fine: Fine) => (
    <Button variant="link" className="h-auto max-w-full justify-start p-0 font-medium text-foreground max-md:min-h-11" onClick={openFrom("detail", fine)}>
      <span className="truncate">{fine.memberName}</span>
      <span className="sr-only">, lihat detail denda</span>
    </Button>
  )

  const columns: DataColumn<Fine>[] = [
    {
      id: "member",
      header: "Anggota",
      className: "max-w-48",
      cell: (fine) => (
        <div className="flex min-w-0 flex-col items-start">
          {nameButton(fine)}
          <span className="text-xs text-muted-foreground">{fine.memberCode}</span>
        </div>
      ),
    },
    {
      id: "book",
      header: "Buku",
      className: "max-w-56",
      cell: (fine) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate">{fine.bookTitle}</span>
          <span className="font-mono text-xs text-muted-foreground">{fine.barcode}</span>
        </div>
      ),
    },
    { id: "reason", header: "Alasan", cell: reasonText },
    { id: "amount", header: "Denda", sortId: "amount", sortDescFirst: true, className: "tabular-nums", cell: (fine) => formatRupiah(fine.amount) },
    { id: "outstanding", header: "Sisa", sortId: "outstanding", sortDescFirst: true, className: "font-medium tabular-nums", cell: (fine) => formatRupiah(fine.outstanding) },
    { id: "status", header: "Status", cell: (fine) => <FineStatus status={fine.status} /> },
    { id: "createdAt", header: "Dibuat", sortId: "createdAt", sortDescFirst: true, className: "hidden text-muted-foreground xl:table-cell", cell: (fine) => formatDate(fine.createdAt) },
    { id: "actions", header: "Aksi", className: "w-20 [th&]:text-transparent", cell: payButton },
  ]

  const search = list.query.search
  const filtered = !!search || list.filters.reason.length > 0 || !!memberId || !!bookId

  return (
    <>
      <PageHeader title="Denda" description="Denda telat, rusak, dan hilang beserta pembayarannya." />

      <div className="flex flex-col gap-3">
        <ViewTabs
          list="fines"
          views={VIEWS}
          current={view}
          onViewChange={showView}
          snapshot={list.snapshot}
          onApply={list.applySnapshot}
          canSave={filtered}
        />
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:w-72">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchBox}
              type="search"
              aria-label="Cari denda"
              placeholder="Anggota, judul, atau barcode"
              value={list.searchInput}
              onChange={(event) => list.setSearch(event.target.value)}
            />
          </InputGroup>
          <FacetedFilter title="Alasan" value={list.filters.reason} onChange={(value) => list.setFilter("reason", value)} options={REASON_OPTIONS} />
          {memberId && <FilterChip label={`Anggota: ${member.data?.name ?? "…"}`} onRemove={() => list.setFilter("member", [])} />}
          {bookId && <FilterChip label={`Buku: ${book.data?.title ?? "…"}`} onRemove={() => list.setFilter("book", [])} />}
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Hapus filter
            </Button>
          )}
        </div>
      </div>

      {fines.isError ? (
        <ErrorState error={fines.error} onRetry={() => fines.refetch()} className="border bg-card" />
      ) : (
        <>
          {data && data.totalOutstanding > 0 && (
            <p className="text-sm text-muted-foreground">
              Total belum dibayar: <strong className="font-mono text-base font-semibold text-foreground tabular-nums">{formatRupiah(data.totalOutstanding)}</strong> dari{" "}
              {formatNumber(data.total)} denda dalam daftar ini
            </p>
          )}
          <DataTable
            label="Denda"
            columns={columns}
            rows={data?.rows}
            getRowId={(fine) => fine.id}
            loading={fines.isPending}
            skeletonRows={5}
            sort={list.sort}
            onSortChange={list.setSort}
            renderMobileRow={(fine) => (
              <div role="listitem" className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  {nameButton(fine)}
                  <span className="max-w-full truncate text-sm">{fine.bookTitle}</span>
                  <span className="text-xs text-muted-foreground">
                    {reasonText(fine)} · {formatRupiah(fine.amount)}
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    <FineStatus status={fine.status} />
                    {fine.outstanding > 0 && <span className="font-medium tabular-nums">Sisa {formatRupiah(fine.outstanding)}</span>}
                  </span>
                </div>
                {payButton(fine)}
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title={search ? `Tidak ada hasil untuk "${search}"` : "Tidak ada denda yang cocok"}
                  description="Coba kata lain, tab lain, atau hapus filter."
                  action={
                    <Button variant="outline" onClick={clearFilters}>
                      Hapus filter
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={BanknoteIcon}
                  className="border bg-card"
                  title={view === "unpaid" ? "Tidak ada denda yang belum dibayar" : "Belum ada denda di sini"}
                  description="Denda dibuat otomatis saat buku kembali telat, rusak, atau hilang."
                />
              )
            }
          />
          {data && data.total > 0 && (
            <DataTablePagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              pageCount={data.pageCount}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          )}
          <span className="sr-only" role="status">
            {data?.total === 0 && "Tidak ada denda yang cocok"}
          </span>
        </>
      )}

      <FineDialogs dialog={dialog} open={open} onOpen={openDialog} onClose={() => setOpen(false)} isAdmin={isAdmin} returnFocus={returnFocus} />
    </>
  )
}
