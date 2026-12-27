"use client"

import { settingsNav } from "@/config/settings-nav"
import { SettingsLayout } from "@/kit/settings/settings-layout"
import type { Role } from "@/lib/roles"

/** The settings frame. A client component, because the section icons are components. */
export function SettingsFrame({ role, children }: { role: Role; children: React.ReactNode }) {
  return (
    <SettingsLayout
      groups={settingsNav(role)}
      title="Pengaturan"
      description={role === "admin" ? "Akun Anda, aturan perpustakaan, dan pengguna yang boleh masuk." : "Akun Anda dan tampilan aplikasi."}
    >
      {children}
    </SettingsLayout>
  )
}
