import { StatusBadge, type Tone } from "@/kit/ui-patterns/status-badge"
import { dayInWib } from "@/lib/dates"
import type { Member, MemberStatus } from "@/lib/schemas/members"

export const STATUS_LABELS: Record<MemberStatus, string> = { active: "Aktif", suspended: "Ditangguhkan", inactive: "Tidak aktif" }
const TONES: Record<MemberStatus, Tone> = { active: "success", suspended: "warning", inactive: "muted" }

/** An active member whose validity has passed cannot borrow, so that shows instead (BR-1). */
export function MemberStatusBadge({ member }: { member: Pick<Member, "status" | "expiresOn"> }) {
  if (member.status === "active" && member.expiresOn && member.expiresOn < dayInWib(new Date())) {
    return <StatusBadge tone="warning">Kedaluwarsa</StatusBadge>
  }
  return <StatusBadge tone={TONES[member.status]}>{STATUS_LABELS[member.status]}</StatusBadge>
}
