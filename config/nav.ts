import { LayoutDashboardIcon, SettingsIcon } from "lucide-react"

import type { NavGroup, NavLink } from "@/kit/shell/types"
import type { Role } from "@/lib/roles"

/** A link everyone sees, or only the listed roles. Hiding it is not access control: every route checks again. */
type StaffLink = NavLink & { roles?: readonly Role[] }

const GROUPS: { label?: string; items: StaffLink[] }[] = [{ items: [{ title: "Ringkasan", href: "/dashboard", icon: LayoutDashboardIcon, shortcut: "o" }] }]

const SECONDARY: StaffLink[] = [{ title: "Pengaturan", href: "/dashboard/settings", icon: SettingsIcon, shortcut: "e" }]

/** One list drives the sidebar, ⌘K and the G shortcuts. Add a page here when it exists. */
export function navFor(role: Role): { nav: NavGroup[]; secondary: NavLink[] } {
  const visible = (link: StaffLink) => !link.roles || link.roles.includes(role)
  return {
    nav: GROUPS.map((group) => ({ ...group, items: group.items.filter(visible) })).filter((group) => group.items.length > 0),
    secondary: SECONDARY.filter(visible),
  }
}
