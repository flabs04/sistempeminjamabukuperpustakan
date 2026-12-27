import { StatusBadge, type Tone } from "@/kit/ui-patterns/status-badge"
import type { Fine, PaymentMethod } from "@/lib/schemas/fines"

export const REASON_LABELS: Record<Fine["reason"], string> = { late: "Telat", damaged: "Rusak", lost: "Hilang" }
export const METHOD_LABELS: Record<PaymentMethod, string> = { cash: "Tunai", transfer: "Transfer", qris: "QRIS" }

export const reasonText = (fine: Fine) => (fine.lateDays ? `Telat ${fine.lateDays} hari` : REASON_LABELS[fine.reason])

const STATUS: Record<Fine["status"], { tone: Tone; label: string }> = {
  unpaid: { tone: "danger", label: "Belum dibayar" },
  paid: { tone: "success", label: "Lunas" },
  waived: { tone: "muted", label: "Dibebaskan" },
}

export function FineStatus({ status }: { status: Fine["status"] }) {
  return <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>
}
