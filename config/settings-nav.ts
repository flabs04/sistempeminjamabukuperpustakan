import { PaletteIcon, UserIcon, UsersIcon } from "lucide-react"

import type { SettingsGroup } from "@/kit/settings/settings-layout"
import type { Role } from "@/lib/roles"

/** The settings sections a role may open, in menu order. Each page checks the role again on the server. */
export function settingsNav(role: Role): SettingsGroup[] {
  return [
    {
      label: "Anda",
      items: [
        { title: "Akun", href: "/dashboard/settings/account", icon: UserIcon },
        { title: "Tampilan", href: "/dashboard/settings/appearance", icon: PaletteIcon },
      ],
    },
    ...(role === "admin"
      ? [{ label: "Perpustakaan", items: [{ title: "Pengguna", href: "/dashboard/settings/users", icon: UsersIcon }] }]
      : []),
  ]
}
