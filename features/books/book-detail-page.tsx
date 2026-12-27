"use client"

import { ArchiveIcon, ArchiveRestoreIcon, ImageUpIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, PrinterIcon, SearchXIcon, Trash2Icon } from "lucide-react"
import { useIsMutating, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { FormAlert } from "@/features/users/form-parts"
import { formatDay } from "@/features/users/user-parts"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { NotFoundError } from "@/kit/data/adapter"
import { dataKeys, useKitMutation, useList, useRecord } from "@/kit/data/hooks"
import { useListState } from "@/kit/data/url-state"
import { useBreadcrumbLabel } from "@/kit/shell/breadcrumbs"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { adapter, type Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import { ApiError, request } from "@/lib/http-adapter"
import type { Book, BookInput, Copy } from "@/lib/schemas/catalog"

import { BookForm, LANGUAGES } from "./book-form"
import { BookCover, CONDITION_LABELS, CopiesAdded, CopyStatusBadge, FormFooter } from "./book-parts"
import { CopyForm } from "./copy-form"

const COVER_MAX_BYTES = 2 * 1024 * 1024

async function uploadCover(bookId: string, file: File): Promise<Book> {
  // Checked here too: the server hangs up on a file that is far too large, which looks like a lost connection.
  if (file.size > COVER_MAX_BYTES) {
    throw new Error("Ukuran gambar maksimal 2 MB.")
  }
  const body = new FormData()
  body.set("file", file)
  const response = await fetch(`/api/books/${bookId}/cover`, { method: "POST", body }).catch(() => {
    throw new Error("Tidak dapat terhubung ke server. Periksa koneksi Anda.")
  })
  const json = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(response.status, json?.error?.code ?? "INTERNAL_ERROR", json?.error?.message ?? "Server sedang bermasalah. Coba lagi.")
  }
  return json
}

function CoverEditor({ book }: { book: Book }) {
  const input = useRef<HTMLInputElement>(null)
  const upload = useKitMutation((file: File) => uploadCover(book.id, file), { success: () => ({ title: "Sampul diperbarui" }), invalidate: ["books"] })
  const remove = useKitMutation(() => request<Book>(`/api/books/${book.id}/cover`, "DELETE"), { success: () => ({ title: "Sampul dihapus" }), invalidate: ["books"] })
  const busy = upload.isPending || remove.isPending
  return (
    <div className="flex w-32 shrink-0 flex-col gap-2">
      <BookCover url={book.coverUrl} className="w-full" />
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ""
          if (file) upload.mutate(file)
        }}
      />
      <Button variant="outline" className="max-md:h-11" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Spinner data-icon="inline-start" aria-hidden /> : <ImageUpIcon data-icon="inline-start" />}
        {book.coverUrl ? "Ganti sampul" : "Unggah sampul"}
      </Button>
      {book.coverUrl && (
        <Button variant="ghost" className="max-md:h-11" disabled={busy} onClick={() => remove.mutate(undefined)}>
          Hapus sampul
        </Button>
      )}
      <FormAlert message={(upload.error ?? remove.error)?.message} />
    </div>
  )
}

function Details({ book }: { book: Book }) {
  const facts: [string, React.ReactNode][] = [
    ["Penulis", book.authors.join(", ")],
    ["Penerbit", book.publisher],
    ["Tahun terbit", book.publishYear],
    ["Edisi", book.edition],
    ["Kategori", book.categoryName],
    ["Nomor panggil", book.callNumber],
    ["ISBN", book.isbn13 && <span className="font-mono">{book.isbn13}</span>],
    ["Bahasa", LANGUAGES[book.language] ?? book.language],
    ["Jumlah halaman", book.pageCount],
    ["Eksemplar tersedia", `${book.availableCount} dari ${book.copyCount}`],
  ]
  return (
    <Card>
      <CardContent className="flex flex-col gap-6 sm:flex-row">
        <CoverEditor book={book} />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="break-words">{value || "–"}</dd>
              </div>
            ))}
          </dl>
          {book.synopsis && <p className="max-w-prose break-words whitespace-pre-line text-muted-foreground">{book.synopsis}</p>}
        </div>
      </CardContent>
    </Card>
  )
}

