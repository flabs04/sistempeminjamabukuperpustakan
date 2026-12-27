"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon, PrinterIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { createPortal, flushSync } from "react-dom"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ScanField } from "@/features/scan/scan-field"
import { FormAlert, FormField } from "@/features/users/form-parts"
import type { ListResult } from "@/kit/data/list"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import { parseCode } from "@/lib/barcode"
import { listParams, request } from "@/lib/http-adapter"
import type { Book, Copy } from "@/lib/schemas/catalog"

import { LabelSheet, type Label } from "./label-sheet"
import { barcodePath, DEFAULT_SHEET, labelSize, moduleSize, SAFE_BAR_HEIGHT, SAFE_MODULE, toPages, type Sheet } from "./layout"

const FIELDS: { key: keyof Sheet; label: string; min: number; max: number; whole?: boolean }[] = [
  { key: "columns", label: "Kolom", min: 1, max: 6, whole: true },
  { key: "rows", label: "Baris", min: 1, max: 14, whole: true },
  { key: "marginX", label: "Margin kiri & kanan (mm)", min: 0, max: 40 },
  { key: "marginY", label: "Margin atas & bawah (mm)", min: 0, max: 40 },
  { key: "gapX", label: "Jarak antar kolom (mm)", min: 0, max: 10 },
  { key: "gapY", label: "Jarak antar baris (mm)", min: 0, max: 10 },
]

const PRINT_CSS = `
@page { size: A4 portrait; margin: 0 }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; background: white !important }
  body > :not([data-print-root]) { display: none !important }
  [data-print-root] > div + div { break-before: page }
}`

/** Never issued by the database, whose numbers start at 1. */
const SAMPLE: Label = { id: "sample", barcode: "BK000000", bookTitle: "Halaman uji", callNumber: "000 UJI" }

/** Every matching copy, page by page. Lost and withdrawn books are not on the shelf to be labelled. */
async function fetchCopies(filters: { id?: string[]; book?: string[] }): Promise<Copy[]> {
  const copies: Copy[] = []
  for (let page = 1, pageCount = 1; page <= pageCount; page++) {
    const query = { page, pageSize: 100, filters: { ...filters, status: ["available", "on_loan", "on_hold", "maintenance"] } }
    const result = await request<ListResult<Copy>>(`/api/copies?${listParams(query)}`)
    copies.push(...result.rows)
    pageCount = result.pageCount
  }
  return copies
}

/** A copy's barcode or an ISBN gives its copies; other text gives books to choose from. */
async function find(text: string): Promise<{ copies: Copy[] } | { text: string; books: ListResult<Book> }> {
  const { kind, value } = parseCode(text)
  if (kind === "member") {
    throw new Error(`${value} adalah kartu anggota, bukan buku.`)
  }
  if (kind === "copy") {
    const { rows } = await request<ListResult<Copy>>(`/api/copies?q=${value}`)
    const copy = rows.find((row) => row.barcode === value)
    if (!copy) throw new Error(`Barcode ${value} tidak terdaftar.`)
    return { copies: [copy] }
  }
  const books = await request<ListResult<Book>>(`/api/books?${listParams({ search: text, pageSize: 10 })}`)
  if (books.total === 0) {
    throw new Error(`Tidak ada buku untuk "${text}".`)
  }
  return kind === "isbn" ? { copies: await copiesOf(books.rows[0]) } : { text, books }
}

async function copiesOf(book: Book): Promise<Copy[]> {
  const copies = await fetchCopies({ book: [book.id] })
  if (copies.length === 0) throw new Error(`"${book.title}" belum punya eksemplar.`)
  return copies
}

