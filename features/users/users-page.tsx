"use client"

import { BanIcon, KeyRoundIcon, MoreHorizontalIcon, PencilIcon, RotateCcwIcon, SearchIcon, SearchXIcon, UserPlusIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import { useMemo, useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { FacetedFilter } from "@/kit/data-table/faceted-filter"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { ViewTabs } from "@/kit/data-table/view-tabs"
import { useList } from "@/kit/data/hooks"
import { useListState } from "@/kit/data/url-state"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import type { Resources } from "@/lib/data"
import { ROLE_LABELS, ROLES } from "@/lib/roles"
import type { StaffUser } from "@/lib/schemas/users"

import { UserDialogs, type UserDialog } from "./user-dialogs"
import { formatDay, formatLastSeen, UserAvatar, UserStatus } from "./user-parts"

const FILTERS = ["role", "status"] as const

const VIEWS = [
  { value: "all", label: "Semua" },
  { value: "active", label: "Aktif" },
  { value: "inactive", label: "Nonaktif" },
]

const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))
const STATUS_OPTIONS = VIEWS.slice(1)

type OpenDialog = (dialog: UserDialog, trigger: HTMLElement | null) => void

function RowMenu({ user, isSelf, onOpen }: { user: StaffUser; isSelf: boolean; onOpen: OpenDialog }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const open = (kind: "edit" | "password" | "status") => onOpen({ kind, user }, trigger.current)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button ref={trigger} variant="ghost" size="icon" className="max-md:size-11" aria-label={`Aksi untuk ${user.name}`} />}>
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 max-md:[&_[role=menuitem]]:min-h-11">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => open("edit")}>
            <PencilIcon />
            Ubah data
          </DropdownMenuItem>
          {isSelf ? (
            // Setting it here would sign this admin out too; the account page keeps this device signed in.
            <DropdownMenuItem render={<Link href="/dashboard/settings/account" />}>
              <KeyRoundIcon />
              Ganti kata sandi Anda
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => open("password")}>
              <KeyRoundIcon />
              Atur kata sandi baru
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {user.isActive ? (
            <DropdownMenuItem variant="destructive" disabled={isSelf} onClick={() => open("status")}>
              <BanIcon />
              <span className="flex flex-col">
                Nonaktifkan
                {isSelf && <span className="text-xs">Akun sendiri tidak dapat dinonaktifkan</span>}
              </span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => open("status")}>
              <RotateCcwIcon />
              Aktifkan kembali
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Avatar, name and email; the signed-in admin is marked. */
function UserIdentity({ user, isSelf }: { user: StaffUser; isSelf: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar name={user.name} />
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">{user.name}</span>
          {isSelf && <Badge variant="secondary">Anda</Badge>}
        </span>
        <span className="truncate text-xs text-muted-foreground">{user.email}</span>
      </div>
    </div>
  )
}

/** Staff accounts. Admins only; the page and every API route check the role. */
export function UsersPage({ currentUserId }: { currentUserId: string }) {
  const list = useListState({ filters: FILTERS, defaultSort: "name" })
  const users = useList<Resources, "users">("users", list.query)

  const [dialog, setDialog] = useState<UserDialog | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)

  const openDialog: OpenDialog = (next, trigger) => {
    opener.current = trigger
    setDialog(next)
    setOpen(true)
  }
  // The row may be gone after a change, for example when deactivating from the "Aktif" tab.
  const returnFocus = () => (opener.current?.isConnected ? opener.current : addButton.current)

  const columns = useMemo<DataColumn<StaffUser>[]>(
    () => [
      {
        id: "name",
        header: "Nama",
        sortId: "name",
        className: "max-w-64",
        cell: (user) => <UserIdentity user={user} isSelf={user.id === currentUserId} />,
      },
      { id: "role", header: "Peran", sortId: "role", cell: (user) => ROLE_LABELS[user.role] },
      { id: "status", header: "Status", cell: (user) => <UserStatus user={user} /> },
      {
        id: "lastSignInAt",
        header: "Terakhir masuk",
        sortId: "lastSignInAt",
        sortDescFirst: true,
        // Hidden by the room the table has, not the screen: the settings menu sits beside it. The edit dialog shows both dates.
        className: "hidden text-muted-foreground @2xl/users:table-cell",
        cell: (user) => formatLastSeen(user.lastSignInAt),
      },
      {
        id: "createdAt",
        header: "Dibuat",
        sortId: "createdAt",
        sortDescFirst: true,
        className: "hidden text-muted-foreground @[46rem]/users:table-cell",
        cell: (user) => formatDay(user.createdAt),
      },
      {
        id: "actions",
        // Named for screen readers; the heading text is transparent so the column stays a quiet icon column.
        header: "Aksi",
        className: "w-12 [th&]:text-transparent",
        cell: (user) => <RowMenu user={user} isSelf={user.id === currentUserId} onOpen={openDialog} />,
      },
    ],
    [currentUserId]
  )

  const view = list.filters.status.length === 1 ? list.filters.status[0] : "all"
  const filtered = list.activeFilterCount > 0
  const search = list.query.search

  return (
    <div className="@container/users flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-heading text-lg font-semibold">Pengguna</h2>
          <p className="text-sm text-muted-foreground">Admin, petugas, dan pimpinan yang dapat masuk ke aplikasi.</p>
        </div>
        <Button ref={addButton} size="lg" className="max-md:h-11" onClick={() => openDialog({ kind: "create" }, addButton.current)}>
          <UserPlusIcon data-icon="inline-start" />
          Tambah pengguna
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <ViewTabs
          list="staff-users"
          views={VIEWS}
          current={view}
          onViewChange={(value) => list.applySnapshot({ search: "", sort: list.snapshot.sort, filters: { role: [], status: value === "all" ? [] : [value] } })}
          snapshot={list.snapshot}
          onApply={list.applySnapshot}
          canSave={list.filters.role.length > 0 || !!search}
        />
        <div className="flex flex-wrap items-center gap-2">
          <InputGroup className="w-full sm:w-64">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Cari pengguna"
              placeholder="Nama atau email"
              value={list.searchInput}
              onChange={(event) => list.setSearch(event.target.value)}
            />
          </InputGroup>
          <FacetedFilter title="Peran" value={list.filters.role} onChange={(value) => list.setFilter("role", value)} options={ROLE_OPTIONS} />
          <FacetedFilter title="Status" value={list.filters.status} onChange={(value) => list.setFilter("status", value)} options={STATUS_OPTIONS} />
          {filtered && (
            <Button variant="ghost" size="sm" onClick={list.clearFilters}>
              Hapus filter
            </Button>
          )}
        </div>
      </div>

      {users.isError ? (
        <ErrorState error={users.error} onRetry={() => users.refetch()} className="border bg-card" />
      ) : (
        <>
          <DataTable
            label="Pengguna"
            columns={columns}
            rows={users.data?.rows}
            getRowId={(user) => user.id}
            loading={users.isPending}
            skeletonRows={5}
            sort={list.sort}
            onSortChange={list.setSort}
            renderMobileRow={(user) => (
              <div role="listitem" className="flex items-center gap-2 rounded-xl border bg-card p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <UserIdentity user={user} isSelf={user.id === currentUserId} />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <UserStatus user={user} />
                    {ROLE_LABELS[user.role]}
                  </div>
                </div>
                <RowMenu user={user} isSelf={user.id === currentUserId} onOpen={openDialog} />
              </div>
            )}
            empty={
              filtered ? (
                <EmptyState
                  icon={SearchXIcon}
                  className="border bg-card"
                  title={search ? `Tidak ada hasil untuk "${search}"` : "Tidak ada pengguna yang cocok"}
                  description="Coba kata lain atau hapus filter."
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
                  title="Belum ada pengguna"
                  description="Tambahkan akun untuk petugas dan pimpinan."
                  action={
                    <Button onClick={() => openDialog({ kind: "create" }, addButton.current)}>
                      <UserPlusIcon data-icon="inline-start" />
                      Tambah pengguna pertama
                    </Button>
                  }
                />
              )
            }
          />
          {users.data && users.data.total > 0 && (
            <DataTablePagination
              page={users.data.page}
              pageSize={users.data.pageSize}
              total={users.data.total}
              pageCount={users.data.pageCount}
              onPageChange={list.setPage}
              onPageSizeChange={list.setPageSize}
            />
          )}
          <span className="sr-only" role="status">
            {users.data?.total === 0 && "Tidak ada pengguna yang cocok"}
          </span>
        </>
      )}

      <UserDialogs dialog={dialog} open={open} onClose={() => setOpen(false)} currentUserId={currentUserId} returnFocus={returnFocus} />
    </div>
  )
}
