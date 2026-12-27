"use client"

import { useMutation } from "@tanstack/react-query"
import Link from "next/link"
import { useRef, useState } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { ScanField, type ScanFieldHandle } from "@/features/scan/scan-field"
import { FormAlert } from "@/features/users/form-parts"
import { useKitMutation } from "@/kit/data/hooks"
import type { ListResult } from "@/kit/data/list"
import { useBreadcrumbLabel } from "@/kit/shell/breadcrumbs"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { parseCode } from "@/lib/barcode"
import { request } from "@/lib/http-adapter"
import type { Book, BookInput, Copy } from "@/lib/schemas/catalog"

import { BookForm } from "./book-form"
import { BookCover, CopiesAdded } from "./book-parts"
import { CopyForm } from "./copy-form"

type Step = { at: "scan" } | { at: "found"; book: Book } | { at: "form"; isbn: string | null } | { at: "copies"; book: Book } | { at: "done"; copies: Copy[] }

async function findByIsbn(code: string): Promise<{ isbn: string; book?: Book }> {
  const { kind, value } = parseCode(code)
  if (kind !== "isbn") {
    throw new Error(kind === "copy" ? `${value} adalah barcode eksemplar. Scan ISBN di sampul belakang buku.` : `"${value}" bukan ISBN yang valid. Coba scan ulang atau isi manual.`)
  }
  const { rows } = await request<ListResult<Book>>(`/api/books?q=${value}&status=active&status=archived`)
  return { isbn: value, book: rows[0] }
}

/** SCN-5: scan an ISBN, then either add copies to the known book or describe the new one. */
export function NewBookPage() {
  useBreadcrumbLabel("Tambah buku")
  const [step, setStep] = useState<Step>({ at: "scan" })
  const scanner = useRef<ScanFieldHandle>(null)
  const lookup = useMutation({
    mutationFn: findByIsbn,
    onSuccess: ({ isbn, book }) => setStep(book ? { at: "found", book } : { at: "form", isbn }),
    onError: () => setStep({ at: "scan" }),
    // The field is disabled during the lookup, which drops its focus.
    onSettled: (result) => result?.isbn && !result.book ? undefined : setTimeout(() => scanner.current?.focus()),
  })
  const create = useKitMutation((input: BookInput) => request<Book>("/api/books", "POST", input), {
    success: (book) => ({ title: `"${book.title}" ditambahkan` }),
  })
  const restart = () => setStep({ at: "scan" })
  const canScan = step.at === "scan" || step.at === "found" || step.at === "done"

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <PageHeader title="Tambah buku" description="Scan ISBN di sampul belakang. Judul yang sudah ada cukup ditambah eksemplarnya." />

      {canScan && (
        <Card>
          <CardContent className="flex flex-col items-start gap-3">
            <div className="w-full">
              <ScanField ref={scanner} autoFocus label="ISBN buku" placeholder="Scan atau ketik ISBN, lalu Enter" disabled={lookup.isPending} onScan={(code) => lookup.mutate(code)} />
            </div>
            <Button variant="link" className="px-0 max-md:h-11" onClick={() => setStep({ at: "form", isbn: null })}>
              Isi manual tanpa ISBN
            </Button>
            <div role="status" className="empty:hidden">
              {lookup.isPending && (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Spinner aria-hidden /> Mencari di katalog…
                </span>
              )}
            </div>
            <FormAlert message={lookup.error?.message} />
          </CardContent>
        </Card>
      )}

      {step.at === "found" && (
        <Card role="status">
          <CardContent className="flex gap-4">
            <BookCover url={step.book.coverUrl} className="w-16" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-sm text-muted-foreground">Sudah ada di katalog{step.book.archivedAt && ", tetapi diarsipkan"}</p>
              <p className="font-heading text-base font-semibold break-words">{step.book.title}</p>
              <p className="text-muted-foreground">
                {[...step.book.authors, `${step.book.availableCount} dari ${step.book.copyCount} eksemplar tersedia`].join(" · ")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {!step.book.archivedAt && (
                  <Button size="lg" className="max-md:h-11" onClick={() => setStep({ at: "copies", book: step.book })}>
                    Tambah eksemplar
                  </Button>
                )}
                <Link href={`/dashboard/books/${step.book.id}`} className={buttonVariants({ variant: "outline", size: "lg", className: "max-md:h-11" })}>
                  {step.book.archivedAt ? "Buka untuk memulihkan" : "Buka buku"}
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step.at === "form" && (
        <Card>
          <CardHeader>
            <CardTitle>{step.isbn ? `ISBN ${step.isbn} belum ada di katalog` : "Data buku"}</CardTitle>
            <CardDescription>Hanya judul yang wajib. Sampul dapat ditambahkan setelah disimpan.</CardDescription>
          </CardHeader>
          <CardContent>
            <BookForm
              book={{ isbn13: step.isbn }}
              onSave={async (input) => setStep({ at: "copies", book: await create.mutateAsync(input) })}
              footer={(saving) => (
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="lg" className="max-md:h-11" disabled={saving} onClick={restart}>
                    Kembali
                  </Button>
                  <Button type="submit" size="lg" className="max-md:h-11" disabled={saving}>
                    {saving && <Spinner data-icon="inline-start" aria-hidden />}
                    Simpan dan lanjut
                  </Button>
                </div>
              )}
            />
          </CardContent>
        </Card>
      )}

      {step.at === "copies" && (
        <Card>
          <CardHeader>
            <CardTitle className="break-words">Eksemplar “{step.book.title}”</CardTitle>
            <CardDescription>Berapa buku fisik yang masuk ke koleksi?</CardDescription>
          </CardHeader>
          <CardContent>
            <CopyForm
              bookId={step.book.id}
              onDone={(copies) => setStep({ at: "done", copies })}
              footer={(saving) => (
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="lg" className="max-md:h-11" disabled={saving} onClick={restart}>
                    Lewati
                  </Button>
                  <Button type="submit" size="lg" className="max-md:h-11" disabled={saving}>
                    {saving && <Spinner data-icon="inline-start" aria-hidden />}
                    Tambah eksemplar
                  </Button>
                </div>
              )}
            />
          </CardContent>
        </Card>
      )}

      {step.at === "done" && (
        <>
          <CopiesAdded copies={step.copies} />
          <Link href={`/dashboard/books/${step.copies[0].bookId}`} className={buttonVariants({ variant: "outline", size: "lg", className: "self-start max-md:h-11" })}>
            Buka “{step.copies[0].bookTitle.slice(0, 40)}”
          </Link>
        </>
      )}
    </div>
  )
}
