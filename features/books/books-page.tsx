"use client"

import { BookOpenIcon, PlusIcon, PrinterIcon, SearchIcon, SearchXIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { ViewTabs } from "@/kit/data-table/view-tabs"
import { useList } from "@/kit/data/hooks"
import { useListState } from "@/kit/data/url-state"
import { BulkActionBar } from "@/kit/ui-patterns/bulk-action-bar"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import type { Resources } from "@/lib/data"
import type { Book } from "@/lib/schemas/catalog"

import { BookCover } from "./book-parts"
import { ListsDialog } from "./lists-dialog"
import { LookupPicker } from "./lookup-picker"

const FILTERS = ["category", "availability", "status"] as const

const VIEWS = [
  { value: "all", label: "Semua" },
  { value: "available", label: "Tersedia" },
  { value: "unavailable", label: "Habis" },
  { value: "archived", label: "Diarsipkan" },
]

/** The label page takes the choice from its address, which has a length limit. */
const MAX_SELECTED = 100

const addHref = "/dashboard/books/new"

function BookIdentity({ book }: { book: Book }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BookCover url={book.coverUrl} className="w-9" />
      <div className="flex min-w-0 flex-col">
        <Link href={`/dashboard/books/${book.id}`} className="truncate font-medium hover:underline">
          {book.title}
        </Link>
        <span className="truncate text-xs text-muted-foreground">{book.authors.join(", ") || "Penulis belum diisi"}</span>
      </div>
    </div>
  )
}

function Availability({ book }: { book: Book }) {
  if (book.archivedAt) {
    return <StatusBadge tone="muted">Diarsipkan</StatusBadge>
  }
  return (
    <StatusBadge tone={book.availableCount > 0 ? "success" : "neutral"}>
      <span className="tabular-nums">
        {book.availableCount} / {book.copyCount}
      </span>
      <span className="sr-only">eksemplar tersedia</span>
    </StatusBadge>
  )
}

const COLUMNS: DataColumn<Book>[] = [
  { id: "title", header: "Judul", sortId: "title", className: "max-w-80", cell: (book) => <BookIdentity book={book} /> },
  { id: "isbn", header: "ISBN", className: "hidden font-mono text-xs lg:table-cell", cell: (book) => book.isbn13 ?? "–" },
  { id: "category", header: "Kategori", className: "max-w-40 truncate", cell: (book) => book.categoryName ?? "–" },
  { id: "publishYear", header: "Tahun", sortId: "publishYear", sortDescFirst: true, className: "hidden lg:table-cell", cell: (book) => book.publishYear ?? "–" },
  { id: "available", header: "Tersedia / total", sortId: "availableCount", sortDescFirst: true, cell: (book) => <Availability book={book} /> },
]

export function BooksPage() {
  const router = useRouter()
  const list = useListState({ filters: FILTERS, defaultSort: "title" })
  const books = useList<Resources, "books">("books", list.query)
  const [selection, setSelection] = useState<string[]>([])

  const { category, availability, status } = list.filters
  const view = status[0] === "archived" ? "archived" : (availability[0] ?? "all")
  const filtered = list.activeFilterCount > 0
  const search = list.query.search

  return (
    <>
      <PageHeader
        title="Buku"
        description="Judul di katalog beserta eksemplarnya."
        actions={
          <>
            <ListsDialog />
            <Link href={addHref} className={buttonVariants({ size: "lg", className: "max-md:h-11" })}>
              <PlusIcon data-icon="inline-start" />
              Tambah buku
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3">
        <ViewTabs
          list="books"
          views={VIEWS}
          current={view}
          onViewChange={(value) => {
            setSelection([])
            list.applySnapshot({
              ...list.snapshot,
              filters: { category, availability: value === "available" || value === "unavailable" ? [value] : [], status: value === "archived" ? [value] : [] },
            })
          }}
          snapshot={list.snapshot}
          onApply={list.applySnapshot}
          canSave={category.length > 0 || !!search}
        />
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="h-9 w-full sm:w-72">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Cari buku"
              placeholder="Judul, penulis, ISBN, atau penerbit"
              value={list.searchInput}
              onChange={(event) => list.setSearch(event.target.value)}
            />
          </InputGroup>
          <LookupPicker resource="categories" value={category[0] ?? null} onChange={(id) => list.setFilter("category", id ? [id] : [])} placeholder="Semua kategori" className="max-w-56" />
          {filtered && (
            <Button variant="ghost" size="sm" onClick={list.clearFilters}>
              Hapus filter
            </Button>
          )}
        </div>
      </div>

      {books.isError ? (
        <ErrorState error={books.error} onRetry={() => books.refetch()} className="border bg-card" />
      ) : (
        <>
          <DataTable
            label="Buku"
            columns={COLUMNS}
            rows={books.data?.rows}
            getRowId={(book) => book.id}
            loading={books.isPending}
            sort={list.sort}
            onSortChange={list.setSort}
            selection={selection}
            onSelectionChange={setSelection}
            onRowClick={(book) => router.push(`/dashboard/books/${book.id}`)}
            renderMobileRow={(book, { selected, toggle }) => (
              <div role="listitem" className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <Checkbox aria-label={`Pilih ${book.title}`} checked={selected} onCheckedChange={toggle} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <BookIdentity book={book} />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Availability book={book} />
                    {book.categoryName}
                  </div>
                </div>
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title={search ? `Tidak ada hasil untuk "${search}"` : "Tidak ada buku yang cocok"}
                  description="Coba kata lain atau hapus filter."
                  action={
                    <Button variant="outline" onClick={list.clearFilters}>
                      Hapus filter
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={BookOpenIcon}
                  className="border bg-card"
                  title="Belum ada buku"
                  description="Mulai dengan scan ISBN di sampul belakang buku."
                  action={
                    <Link href={addHref} className={buttonVariants()}>
                      <PlusIcon data-icon="inline-start" />
                      Tambah buku pertama
                    </Link>
                  }
                />
              )
            }
          />
          {books.data && books.data.total > 0 && (
            <DataTablePagination {...books.data} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} selectedCount={selection.length} />
          )}
          <span className="sr-only" role="status">
            {books.data?.total === 0 && "Tidak ada buku yang cocok"}
          </span>
        </>
      )}

      <BulkActionBar count={selection.length} onClear={() => setSelection([])}>
        <Button size="sm" className="max-md:h-11" disabled={selection.length > MAX_SELECTED} onClick={() => router.push(`/dashboard/labels?book=${selection.join(",")}`)}>
          <PrinterIcon data-icon="inline-start" />
          {selection.length > MAX_SELECTED ? `Maksimal ${MAX_SELECTED} judul` : "Cetak label"}
        </Button>
      </BulkActionBar>
    </>
  )
}
