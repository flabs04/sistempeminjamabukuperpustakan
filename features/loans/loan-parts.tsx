import { StatusBadge } from "@/kit/ui-patterns/status-badge"
import { addDays, dayInWib } from "@/lib/dates"
import { rupiah } from "@/lib/schemas/common"
import type { Loan } from "@/lib/schemas/loans"

export const isOverdue = (loan: Loan) => loan.status === "active" && loan.dueOn < dayInWib(new Date())

export function LoanStatus({ loan }: { loan: Loan }) {
  if (loan.status === "returned") return <StatusBadge tone="success">Dikembalikan</StatusBadge>
  if (loan.status === "lost") return <StatusBadge tone="danger">Hilang</StatusBadge>
  // Past the due day but only closed days since: late, without a day to charge.
  if (isOverdue(loan)) return <StatusBadge tone="danger">{loan.lateDays > 0 ? `Telat ${loan.lateDays} hari` : "Lewat jatuh tempo"}</StatusBadge>
  if (loan.dueOn <= addDays(dayInWib(new Date()), 1)) return <StatusBadge tone="warning">Segera kembali</StatusBadge>
  return <StatusBadge tone="info">Dipinjam</StatusBadge>
}

/** Typed rupiah such as "85.000" or "Rp 85000"; null when it is empty or not a whole amount. */
export function readRupiah(text: string): number | null {
  const digits = text.trim().replace(/^rp\.?\s*/i, "")
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(digits)) return null
  const amount = rupiah.safeParse(Number(digits.replaceAll(".", "")))
  return amount.success ? amount.data : null
}
