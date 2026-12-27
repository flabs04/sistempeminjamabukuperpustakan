import { DashboardShell } from "@/features/shell/dashboard-shell"
import { getLibraryName } from "@/server/services/summary"
import { requirePageUser } from "@/server/session"

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser()
  return (
    <DashboardShell user={user} libraryName={await getLibraryName()}>
      {children}
    </DashboardShell>
  )
}
