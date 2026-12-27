"use client"

import { HistoryIcon, SearchXIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { FacetedFilter } from "@/kit/data-table/faceted-filter"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { formatDate } from "@/kit/data/format"
import { useList } from "@/kit/data/hooks"
import { useListState } from "@/kit/data/url-state"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"

import { ACTION_GROUPS, describe, type AuditEntry } from "./describe"

const FILTERS = ["group", "user", "from", "to"] as const

const actor = (entry: AuditEntry) => entry.userName ?? "Sistem"

function Description({ entry }: { entry: AuditEntry }) {
  const { title, target, detail } = describe(entry)
  return (
    <div className="flex min-w-0 flex-col whitespace-normal">
      <span className="font-medium">{title}</span>
      {target && <span className="break-words">{target}</span>}
      {detail && <span className="text-xs break-words text-muted-foreground">{detail}</span>}
    </div>
  )
}

const COLUMNS: DataColumn<AuditEntry>[] = [
  { id: "createdAt", header: "Waktu", className: "w-44 align-top text-muted-foreground", cell: (entry) => formatDate(entry.createdAt, "datetime") },
  { id: "user", header: "Oleh", className: "max-w-40 truncate align-top", cell: actor },
  { id: "action", header: "Aktivitas", cell: (entry) => <Description entry={entry} /> },
]

/** OPR-5. Admins only; the page and the API check the role. */
export function AuditPage() {
  const list = useListState({ filters: FILTERS, defaultSort: "" })
  const log = useList<{ audit: AuditEntry }, "audit">("audit", list.query)
  const users = useList<Resources, "users">("users", { pageSize: 100, sort: [{ id: "name", desc: false }] })
  const userOptions = (users.data?.rows ?? []).map((user) => ({ value: user.id, label: user.name }))
  const filtered = list.activeFilterCount > 0

  const dateInput = (key: "from" | "to", label: string) => (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <Input
        type="date"
        className="w-auto text-foreground"
        value={list.filters[key][0] ?? ""}
        onChange={(event) => list.setFilter(key, event.target.value ? [event.target.value] : [])}
      />
    </label>
  )

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-heading text-lg font-semibold">Log audit</h2>
        <p className="text-sm text-muted-foreground">Siapa melakukan apa, dan kapan. Catatan ini tidak dapat diubah.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FacetedFilter title="Aktivitas" value={list.filters.group} onChange={(value) => list.setFilter("group", value)} options={ACTION_GROUPS} />
        <FacetedFilter title="Pengguna" value={list.filters.user} onChange={(value) => list.setFilter("user", value)} options={userOptions} />
        {dateInput("from", "Dari")}
        {dateInput("to", "Sampai")}
        {filtered && (
          <Button variant="ghost" size="sm" onClick={list.clearFilters}>
            Hapus filter
          </Button>
        )}
      </div>

      {log.isError ? (
        <ErrorState error={log.error} onRetry={() => log.refetch()} className="border bg-card" />
      ) : (
        <>
          <DataTable
            label="Log audit"
            columns={COLUMNS}
            rows={log.data?.rows}
            getRowId={(entry) => entry.id}
            loading={log.isPending}
            sort={list.sort}
            onSortChange={list.setSort}
            renderMobileRow={(entry) => (
              <div role="listitem" className="flex flex-col gap-1 rounded-xl border bg-card p-3 text-sm">
                <Description entry={entry} />
                <span className="text-xs break-words text-muted-foreground">
                  {formatDate(entry.createdAt, "datetime")}, oleh {actor(entry)}
                </span>
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title="Tidak ada catatan yang cocok"
                  description="Ubah rentang tanggal atau hapus filter."
                  action={
                    <Button variant="outline" onClick={list.clearFilters}>
                      Hapus filter
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon={HistoryIcon} className="border bg-card" title="Belum ada catatan" description="Aktivitas penting akan muncul di sini." />
              )
            }
          />
          {log.data && log.data.total > 0 && (
            <DataTablePagination
              page={log.data.page}
              pageSize={log.data.pageSize}
              total={log.data.total}
              pageCount={log.data.pageCount}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          )}
          <span className="sr-only" role="status">
            {log.data?.total === 0 && "Tidak ada catatan yang cocok"}
          </span>
        </>
      )}
    </div>
  )
}
