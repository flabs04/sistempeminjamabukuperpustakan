"use client"

import { EyeIcon, MoreHorizontalIcon, PencilIcon, SearchIcon, SearchXIcon, Trash2Icon, UserPlusIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef } from "react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { formatDay, UserAvatar } from "@/features/users/user-parts"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { FacetedFilter } from "@/kit/data-table/faceted-filter"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { ViewTabs } from "@/kit/data-table/view-tabs"
import { useList } from "@/kit/data/hooks"
import { sameSnapshot, useListState } from "@/kit/data/url-state"
import { PageHeader } from "@/kit/ui-patterns/page-header"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import { MEMBER_STATUSES, type Member } from "@/lib/schemas/members"

import { useDialog } from "./dialog-parts"
import { MemberDialogs, type MemberDialog } from "./member-dialogs"
import { MemberStatusBadge, STATUS_LABELS } from "./member-status"

const FILTERS = ["status", "type", "attention"] as const

const ATTENTION_OPTIONS = [
  { value: "overdue", label: "Ada buku telat" },
  { value: "fines", label: "Ada denda" },
  { value: "expired", label: "Kedaluwarsa" },
]
const STATUS_OPTIONS = MEMBER_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))

const VIEWS = [
  { value: "all", label: "Semua", filters: { status: [], type: [], attention: [] } },
  { value: "active", label: "Aktif", filters: { status: ["active"], type: [], attention: [] } },
  { value: "attention", label: "Perlu perhatian", filters: { status: [], type: [], attention: ATTENTION_OPTIONS.map((option) => option.value) } },
  { value: "inactive", label: "Tidak aktif", filters: { status: ["inactive"], type: [], attention: [] } },
]

type Show = ReturnType<typeof useDialog<MemberDialog>>["show"]

function RowMenu({ member, onShow }: { member: Member; onShow: Show }) {
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button ref={trigger} variant="ghost" size="icon" className="max-md:size-11" aria-label={`Aksi untuk ${member.name}`} />}>
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 max-md:[&_[role=menuitem]]:min-h-11">
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href={`/dashboard/members/${member.id}`} />}>
            <EyeIcon />
            Lihat detail
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onShow({ kind: "edit", member }, trigger.current)}>
            <PencilIcon />
            Ubah data
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={() => onShow({ kind: "delete", member }, trigger.current)}>
            <Trash2Icon />
            Hapus
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MemberIdentity({ member }: { member: Member }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar name={member.name} />
      <div className="flex min-w-0 flex-col">
        <Link href={`/dashboard/members/${member.id}`} className="truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
          {member.name}
        </Link>
        <span className="truncate text-xs text-muted-foreground">
          <span className="font-mono">{member.code}</span>
          {member.classOrUnit && ` · ${member.classOrUnit}`}
        </span>
      </div>
    </div>
  )
}

const loansText = (member: Member) => (
  <>
    {member.activeLoans} buku
    {member.overdueLoans > 0 && <span className="text-destructive"> ({member.overdueLoans} telat)</span>}
  </>
)

const finesText = (member: Member) => <span className={member.unpaidFines > 0 ? "text-destructive" : "text-muted-foreground"}>{formatRupiah(member.unpaidFines)}</span>