type OpenDialog =
  | { kind: "edit" | "add" | "archive" | "delete" }
  | { kind: "added"; copies: Copy[] }
  | { kind: "editCopy" | "deleteCopy"; copy: Copy }

function EditBook({ book, onDone }: { book: Book; onDone: () => void }) {
  const update = useKitMutation((input: BookInput) => request<Book>(`/api/books/${book.id}`, "PATCH", input), { success: () => ({ title: "Data buku diperbarui" }) })
  return (
    <BookForm
      book={book}
      onSave={async (input) => {
        await update.mutateAsync(input)
        onDone()
      }}
      footer={(saving) => <FormFooter saving={saving} submit="Simpan perubahan" />}
    />
  )
}

function Confirm({ title, text, action, destructive, run, onDone }: { title: string; text: string; action: string; destructive?: boolean; run: () => Promise<{ title: string }>; onDone: () => void }) {
  const mutation = useKitMutation(run, { success: (done) => done, invalidate: ["books", "copies"] })
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">{title}</AlertDialogTitle>
        <AlertDialogDescription>{text}</AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={mutation.error?.message} />
      <AlertDialogFooter>
        <AlertDialogCancel size="lg" disabled={mutation.isPending}>
          Batal
        </AlertDialogCancel>
        <AlertDialogAction size="lg" variant={destructive ? "destructive" : "default"} disabled={mutation.isPending} onClick={() => mutation.mutate(undefined, { onSuccess: onDone })}>
          {mutation.isPending && <Spinner data-icon="inline-start" aria-hidden />}
          {action}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}

function DeleteBook({ book }: { book: Book }) {
  const router = useRouter()
  const client = useQueryClient()
  const remove = useKitMutation(() => adapter.remove("books", book.id), {
    success: () => ({ title: `"${book.title}" dihapus` }),
    // Refetching this page's record would only show that it is gone.
    invalidate: ["categories", "shelves"],
  })
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">Hapus “{book.title}”?</AlertDialogTitle>
        <AlertDialogDescription>Buku dan semua eksemplarnya hilang permanen. Hanya untuk buku yang salah catat; buku yang pernah dipinjam diarsipkan.</AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={remove.error?.message} />
      <AlertDialogFooter>
        <AlertDialogCancel size="lg" disabled={remove.isPending}>
          Batal
        </AlertDialogCancel>
        <AlertDialogAction
          size="lg"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => {
                client.removeQueries({ queryKey: [...dataKeys.resource("books"), "list"] })
                router.replace("/dashboard/books")
              },
            })
          }
        >
          {remove.isPending && <Spinner data-icon="inline-start" aria-hidden />}
          Hapus buku
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}

