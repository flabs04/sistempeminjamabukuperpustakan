"use client"

import { PencilIcon, Trash2Icon } from "lucide-react"
import { useDeferredValue, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FormAlert } from "@/features/users/form-parts"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { useKitMutation, useList } from "@/kit/data/hooks"
import { ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { ApiError, request } from "@/lib/http-adapter"

import { detailOf, LOOKUPS, lookupInput, titleOf, type Lookup, type LookupResource } from "./lookup-picker"

const messageOf = (error: Error | null) => (error instanceof ApiError ? (Object.values(error.fields)[0] ?? error.message) : error?.message)

/** Adds a row, or edits `row`. */
function LookupForm({ resource, row, onDone }: { resource: LookupResource; row?: Lookup; onDone?: () => void }) {
  const text = LOOKUPS[resource]
  const save = useKitMutation(
    (body: ReturnType<typeof lookupInput>) => request<Lookup>(row ? `/api/${resource}/${row.id}` : `/api/${resource}`, row ? "PATCH" : "POST", body),
    { success: (saved) => ({ title: `${titleOf(saved)} ${row ? "diperbarui" : "ditambahkan"}` }) }
  )
  return (
    <form
      className="flex flex-1 flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const data = new FormData(form)
        save.mutate(lookupInput(resource, String(data.get("title")), String(data.get("detail"))), {
          onSuccess: () => {
            form.reset()
            onDone?.()
          },
        })
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input name="title" className="h-9 min-w-32 flex-1" required maxLength={resource === "categories" ? 100 : 30} aria-label={text.title} placeholder={text.title} defaultValue={row && titleOf(row)} autoFocus={!!row} />
        <Input name="detail" className="h-9 min-w-32 flex-1" maxLength={resource === "categories" ? 20 : 200} aria-label={text.detail} placeholder={`${text.detail} (opsional)`} defaultValue={(row && detailOf(row)) ?? ""} />
        {row && (
          <Button type="button" variant="outline" size="lg" onClick={onDone}>
            Batal
          </Button>
        )}
        <Button type="submit" size="lg" disabled={save.isPending}>
          {row ? "Simpan" : "Tambah"}
        </Button>
      </div>
      <FormAlert message={messageOf(save.error)} />
    </form>
  )
}

function LookupRow({ resource, row }: { resource: LookupResource; row: Lookup }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view")
  const remove = useKitMutation(() => request<void>(`/api/${resource}/${row.id}`, "DELETE"), {
    success: () => ({ title: `${titleOf(row)} dihapus` }),
    error: `${titleOf(row)} tidak dapat dihapus`,
    invalidate: [resource],
  })
  const count = "bookCount" in row ? row.bookCount : row.copyCount

  if (mode === "edit") {
    return (
      <li className="flex py-2">
        <LookupForm resource={resource} row={row} onDone={() => setMode("view")} />
      </li>
    )
  }
  return (
    <li className="flex min-h-12 items-center gap-1 py-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{titleOf(row)}</span>
        <span className="truncate text-xs text-muted-foreground">{[detailOf(row), `${count} ${LOOKUPS[resource].unit}`].filter(Boolean).join(" · ")}</span>
      </div>
      {mode === "delete" ? (
        <>
          <Button variant="outline" size="lg" autoFocus onClick={() => setMode("view")}>
            Batal
          </Button>
          <Button variant="destructive" size="lg" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
            Hapus {titleOf(row)}
          </Button>
        </>
      ) : (
        <>
          <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={`Ubah ${titleOf(row)}`} onClick={() => setMode("edit")}>
            <PencilIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            aria-label={count > 0 ? `${titleOf(row)} masih dipakai, tidak dapat dihapus` : `Hapus ${titleOf(row)}`}
            disabled={count > 0}
            onClick={() => setMode("delete")}
          >
            <Trash2Icon />
          </Button>
        </>
      )}
    </li>
  )
}

function LookupList({ resource }: { resource: LookupResource }) {
  const { noun } = LOOKUPS[resource]
  const [text, setText] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const search = useDeferredValue(text.trim())
  const list = useList<Resources, LookupResource>(resource, { search, page, pageSize })

  return (
    <div className="flex flex-col gap-3 pt-2">
      <LookupForm resource={resource} />
      <Input
        type="search"
        className="h-9"
        aria-label={`Cari ${noun}`}
        placeholder={`Cari ${noun}`}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setPage(1)
        }}
      />
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.isPending ? (
        <Skeleton className="h-40" />
      ) : list.data.total === 0 ? (
        <p className="py-6 text-center text-muted-foreground">{search ? `Tidak ada hasil untuk "${search}".` : `Belum ada ${noun}. Tambahkan yang pertama di atas.`}</p>
      ) : (
        <>
          <ul className="divide-y">
            {list.data.rows.map((row) => (
              <LookupRow key={row.id} resource={resource} row={row} />
            ))}
          </ul>
          <DataTablePagination {...list.data} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  )
}

export function ListsDialog() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="lg" className="max-md:h-11" />}>Kategori & rak</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kategori dan rak</DialogTitle>
          <DialogDescription>Yang masih dipakai tidak dapat dihapus.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="categories">
          <TabsList>
            <TabsTrigger value="categories">Kategori</TabsTrigger>
            <TabsTrigger value="shelves">Rak</TabsTrigger>
          </TabsList>
          <TabsContent value="categories">
            <LookupList resource="categories" />
          </TabsContent>
          <TabsContent value="shelves">
            <LookupList resource="shelves" />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
