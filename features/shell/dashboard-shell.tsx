"use client"

import { KeyboardIcon, MoonIcon, UserPlusIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { useMemo } from "react"

import { toast } from "@/components/ui/toast"
import { BRAND } from "@/config/brand"
import { navFor } from "@/config/nav"
import { CommandMenuProvider, type CommandAction } from "@/kit/command/command-menu"
import { AppShell } from "@/kit/shell/app-shell"
import type { NavLink, ShellConfig } from "@/kit/shell/types"
import { ShortcutsProvider, useShortcutsHelp } from "@/kit/shortcuts/shortcuts"
import { authClient } from "@/lib/auth-client"
import { ROLE_LABELS, type CurrentUser } from "@/lib/roles"

function Commands({ links, isAdmin, children }: { links: NavLink[]; isAdmin: boolean; children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme()
  const help = useShortcutsHelp()
  const router = useRouter()

  const actions = useMemo<CommandAction[]>(
    () => [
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
    [help, isAdmin, resolvedTheme, router, setTheme]
  )

  return (
    <CommandMenuProvider links={links} actions={actions} description="Buka halaman atau jalankan aksi.">
      {children}
    </CommandMenuProvider>
  )
}

/** The frame around every staff page: sidebar, header, ⌘K and shortcuts. */
export function DashboardShell({ user, libraryName, children }: { user: CurrentUser; libraryName: string; children: React.ReactNode }) {
  const { nav, secondary } = useMemo(() => navFor(user.role), [user.role])
  const links = useMemo(() => [...nav.flatMap((group) => group.items), ...secondary], [nav, secondary])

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
      <Commands links={links} isAdmin={user.role === "admin"}>
        <AppShell config={config}>{children}</AppShell>
      </Commands>
    </ShortcutsProvider>
  )
}