export function MembersPage() {
  const router = useRouter()
  const list = useListState({ filters: FILTERS, defaultSort: "name" })
  const members = useList<Resources, "members">("members", list.query)
  const types = useList<Resources, "member-types">("member-types", { pageSize: 100 })
  const dialogs = useDialog<MemberDialog>()
  const addButton = useRef<HTMLButtonElement>(null)

  const columns: DataColumn<Member>[] = [
    { id: "name", header: "Nama", sortId: "name", className: "max-w-64", cell: (member) => <MemberIdentity member={member} /> },
    { id: "type", header: "Jenis", className: "hidden @3xl/members:table-cell", cell: (member) => member.memberTypeName },
    { id: "loans", header: "Pinjaman", className: "tabular-nums", cell: loansText },
    { id: "fines", header: "Denda", className: "tabular-nums", cell: finesText },
    { id: "status", header: "Status", cell: (member) => <MemberStatusBadge member={member} /> },
    {
      id: "expiresOn",
      header: "Berlaku sampai",
      sortId: "expiresOn",
      className: "hidden text-muted-foreground @4xl/members:table-cell",
      cell: (member) => (member.expiresOn ? formatDay(member.expiresOn) : "Tanpa batas"),
    },
    { id: "actions", header: "Aksi", className: "w-12 [th&]:text-transparent", cell: (member) => <RowMenu member={member} onShow={dialogs.show} /> },
  ]

  const view = VIEWS.find(({ filters }) => sameSnapshot({ search: "", sort: "", filters }, { search: "", sort: "", filters: list.filters }))?.value
  const filtered = list.activeFilterCount > 0
  const search = list.query.search
  const showCreate = () => dialogs.show({ kind: "create" }, addButton.current)

  return (
    <div className="@container/members flex min-w-0 flex-col gap-4">
      <PageHeader
        title="Anggota"
        description="Orang yang boleh meminjam buku."
        actions={
          <Button ref={addButton} size="lg" className="max-md:h-11" onClick={showCreate}>
            <UserPlusIcon data-icon="inline-start" />
            Tambah anggota
          </Button>
        }
      />

      <div className="flex flex-col gap-3">
        <ViewTabs
          list="members"
          views={VIEWS}
          current={view ?? "all"}
          onViewChange={(value) => list.applySnapshot({ search: "", sort: list.snapshot.sort, filters: VIEWS.find((entry) => entry.value === value)!.filters })}
          snapshot={list.snapshot}
          onApply={list.applySnapshot}
          canSave={!view || !!search}
        />
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:w-72">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Cari anggota"
              placeholder="Nama, kode, nomor induk, telepon"
              value={list.searchInput}
              onChange={(event) => list.setSearch(event.target.value)}
            />
          </InputGroup>
          <FacetedFilter
            title="Jenis"
            value={list.filters.type}
            onChange={(value) => list.setFilter("type", value)}
            options={types.data?.rows.map((type) => ({ value: type.id, label: type.name })) ?? []}
          />
          <FacetedFilter title="Status" value={list.filters.status} onChange={(value) => list.setFilter("status", value)} options={STATUS_OPTIONS} />
          <FacetedFilter title="Perhatian" value={list.filters.attention} onChange={(value) => list.setFilter("attention", value)} options={ATTENTION_OPTIONS} />
          {filtered && (
            <Button variant="ghost" size="sm" onClick={list.clearFilters}>
              Hapus filter
            </Button>
          )}
        </div>
      </div>

      {members.isError ? (
        <ErrorState error={members.error} onRetry={() => members.refetch()} className="border bg-card" />
      ) : (
        <>
          <DataTable
            label="Anggota"
            columns={columns}
            rows={members.data?.rows}
            getRowId={(member) => member.id}
            loading={members.isPending}
            sort={list.sort}
            onSortChange={list.setSort}
            onRowClick={(member) => router.push(`/dashboard/members/${member.id}`)}
            renderMobileRow={(member) => (
              <div role="listitem" className="flex items-center gap-2 rounded-xl border bg-card p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <MemberIdentity member={member} />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <MemberStatusBadge member={member} />
                    <span>{loansText(member)}</span>
                    {member.unpaidFines > 0 && <span>Denda {finesText(member)}</span>}
                  </div>
                </div>
                <RowMenu member={member} onShow={dialogs.show} />
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title={search ? `Tidak ada hasil untuk "${search}"` : view === "attention" ? "Tidak ada yang perlu perhatian" : "Tidak ada anggota yang cocok"}
                  description={!search && view === "attention" ? "Tidak ada buku telat, denda, atau masa berlaku yang lewat." : "Coba kata lain atau hapus filter."}
                  action={
                    <Button variant="outline" onClick={list.clearFilters}>
                      Hapus filter
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={UsersIcon}
                  className="border bg-card"
                  title="Belum ada anggota"
                  description="Tambahkan orang yang akan meminjam buku."
                  action={
                    <Button onClick={showCreate}>
                      <UserPlusIcon data-icon="inline-start" />
                      Tambah anggota pertama
                    </Button>
                  }
                />
              )
            }
          />
          {members.data && members.data.total > 0 && (
            <DataTablePagination
              page={members.data.page}
              pageSize={members.data.pageSize}
              total={members.data.total}
              pageCount={members.data.pageCount}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          )}
          <span className="sr-only" role="status">
            {members.data?.total === 0 && "Tidak ada anggota yang cocok"}
          </span>
        </>
      )}

      <MemberDialogs state={dialogs} fallback={addButton} />
    </div>
  )
}
