import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import type { StaffUser } from "@/lib/schemas/users"

export function UserAvatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/)
  const initials = (words.length > 1 ? [words[0], words[words.length - 1]] : words).map((word) => Array.from(word)[0] ?? "").join("")
  return (
    <Avatar aria-hidden>
      <AvatarFallback>{initials.toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

export function UserStatus({ user }: { user: Pick<StaffUser, "isActive"> }) {
  return <StatusBadge tone={user.isActive ? "success" : "muted"}>{user.isActive ? "Aktif" : "Nonaktif"}</StatusBadge>
}

const date = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })
const time = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })

/** `28 Des 2026` in WIB. */
export const formatDay = (value: string) => date.format(new Date(value))

/**
 * `28 Des 2026, 14.30 WIB`. The API reads this from the sessions that still
 * exist, so it is empty after signing out too, not only before the first sign-in.
 */
export const formatLastSeen = (value: string | null) => (value ? `${formatDay(value)}, ${time.format(new Date(value))} WIB` : "Belum pernah")
