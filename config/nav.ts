import { ArrowLeftRightIcon, BanknoteIcon, BookOpenIcon, ClipboardListIcon, LayoutDashboardIcon, PrinterIcon, SettingsIcon, UsersIcon } from "lucide-react"

import type { NavGroup, NavLink } from "@/kit/shell/types"
import type { Role } from "@/lib/roles"

/** A link everyone sees, or only the listed roles. Hiding it is not access control: every route checks again. */
type StaffLink = NavLink & { roles?: readonly Role[] }

const STAFF = ["admin", "librarian"] as const

const GROUPS: { label?: string; items: StaffLink[] }[] = [
  { items: [{ title: "Ringkasan", href: "/dashboard", icon: LayoutDashboardIcon, shortcut: "o" }] },
  {
    label: "Sirkulasi",
    items: [
      { title: "Pinjam & Kembali", href: "/dashboard/circulation", icon: ArrowLeftRightIcon, shortcut: "s", roles: STAFF },
      { title: "Peminjaman", href: "/dashboard/loans", icon: ClipboardListIcon, shortcut: "p", badge: "overdue", roles: STAFF },
      { title: "Denda", href: "/dashboard/fines", icon: BanknoteIcon, shortcut: "d", roles: STAFF },
    ],
  },
  {
    label: "Koleksi",
    items: [
      { title: "Buku", href: "/dashboard/books", icon: BookOpenIcon, shortcut: "b", roles: STAFF },
      { title: "Cetak Label", href: "/dashboard/labels", icon: PrinterIcon, roles: STAFF },
    ],
  },
  { label: "Layanan", items: [{ title: "Anggota", href: "/dashboard/members", icon: UsersIcon, shortcut: "u", roles: STAFF }] },
]

const SECONDARY: StaffLink[] = [{ title: "Pengaturan", href: "/dashboard/settings", icon: SettingsIcon, shortcut: "e" }]

/** One list drives the sidebar, ⌘K and the G shortcuts. Add a page here when it exists. */
export function navFor(role: Role): { nav: NavGroup[]; secondary: NavLink[] } {
  const visible = (link: StaffLink) => !link.roles || link.roles.includes(role)
  return {
    nav: GROUPS.map((group) => ({ ...group, items: group.items.filter(visible) })).filter((group) => group.items.length > 0),
    secondary: SECONDARY.filter(visible),
  }
}
