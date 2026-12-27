"use client"

import { ChevronDownIcon, PlusIcon } from "lucide-react"
import { useDeferredValue, useState } from "react"

import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useKitMutation, useList, useRecord } from "@/kit/data/hooks"
import type { Resources } from "@/lib/data"
import { request } from "@/lib/http-adapter"
import type { Category, Shelf } from "@/lib/schemas/catalog"
import { cn } from "@/lib/utils"

/** Categories and shelves are both a short name with an optional detail, so one picker and one editor serve both. */
export type LookupResource = "categories" | "shelves"
export type Lookup = Category | Shelf

export const LOOKUPS = {
  categories: { noun: "kategori", title: "Nama", detail: "Kode DDC", unit: "buku" },
  shelves: { noun: "rak", title: "Kode", detail: "Lokasi", unit: "eksemplar" },
}

export const titleOf = (row: Lookup) => ("name" in row ? row.name : row.code)
export const detailOf = (row: Lookup) => ("name" in row ? row.ddcCode : row.location)
export const lookupInput = (resource: LookupResource, title: string, detail: string) =>
  resource === "categories" ? { name: title, ddcCode: detail } : { code: title, location: detail }

function Options({ resource, value, canCreate, onPick }: { resource: LookupResource; value: string | null; canCreate: boolean; onPick: (id: string | null) => void }) {
  const { noun } = LOOKUPS[resource]
  const [text, setText] = useState("")
  const search = useDeferredValue(text.trim())
  const list = useList<Resources, LookupResource>(resource, { search, pageSize: 20 })
  const rows = list.data?.rows ?? []
  const create = useKitMutation((title: string) => request<Lookup>(`/api/${resource}`, "POST", lookupInput(resource, title, "")), {
    error: `Gagal membuat ${noun}`,
    invalidate: [resource],
  })
  const isNew = search !== "" && list.isSuccess && !rows.some((row) => titleOf(row).toLowerCase() === search.toLowerCase())

  return (
    <Command shouldFilter={false}>
      <CommandInput placeholder={`Cari ${noun}`} aria-label={`Cari ${noun}`} value={text} onValueChange={setText} maxLength={30} />
      <CommandList>
        <CommandEmpty>{list.isPending ? "Memuat…" : list.isError ? list.error.message : `Belum ada ${noun}. Ketik untuk membuat.`}</CommandEmpty>
        <CommandGroup>
          {value && (
            <CommandItem value="none" onSelect={() => onPick(null)}>
              Kosongkan pilihan
            </CommandItem>
          )}
          {rows.map((row) => (
            <CommandItem key={row.id} value={row.id} data-checked={row.id === value} onSelect={() => onPick(row.id)}>
              <span className="truncate">{titleOf(row)}</span>
              <span className="truncate text-xs text-muted-foreground">{detailOf(row)}</span>
            </CommandItem>
          ))}
          {canCreate && isNew && (
            <CommandItem value="new" disabled={create.isPending} onSelect={() => create.mutate(search, { onSuccess: (row) => onPick(row.id) })}>
              <PlusIcon />
              Buat {noun} “{search}”
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

/** Chooses one category or shelf. Searches on the server, so long lists work too. */
export function LookupPicker({
  resource,
  value,
  onChange,
  placeholder,
  canCreate = false,
  className,
  ...control
}: {
  resource: LookupResource
  value: string | null
  onChange: (id: string | null) => void
  placeholder: string
  canCreate?: boolean
  className?: string
  id?: string
  "aria-invalid"?: true
  "aria-describedby"?: string
}) {
  const [open, setOpen] = useState(false)
  const chosen = useRecord<Resources, LookupResource>(resource, value)
  const text = !value ? placeholder : chosen.data ? titleOf(chosen.data) : "Memuat…"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button {...control} type="button" variant="outline" size="lg" className={cn("justify-between font-normal", className)} />}
        aria-label={`${LOOKUPS[resource].noun}: ${text}`}
      >
        <span className={cn("truncate", !value && "text-muted-foreground")}>{value && chosen.isError ? "Tidak ditemukan" : text}</span>
        <ChevronDownIcon data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Options
          resource={resource}
          value={value}
          canCreate={canCreate}
          onPick={(id) => {
            onChange(id)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
