import { SettingsFrame } from "@/features/settings/settings-frame"
import { requirePageUser } from "@/server/session"

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { role } = await requirePageUser()
  return <SettingsFrame role={role}>{children}</SettingsFrame>
}
