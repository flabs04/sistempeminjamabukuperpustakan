"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeftRightIcon, BookOpenIcon, KeyboardIcon, MoonIcon, UserIcon, UserPlusIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { useMemo } from "react"

import { toast } from "@/components/ui/toast"
import { BRAND } from "@/config/brand"
import { navFor } from "@/config/nav"
import { CommandMenuProvider, type CommandAction, type CommandSearchResult } from "@/kit/command/command-menu"
import { dataKeys } from "@/kit/data/hooks"
import { AppShell } from "@/kit/shell/app-shell"
import type { NavLink, ShellConfig } from "@/kit/shell/types"
import { ShortcutsProvider, useShortcutsHelp } from "@/kit/shortcuts/shortcuts"
import { authClient } from "@/lib/auth-client"
import { adapter } from "@/lib/data"
import { request } from "@/lib/http-adapter"
import { ROLE_LABELS, type CurrentUser, type Role } from "@/lib/roles"

/** Members and books by name, for ⌘K. */
async function searchRecords(search: string): Promise<CommandSearchResult[]> {
  const [members, books] = await Promise.all([adapter.list("members", { search, pageSize: 5 }), adapter.list("books", { search, pageSize: 5 })])
  return [
    ...members.rows.map((row) => ({ id: row.id, title: row.name, subtitle: row.code, href: `/dashboard/members/${row.id}`, group: "Anggota", icon: UserIcon })),
    ...books.rows.map((row) => ({
      id: row.id,
      title: row.title,
      subtitle: [...row.authors, row.isbn13].filter(Boolean).join(", "),
      href: `/dashboard/books/${row.id}`,
      group: "Buku",
      icon: BookOpenIcon,
    })),
  ]
}

function Commands({ links, role, children }: { links: NavLink[]; role: Role; children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme()
  const help = useShortcutsHelp()
  const router = useRouter()
  const isAdmin = role === "admin"
  const isStaff = role !== "viewer"

  const actions = useMemo<CommandAction[]>(
    () => [
      ...(isStaff
        ? [{ id: "circulation", title: "Pinjam atau kembalikan buku", icon: ArrowLeftRightIcon, group: "Aksi", run: () => router.push("/dashboard/circulation") }]
        : []),
      ...(isAdmin ? [{ id: "users", title: "Kelola pengguna", icon: UserPlusIcon, group: "Aksi", run: () => router.push("/dashboard/settings/users") }] : []),
      {
        id: "theme",
        title: resolvedTheme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap",
        icon: MoonIcon,
        shortcut: "D",
        group: "Preferensi",
        run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
      },
      { id: "shortcuts", title: "Pintasan keyboard", icon: KeyboardIcon, shortcut: "?", group: "Preferensi", run: () => help?.openHelp() },
    ],
    [help, isAdmin, isStaff, resolvedTheme, router, setTheme]
  )

  return (
    <CommandMenuProvider
      links={links}
      actions={actions}
      search={isStaff ? searchRecords : undefined}
      description={isStaff ? "Cari anggota atau buku, buka halaman, atau jalankan aksi." : "Buka halaman atau jalankan aksi."}
    >
      {children}
    </CommandMenuProvider>
  )
}

/** The frame around every staff page: sidebar, header, ⌘K and shortcuts. */
export function DashboardShell({ user, libraryName, children }: { user: CurrentUser; libraryName: string; children: React.ReactNode }) {
  const { nav, secondary } = useMemo(() => navFor(user.role), [user.role])
  const links = useMemo(() => [...nav.flatMap((group) => group.items), ...secondary], [nav, secondary])
  // Filed under "loans", so every loan mutation refreshes it.
  const badges = useQuery({
    queryKey: [...dataKeys.resource("loans"), "badges"],
    queryFn: () => request<{ overdue: number }>("/api/summary/badges"),
    enabled: user.role !== "viewer",
    refetchInterval: 60_000,
  })

  const config: ShellConfig = {
    brand: { name: libraryName, logo: BRAND.mark },
    nav,
    secondary,
    workspaces: [{ id: "library", name: libraryName, description: ROLE_LABELS[user.role], logo: BRAND.mark }],
    user: { name: user.name, email: user.email },
    onSignOut: async () => {
      const { error } = await authClient.signOut()
      if (error) {
        toast.add({ type: "error", title: "Gagal keluar", description: "Periksa koneksi Anda, lalu coba lagi." })
        return
      }
      // A full load drops every cached record of the previous user.
      window.location.assign("/sign-in")
    },
  }

  return (
    <ShortcutsProvider
      links={links}
      extra={[
        { keys: ["⌘", "K"], label: "Cari dan jalankan aksi" },
        { keys: ["⌘", "B"], label: "Tutup atau buka sidebar" },
        { keys: ["D"], label: "Ganti mode terang/gelap" },
      ]}
    >
      <Commands links={links} role={user.role}>
        <AppShell config={config} badges={{ overdue: badges.data?.overdue ?? 0 }}>{children}</AppShell>
      </Commands>
    </ShortcutsProvider>
  )
}