export function LabelsPage({ libraryName, copyIds, bookIds }: { libraryName: string; copyIds: string[]; bookIds: string[] }) {
  const preselected = useQuery({
    queryKey: ["kit", "copies", "labels", copyIds, bookIds],
    queryFn: async () => [...(copyIds.length ? await fetchCopies({ id: copyIds }) : []), ...(bookIds.length ? await fetchCopies({ book: bookIds }) : [])],
  })
  /** The user's own list; until the first change, the preselected copies. */
  const [chosen, setChosen] = useState<Copy[] | null>(null)
  const copies = chosen ?? preselected.data ?? []

  const add = (more: Copy[]) => {
    setChosen([...new Map([...copies, ...more].map((copy) => [copy.id, copy])).values()])
  }
  const search = useMutation({ mutationFn: find, onSuccess: (result) => "copies" in result && add(result.copies) })
  const addBook = useMutation({ mutationFn: copiesOf, onSuccess: add })

  const [text, setText] = useState(() => Object.fromEntries(Object.entries(DEFAULT_SHEET).map(([key, value]) => [key, String(value)])) as Record<keyof Sheet, string>)
  const sheet = { ...DEFAULT_SHEET }
  const invalid: Partial<Record<keyof Sheet, string>> = {}
  const read = ({ key, min, max, whole }: Omit<(typeof FIELDS)[number], "label">) => {
    const value = Number(text[key].trim().replace(",", ".") || NaN)
    if (value >= min && value <= max && (!whole || Number.isInteger(value))) sheet[key] = value
    else invalid[key] = `Isi ${min} sampai ${max}.`
  }
  FIELDS.forEach(read)
  const perPage = sheet.columns * sheet.rows
  read({ key: "start", min: 1, max: perPage, whole: true })
  if (invalid.start) sheet.start = 1

  const { width, barHeight } = labelSize(sheet)
  const hardToScan = moduleSize(width, barcodePath(SAMPLE.barcode).modules) < SAFE_MODULE || barHeight < SAFE_BAR_HEIGHT
  const canPrint = Object.keys(invalid).length === 0

  const pages = toPages<Label>(copies, sheet)
  const [preview, setPreview] = useState(0)
  const current = Math.min(preview, Math.max(pages.length - 1, 0))

  const [testing, setTesting] = useState(false)
  const testPage = Array.from({ length: perPage }, (_, index) => (index < sheet.columns ? SAMPLE : null))
  const print = (test: boolean) => {
    // The sheets must be in the document before the browser's dialog reads it.
    flushSync(() => setTesting(test))
    window.addEventListener("afterprint", () => setTesting(false), { once: true })
    window.print()
  }

  const loading = chosen === null && preselected.isPending
  const field = (key: keyof Sheet, label: string, description?: string) => (
    <FormField key={key} label={label} error={invalid[key]} description={description}>
      {(control) => <Input {...control} className="h-9" inputMode="decimal" autoComplete="off" value={text[key]} onChange={(event) => setText({ ...text, [key]: event.target.value })} />}
    </FormField>
  )

  return (
    <>
      <PageHeader
        title="Cetak label"
        description="Kertas A4, skala 100% (ukuran sebenarnya), tanpa margin tambahan."
        actions={
          <>
            <Button variant="outline" size="lg" className="max-md:h-11" disabled={!canPrint} onClick={() => print(true)}>
              Cetak halaman uji
            </Button>
            <Button size="lg" className="max-md:h-11" disabled={!canPrint || copies.length === 0} onClick={() => print(false)}>
              <PrinterIcon data-icon="inline-start" />
              Cetak {copies.length} label
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Eksemplar</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <ScanField label="Barcode, ISBN, atau judul" placeholder="Scan barcode/ISBN atau ketik judul" disabled={loading} onScan={(code) => search.mutate(code)} />
              <FormAlert message={(search.error ?? addBook.error)?.message} />
              {search.data && "books" in search.data && (
                <section aria-label="Hasil pencarian" className="rounded-lg border px-3">
                  <ul className="divide-y">
                    {search.data.books.rows.map((book) => (
                      <li key={book.id} className="flex min-h-12 items-center gap-2 py-1">
                        <span className="min-w-0 flex-1 truncate">{book.title}</span>
                        <Button variant="outline" size="sm" className="max-md:h-11" aria-label={`Tambah ${book.copyCount} eksemplar ${book.title}`} disabled={book.copyCount === 0 || addBook.isPending} onClick={() => addBook.mutate(book)}>
                          Tambah {book.copyCount}
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {search.data.books.total > search.data.books.rows.length && (
                    <p className="border-t py-2 text-xs text-muted-foreground">
                      {search.data.books.rows.length} dari {search.data.books.total} judul. Ketik lebih lengkap untuk mempersempit.
                    </p>
                  )}
                </section>
              )}

              <div className="flex items-center justify-between gap-2">
                <p role="status" className="font-medium tabular-nums">
                  {search.isPending ? "Mencari…" : `${copies.length} label dipilih`}
                </p>
                {copies.length > 0 && (
                  <Button variant="ghost" size="sm" className="max-md:h-11" onClick={() => setChosen([])}>
                    Kosongkan
                  </Button>
                )}
              </div>
              {chosen === null && preselected.isError ? (
                <ErrorState error={preselected.error} onRetry={() => preselected.refetch()} />
              ) : loading ? (
                <Skeleton className="h-32" />
              ) : copies.length === 0 ? (
                <EmptyState icon={PrinterIcon} title="Belum ada eksemplar dipilih" description="Scan barcode atau ISBN, atau cari judulnya." />
              ) : (
                <ul className="max-h-72 divide-y overflow-y-auto">
                  {copies.map((copy) => (
                    <li key={copy.id} className="flex items-center gap-3 py-1">
                      <span className="font-mono">{copy.barcode}</span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">{copy.bookTitle}</span>
                      <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={`Hapus ${copy.barcode} dari daftar`} onClick={() => setChosen(copies.filter((other) => other.id !== copy.id))}>
                        <XIcon />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ukuran lembar</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map(({ key, label }) => field(key, label))}
              <div className="sm:col-span-2">{field("start", "Mulai dari label ke-", "Untuk lembar yang sebagian sudah terpakai. Dihitung dari kiri atas, baris demi baris.")}</div>
              {hardToScan && (
                <Alert className="sm:col-span-2">
                  <AlertDescription>Label sekecil ini mungkin sulit di-scan. Cetak halaman uji dan coba dulu dengan scanner Anda.</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>

        <section aria-label="Pratinjau" className="flex min-w-0 flex-col gap-3">
          <div className="@container w-full overflow-hidden rounded-lg border">
            <div style={{ "--mm": "calc(100cqw / 210)" } as React.CSSProperties}>
              <LabelSheet cells={pages[current] ?? []} sheet={sheet} libraryName={libraryName} />
            </div>
          </div>
          {pages.length > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" size="icon" className="max-md:size-11" aria-label="Lembar sebelumnya" disabled={current === 0} onClick={() => setPreview(current - 1)}>
                <ChevronLeftIcon />
              </Button>
              <span className="tabular-nums" aria-live="polite">
                Lembar {current + 1} dari {pages.length}
              </span>
              <Button variant="outline" size="icon" className="max-md:size-11" aria-label="Lembar berikutnya" disabled={current === pages.length - 1} onClick={() => setPreview(current + 1)}>
                <ChevronRightIcon />
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* A child of <body>, so printing can hide everything else, the app shell included. */}
      {(testing || copies.length > 0) &&
        createPortal(
          <div data-print-root="" className="hidden print:block" style={{ "--mm": "1mm" } as React.CSSProperties}>
            <style>{PRINT_CSS}</style>
            {testing ? (
              <LabelSheet cells={testPage} sheet={sheet} libraryName={libraryName} outlined />
            ) : (
              pages.map((cells, index) => <LabelSheet key={index} cells={cells} sheet={sheet} libraryName={libraryName} />)
            )}
          </div>,
          document.body
        )}
    </>
  )
}