function Dialogs({ book, dialog, open, setDialog, onClose, returnFocus }: { book: Book; dialog: OpenDialog | null; open: boolean; setDialog: (next: OpenDialog) => void; onClose: () => void; returnFocus: () => HTMLElement | null }) {
  // A dialog closed halfway through a save would hide the error, so it stays until the answer is in.
  const saving = useIsMutating() > 0
  const onOpenChange = (next: boolean) => {
    if (!next && !saving) onClose()
  }
  const isAlert = dialog?.kind === "archive" || dialog?.kind === "delete" || dialog?.kind === "deleteCopy"
  const title = dialog?.kind === "editCopy" ? `Ubah ${dialog.copy.barcode}` : dialog?.kind === "edit" ? "Ubah data buku" : "Tambah eksemplar"
  const archived = book.archivedAt !== null

  return (
    <>
      <Dialog open={open && !isAlert} onOpenChange={onOpenChange}>
        <DialogContent className={`max-h-[calc(100dvh-2rem)] overflow-y-auto ${dialog?.kind === "edit" ? "sm:max-w-2xl" : "sm:max-w-lg"}`} finalFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {dialog?.kind === "edit" && <EditBook book={book} onDone={onClose} />}
          {dialog?.kind === "add" && (
            <CopyForm bookId={book.id} onDone={(copies) => setDialog({ kind: "added", copies })} footer={(busy) => <FormFooter saving={busy} submit="Tambah eksemplar" />} />
          )}
          {dialog?.kind === "added" && <CopiesAdded copies={dialog.copies} />}
          {dialog?.kind === "editCopy" && (
            <CopyForm key={dialog.copy.id} bookId={book.id} copy={dialog.copy} onDone={onClose} footer={(busy) => <FormFooter saving={busy} submit="Simpan perubahan" />} />
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={open && isAlert} onOpenChange={onOpenChange}>
        <AlertDialogContent finalFocus={returnFocus}>
          {dialog?.kind === "delete" && <DeleteBook book={book} />}
          {dialog?.kind === "archive" && (
            <Confirm
              title={archived ? `Pulihkan “${book.title}”?` : `Arsipkan “${book.title}”?`}
              text={archived ? "Buku kembali tampil di daftar dan eksemplarnya dapat ditambah lagi." : "Buku tidak tampil lagi di daftar utama. Riwayatnya tetap tersimpan dan dapat dipulihkan kapan saja."}
              action={archived ? "Pulihkan" : "Arsipkan"}
              run={async () => {
                await request<Book>(`/api/books/${book.id}`, "PATCH", { archived: !archived })
                return { title: archived ? "Buku dipulihkan" : "Buku diarsipkan" }
              }}
              onDone={onClose}
            />
          )}
          {dialog?.kind === "deleteCopy" && (
            <Confirm
              key={dialog.copy.id}
              title={`Hapus ${dialog.copy.barcode}?`}
              text="Hanya untuk eksemplar yang salah catat. Label yang sudah dicetak tidak berlaku lagi."
              action="Hapus eksemplar"
              destructive
              run={async () => {
                await adapter.remove("copies", dialog.copy.id)
                return { title: `${dialog.copy.barcode} dihapus` }
              }}
              onDone={onClose}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function CopyMenu({ copy, onOpen }: { copy: Copy; onOpen: (dialog: OpenDialog, trigger: HTMLElement | null) => void }) {
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button ref={trigger} variant="ghost" size="icon" className="max-md:size-11" aria-label={`Aksi untuk ${copy.barcode}`} />}>
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 max-md:[&_[role=menuitem]]:min-h-11">
        <DropdownMenuItem onClick={() => onOpen({ kind: "editCopy", copy }, trigger.current)}>
          <PencilIcon />
          Ubah
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href={`/dashboard/labels?copies=${copy.id}`} />}>
          <PrinterIcon />
          Cetak label
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => onOpen({ kind: "deleteCopy", copy }, trigger.current)}>
          <Trash2Icon />
          Hapus
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function BookDetailPage({ id }: { id: string }) {
  const record = useRecord<Resources, "books">("books", id)
  const list = useListState({ filters: [], defaultSort: "barcode" })
  const copies = useList<Resources, "copies">("copies", { ...list.query, filters: { book: id } })
  const book = record.data
  useBreadcrumbLabel(book?.title ?? null)

  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const menu = useRef<HTMLButtonElement>(null)
  const openDialog = (next: OpenDialog, trigger: HTMLElement | null) => {
    opener.current = trigger
    setDialog(next)
    setOpen(true)
  }

  if (record.isError) {
    return record.error instanceof NotFoundError ? (
      <EmptyState
        icon={SearchXIcon}
        className="border bg-card"
        title="Buku tidak ditemukan"
        description="Mungkin sudah dihapus, atau alamatnya salah."
        action={
          <Link href="/dashboard/books" className={buttonVariants({ variant: "outline" })}>
            Kembali ke daftar buku
          </Link>
        }
      />
    ) : (
      <ErrorState error={record.error} onRetry={() => record.refetch()} className="border bg-card" />
    )
  }
  if (!book) {
    return (
      <div aria-busy className="flex flex-col gap-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  const columns: DataColumn<Copy>[] = [
    { id: "barcode", header: "Barcode", sortId: "barcode", className: "font-mono", cell: (copy) => copy.barcode },
    { id: "shelf", header: "Rak", cell: (copy) => copy.shelfCode ?? "–" },
    { id: "condition", header: "Kondisi", cell: (copy) => CONDITION_LABELS[copy.condition] },
    { id: "status", header: "Status", sortId: "status", cell: (copy) => <CopyStatusBadge status={copy.status} /> },
    { id: "price", header: "Harga", className: "text-end tabular-nums", cell: (copy) => (copy.price === null ? "–" : formatRupiah(copy.price)) },
    { id: "acquiredOn", header: "Diterima", className: "hidden text-muted-foreground lg:table-cell", cell: (copy) => (copy.acquiredOn ? formatDay(copy.acquiredOn) : "–") },
    { id: "actions", header: "Aksi", className: "w-12 [th&]:text-transparent", cell: (copy) => <CopyMenu copy={copy} onOpen={openDialog} /> },
  ]
  const addCopies = book.archivedAt ? null : (
    <Button size="lg" className="max-md:h-11" onClick={(event) => openDialog({ kind: "add" }, event.currentTarget)}>
      <PlusIcon data-icon="inline-start" />
      Tambah eksemplar
    </Button>
  )

  return (
    <>
      <PageHeader
        title={book.title}
        description={book.subtitle}
        meta={book.archivedAt && <StatusBadge tone="muted">Diarsipkan</StatusBadge>}
        actions={
          <>
            <Button variant="outline" size="lg" className="max-md:h-11" onClick={(event) => openDialog({ kind: "edit" }, event.currentTarget)}>
              <PencilIcon data-icon="inline-start" />
              Ubah
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button ref={menu} variant="outline" size="icon-lg" className="max-md:size-11" aria-label="Aksi lain" />}>
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 max-md:[&_[role=menuitem]]:min-h-11">
                <DropdownMenuItem render={<Link href={`/dashboard/labels?book=${book.id}`} />}>
                  <PrinterIcon />
                  Cetak semua label
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDialog({ kind: "archive" }, menu.current)}>
                  {book.archivedAt ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                  {book.archivedAt ? "Pulihkan" : "Arsipkan"}
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => openDialog({ kind: "delete" }, menu.current)}>
                  <Trash2Icon />
                  Hapus
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <Details book={book} />

      <section aria-labelledby="copies-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="copies-heading" className="font-heading text-lg font-semibold">
            Eksemplar
          </h2>
          {addCopies}
        </div>
        {copies.isError ? (
          <ErrorState error={copies.error} onRetry={() => copies.refetch()} className="border bg-card" />
        ) : (
          <>
            <DataTable
              label="Eksemplar"
              columns={columns}
              rows={copies.data?.rows}
              getRowId={(copy) => copy.id}
              loading={copies.isPending}
              skeletonRows={3}
              sort={list.sort}
              onSortChange={list.setSort}
              renderMobileRow={(copy) => (
                <div role="listitem" className="flex items-center gap-2 rounded-xl border bg-card p-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-medium">{copy.barcode}</span>
                      <CopyStatusBadge status={copy.status} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {[copy.shelfCode && `Rak ${copy.shelfCode}`, CONDITION_LABELS[copy.condition], copy.price !== null && formatRupiah(copy.price)].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <CopyMenu copy={copy} onOpen={openDialog} />
                </div>
              )}
              empty={<EmptyState icon={PlusIcon} className="border bg-card" title="Belum ada eksemplar" description="Buku baru dapat dipinjam setelah punya eksemplar berbarcode." />}
            />
            {copies.data && copies.data.total > 0 && <DataTablePagination {...copies.data} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} />}
          </>
        )}
      </section>

      <Dialogs
        book={book}
        dialog={dialog}
        open={open}
        setDialog={setDialog}
        onClose={() => setOpen(false)}
        returnFocus={() => (opener.current?.isConnected ? opener.current : menu.current)}
      />
    </>
  )
}
